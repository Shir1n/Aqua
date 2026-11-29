import { Router } from 'express'
import { existsSync, rmSync } from 'node:fs'
import { db, ESTADOS_POSTULACION } from '../db.js'
import { copiarATemporal, crearCarpetaSolicitud, rutaAbsoluta } from '../carpetas.js'
import { antecedentesSugeridos, prellenarInformeSeguro } from '../informe.js'
import { audit, requireRole } from '../security.js'
import { borrarTemporales } from '../subidas.js'
import { asincrono } from '../asincrono.js'
import { notify } from './extra.js'

// Postulaciones recibidas desde el portal público. Solo las ven y gestionan los roles que reclutan;
// el evaluador accede al CV a través de la solicitud de evaluación cuando la postulación se deriva.
const GESTORES = ['Administrador', 'Analista', 'Jefatura']
const router = Router()
router.use(requireRole(...GESTORES))

const SELECT_POSTULACION = `SELECT p.*, o.cargo AS oferta_cargo, o.familia_cargo AS oferta_familia, o.ubicacion AS oferta_ubicacion,
  o.modalidad AS oferta_modalidad, o.publicada AS oferta_publicada
  FROM postulaciones p JOIN ofertas o ON o.id = p.oferta_id`

router.get('/', (req, res) => {
  const conds = []
  const params = []
  const ofertaId = Number(req.query.oferta_id)
  if (Number.isInteger(ofertaId) && ofertaId > 0) { conds.push('p.oferta_id = ?'); params.push(ofertaId) }
  if (ESTADOS_POSTULACION.includes(req.query.estado)) { conds.push('p.estado = ?'); params.push(req.query.estado) }
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : ''
  if (q) { conds.push('(p.nombre LIKE ? OR p.correo LIKE ? OR o.cargo LIKE ?)'); params.push(`%${q}%`, `%${q}%`, `%${q}%`) }
  const where = conds.length ? `WHERE ${conds.join(' AND ')}` : ''
  res.json(db.prepare(`${SELECT_POSTULACION} ${where} ORDER BY p.id DESC`).all(...params))
})

router.get('/:id', (req, res) => {
  const postulacion = db.prepare(`${SELECT_POSTULACION} WHERE p.id = ?`).get(req.params.id)
  if (!postulacion) return res.status(404).json({ error: 'Postulación no encontrada' })
  const documentos = db.prepare('SELECT id, tipo, nombre, creado_en FROM documentos_postulacion WHERE postulacion_id = ? ORDER BY id').all(postulacion.id)
  res.json({ ...postulacion, documentos })
})

router.get('/:id/cv', (req, res) => {
  const doc = db.prepare("SELECT nombre, ruta FROM documentos_postulacion WHERE postulacion_id = ? AND tipo = 'cv' ORDER BY id DESC").get(req.params.id)
  if (!doc) return res.status(404).json({ error: 'La postulación no tiene CV' })
  const abs = rutaAbsoluta(doc.ruta)
  if (!existsSync(abs)) return res.status(404).json({ error: 'El archivo ya no existe en la carpeta' })
  audit(req, 'CV de postulación descargado', `Postulación #${req.params.id}`)
  res.download(abs, doc.nombre)
})

router.patch('/:id/estado', (req, res) => {
  const postulacion = db.prepare('SELECT id, estado, nombre FROM postulaciones WHERE id = ?').get(req.params.id)
  if (!postulacion) return res.status(404).json({ error: 'Postulación no encontrada' })
  const estado = req.body?.estado
  if (!['Recibida', 'En revisión', 'Descartada'].includes(estado)) {
    return res.status(400).json({ error: 'Estado no válido. Para pasar a evaluación usa "Derivar a evaluación".' })
  }
  if (postulacion.estado === 'Derivada a evaluación') return res.status(409).json({ error: 'La postulación ya fue derivada a evaluación' })
  db.prepare('UPDATE postulaciones SET estado = ? WHERE id = ?').run(estado, postulacion.id)
  audit(req, 'Postulación actualizada', `Postulación #${postulacion.id} (${postulacion.nombre}): ${postulacion.estado} → ${estado}`)
  res.json(db.prepare(`${SELECT_POSTULACION} WHERE p.id = ?`).get(postulacion.id))
})

// Crea la solicitud de evaluación psicolaboral a partir de la postulación: misma carpeta y plantillas
// que el formulario de solicitud, con una copia del CV. Une el portal con el flujo de evaluación.
router.post('/:id/derivar', asincrono(async (req, res, next) => {
  const p = db.prepare(`${SELECT_POSTULACION} WHERE p.id = ?`).get(req.params.id)
  if (!p) return res.status(404).json({ error: 'Postulación no encontrada' })
  if (p.solicitud_id) return res.status(409).json({ error: `Ya existe la solicitud #${p.solicitud_id} para esta postulación` })
  if (p.estado === 'Descartada') return res.status(409).json({ error: 'La postulación está descartada' })
  const responsableId = req.body?.responsableId ? Number(req.body.responsableId) : null
  if (responsableId && !db.prepare("SELECT id FROM usuarios WHERE id = ? AND activo = 1").get(responsableId)) {
    return res.status(400).json({ error: 'El responsable no existe o está desactivado' })
  }
  const cvDoc = db.prepare("SELECT nombre, ruta FROM documentos_postulacion WHERE postulacion_id = ? AND tipo = 'cv' ORDER BY id DESC").get(p.id)
  // Si el archivo del CV ya no está en la carpeta, la solicitud se crea igual y se deja una advertencia
  // para adjuntarlo después (en vez de fallar con un error 500).
  const cvDisponible = Boolean(cvDoc && existsSync(rutaAbsoluta(cvDoc.ruta)))
  const advertencia = cvDoc && !cvDisponible
    ? 'El CV de la postulación no se encontró en su carpeta: adjúntalo en la solicitud.'
    : null

  const t = new Date().toISOString()
  const fecha = t.slice(0, 10)
  const observaciones = [`Postulación #${p.id} a la oferta "${p.oferta_cargo}".`, p.mensaje && `Mensaje del postulante: ${p.mensaje}`].filter(Boolean).join('\n')
  let cvTemporal = null
  let carpetaCreada = null
  let solicitudId
  let documentosCreados = []
  db.exec('BEGIN')
  try {
    let candidatoId = p.candidato_id
    if (!candidatoId) {
      const c = db.prepare('INSERT INTO candidatos (nombre, correo, telefono, cargo, familia_cargo, creado_en) VALUES (?, ?, ?, ?, ?, ?)')
        .run(p.nombre, p.correo, p.telefono, p.oferta_cargo, p.oferta_familia, t)
      candidatoId = Number(c.lastInsertRowid)
    }
    const info = db.prepare(`INSERT INTO solicitudes (candidato_id, cargo, familia_cargo, fecha_solicitud, estado, responsable_id, observaciones, creado_en,
      reclutador, origen, ubicacion) VALUES (?, ?, ?, ?, 'Pendiente', ?, ?, ?, ?, 'Externo', ?)`)
      .run(candidatoId, p.oferta_cargo, p.oferta_familia, fecha, responsableId, observaciones, t, req.user.nombre, p.oferta_ubicacion)
    solicitudId = Number(info.lastInsertRowid)

    cvTemporal = cvDisponible ? copiarATemporal(cvDoc.ruta, cvDoc.nombre) : null
    const r = crearCarpetaSolicitud({
      solicitudId,
      nombreCandidato: p.nombre,
      familiaCargo: p.oferta_familia,
      cv: cvTemporal,
      formulario: { solicitudId, recibidoEn: t, origenRegistro: 'Portal de empleos', postulacionId: p.id, ofertaId: p.oferta_id, cargo: p.oferta_cargo, candidato: p.nombre, correo: p.correo, telefono: p.telefono, ciudad: p.ciudad, mensaje: p.mensaje },
    })
    carpetaCreada = r.carpetaAbs
    documentosCreados = r.documentos
    db.prepare('UPDATE solicitudes SET carpeta = ? WHERE id = ?').run(r.carpeta, solicitudId)
    const insertDoc = db.prepare('INSERT INTO documentos (solicitud_id, tipo, nombre, ruta, creado_en) VALUES (?, ?, ?, ?, ?)')
    for (const d of r.documentos) insertDoc.run(solicitudId, d.tipo, d.nombre, d.ruta, t)
    db.prepare('INSERT INTO historial_solicitudes (solicitud_id, accion, detalle, usuario, creado_en) VALUES (?, ?, ?, ?, ?)')
      .run(solicitudId, 'Solicitud creada desde postulación', `Postulación #${p.id} · oferta "${p.oferta_cargo}"`, req.user.nombre, t)
    if (advertencia) {
      db.prepare('INSERT INTO historial_solicitudes (solicitud_id, accion, detalle, usuario, creado_en) VALUES (?, ?, ?, ?, ?)')
        .run(solicitudId, 'Advertencia', advertencia, 'Sistema', t)
    }
    db.prepare("UPDATE postulaciones SET estado = 'Derivada a evaluación', solicitud_id = ? WHERE id = ?").run(solicitudId, p.id)
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    if (carpetaCreada) rmSync(carpetaCreada, { recursive: true, force: true })
    if (cvTemporal) borrarTemporales({ cv: [cvTemporal] })
    return next(err)
  }

  const solicitud = db.prepare('SELECT * FROM solicitudes WHERE id = ?').get(solicitudId)
  await prellenarInformeSeguro(documentosCreados, { candidato: p.nombre, cargo: p.oferta_cargo, familiaCargo: p.oferta_familia, antecedentes: antecedentesSugeridos(solicitud) })
  if (responsableId) notify(responsableId, 'Nueva evaluación asignada', `Solicitud #${solicitudId}: ${p.oferta_cargo}`, `/solicitudes/${solicitudId}`)
  audit(req, 'Postulación derivada a evaluación', `Postulación #${p.id} → solicitud #${solicitudId}`)
  res.status(201).json({ solicitudId, mensaje: `Se creó la solicitud de evaluación #${solicitudId}`, advertencia })
}))

export default router
