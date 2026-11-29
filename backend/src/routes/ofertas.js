import { Router } from 'express'
import { rmSync } from 'node:fs'
import { db, MODALIDADES } from '../db.js'
import { CODIGOS_FAMILIA, crearCarpetaPostulacion } from '../carpetas.js'
import { audit, requireRole } from '../security.js'
import { borrarTemporales, recibirArchivos } from '../subidas.js'
import { crearLimitador } from '../limites.js'
import { notify } from './extra.js'

// Ofertas laborales: gestión interna (/api/ofertas, con sesión) y portal público (/api/publico, sin sesión).

const GESTORES = ['Administrador', 'Analista', 'Jefatura']
const ahora = () => new Date().toISOString()
const texto = (v) => (typeof v === 'string' ? v.trim() : '')
const correoValido = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

// Campos públicos de una oferta (sin datos internos como quién la creó).
const CAMPOS_PUBLICOS = 'id, cargo, familia_cargo, ubicacion, modalidad, fecha_publicacion, cupos, descripcion, funciones, requisitos, beneficios, sueldo'

/** Valida y normaliza el cuerpo de una oferta. Devuelve { datos } o { error }. */
export function validarOferta(body = {}) {
  const datos = {
    cargo: texto(body.cargo),
    familiaCargo: texto(body.familiaCargo),
    ubicacion: texto(body.ubicacion),
    modalidad: texto(body.modalidad),
    cupos: Number(body.cupos),
    descripcion: texto(body.descripcion),
    funciones: texto(body.funciones),
    requisitos: texto(body.requisitos),
    beneficios: texto(body.beneficios),
    sueldo: texto(body.sueldo),
  }
  const largo = (v, min, max) => v.length >= min && v.length <= max
  if (!largo(datos.cargo, 3, 120)) return { error: 'El cargo debe tener entre 3 y 120 caracteres' }
  if (!(datos.familiaCargo in CODIGOS_FAMILIA)) return { error: 'Familia de cargo no válida' }
  if (!largo(datos.ubicacion, 2, 120)) return { error: 'Indica la ubicación del cargo' }
  if (!MODALIDADES.includes(datos.modalidad)) return { error: 'La modalidad debe ser Presencial, Híbrida o Remota' }
  if (!Number.isInteger(datos.cupos) || datos.cupos < 1 || datos.cupos > 100) return { error: 'Los cupos deben ser un número entero entre 1 y 100' }
  if (!largo(datos.descripcion, 10, 3000)) return { error: 'La descripción debe tener entre 10 y 3000 caracteres' }
  for (const [campo, nombre] of [['funciones', 'las funciones principales'], ['requisitos', 'los requisitos'], ['beneficios', 'los beneficios']]) {
    if (!largo(datos[campo], 3, 3000)) return { error: `Completa ${nombre} (hasta 3000 caracteres)` }
  }
  if (!largo(datos.sueldo, 2, 120)) return { error: 'Indica el sueldo o rango salarial' }
  return { datos }
}

// ───────────────────────────── Gestión interna ─────────────────────────────
const router = Router()

const SELECT_OFERTA = `SELECT o.*, u.nombre AS creado_por_nombre,
  (SELECT COUNT(*) FROM postulaciones p WHERE p.oferta_id = o.id) AS total_postulaciones
  FROM ofertas o LEFT JOIN usuarios u ON u.id = o.creado_por`

router.get('/', (req, res) => {
  res.json(db.prepare(`${SELECT_OFERTA} ORDER BY o.publicada DESC, o.actualizado_en DESC`).all())
})

router.get('/:id', (req, res) => {
  const oferta = db.prepare(`${SELECT_OFERTA} WHERE o.id = ?`).get(req.params.id)
  if (!oferta) return res.status(404).json({ error: 'Oferta no encontrada' })
  res.json(oferta)
})

router.post('/', requireRole(...GESTORES), (req, res) => {
  const { datos, error } = validarOferta(req.body)
  if (error) return res.status(400).json({ error })
  const publicada = req.body?.publicada === true
  const t = ahora()
  const info = db.prepare(`INSERT INTO ofertas (cargo, familia_cargo, ubicacion, modalidad, fecha_publicacion, cupos, descripcion, funciones, requisitos, beneficios, sueldo, publicada, creado_por, creado_en, actualizado_en)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`).run(
    datos.cargo, datos.familiaCargo, datos.ubicacion, datos.modalidad, publicada ? t.slice(0, 10) : null, datos.cupos,
    datos.descripcion, datos.funciones, datos.requisitos, datos.beneficios, datos.sueldo, publicada ? 1 : 0, req.user.id, t, t
  )
  audit(req, 'Oferta creada', `Oferta #${info.lastInsertRowid}: ${datos.cargo}${publicada ? ' (publicada)' : ''}`)
  res.status(201).json(db.prepare(`${SELECT_OFERTA} WHERE o.id = ?`).get(info.lastInsertRowid))
})

router.put('/:id', requireRole(...GESTORES), (req, res) => {
  const existente = db.prepare('SELECT id FROM ofertas WHERE id = ?').get(req.params.id)
  if (!existente) return res.status(404).json({ error: 'Oferta no encontrada' })
  const { datos, error } = validarOferta(req.body)
  if (error) return res.status(400).json({ error })
  db.prepare(`UPDATE ofertas SET cargo = ?, familia_cargo = ?, ubicacion = ?, modalidad = ?, cupos = ?, descripcion = ?, funciones = ?,
    requisitos = ?, beneficios = ?, sueldo = ?, actualizado_en = ? WHERE id = ?`).run(
    datos.cargo, datos.familiaCargo, datos.ubicacion, datos.modalidad, datos.cupos, datos.descripcion, datos.funciones,
    datos.requisitos, datos.beneficios, datos.sueldo, ahora(), existente.id
  )
  audit(req, 'Oferta actualizada', `Oferta #${existente.id}: ${datos.cargo}`)
  res.json(db.prepare(`${SELECT_OFERTA} WHERE o.id = ?`).get(existente.id))
})

// Publicar o despublicar. La fecha de publicación se fija la primera vez que se publica.
router.patch('/:id/publicacion', requireRole(...GESTORES), (req, res) => {
  const oferta = db.prepare('SELECT id, cargo, fecha_publicacion FROM ofertas WHERE id = ?').get(req.params.id)
  if (!oferta) return res.status(404).json({ error: 'Oferta no encontrada' })
  const publicada = req.body?.publicada
  if (typeof publicada !== 'boolean') return res.status(400).json({ error: 'Indica publicada: true o false' })
  db.prepare('UPDATE ofertas SET publicada = ?, fecha_publicacion = COALESCE(fecha_publicacion, ?), actualizado_en = ? WHERE id = ?')
    .run(publicada ? 1 : 0, publicada ? ahora().slice(0, 10) : null, ahora(), oferta.id)
  audit(req, publicada ? 'Oferta publicada' : 'Oferta despublicada', `Oferta #${oferta.id}: ${oferta.cargo}`)
  res.json(db.prepare(`${SELECT_OFERTA} WHERE o.id = ?`).get(oferta.id))
})

router.delete('/:id', requireRole('Administrador', 'Jefatura'), (req, res) => {
  const oferta = db.prepare(`${SELECT_OFERTA} WHERE o.id = ?`).get(req.params.id)
  if (!oferta) return res.status(404).json({ error: 'Oferta no encontrada' })
  if (oferta.total_postulaciones > 0) return res.status(409).json({ error: 'La oferta tiene postulaciones: despublícala en lugar de eliminarla' })
  db.prepare('DELETE FROM ofertas WHERE id = ?').run(oferta.id)
  audit(req, 'Oferta eliminada', `Oferta #${oferta.id}: ${oferta.cargo}`)
  res.status(204).end()
})

export default router

// ───────────────────────────── Portal público ─────────────────────────────
export const publico = Router()

publico.get('/ofertas', (req, res) => {
  const q = texto(req.query.q)
  const familia = texto(req.query.familia)
  const modalidad = texto(req.query.modalidad)
  const conds = ['publicada = 1']
  const params = []
  if (q) {
    conds.push('(cargo LIKE ? OR descripcion LIKE ? OR ubicacion LIKE ?)')
    params.push(`%${q}%`, `%${q}%`, `%${q}%`)
  }
  if (familia) { conds.push('familia_cargo = ?'); params.push(familia) }
  if (modalidad) { conds.push('modalidad = ?'); params.push(modalidad) }
  res.json(db.prepare(`SELECT ${CAMPOS_PUBLICOS} FROM ofertas WHERE ${conds.join(' AND ')} ORDER BY fecha_publicacion DESC, id DESC`).all(...params))
})

publico.get('/ofertas/:id', (req, res) => {
  const oferta = db.prepare(`SELECT ${CAMPOS_PUBLICOS} FROM ofertas WHERE id = ? AND publicada = 1`).get(req.params.id)
  if (!oferta) return res.status(404).json({ error: 'La oferta no existe o ya no está publicada' })
  res.json(oferta)
})

const limitarPostulaciones = crearLimitador({ maximo: 10, ventanaMs: 10 * 60 * 1000, mensaje: 'Demasiadas postulaciones desde esta conexión. Intenta nuevamente en unos minutos.' })

publico.post('/ofertas/:id/postulaciones', limitarPostulaciones, recibirArchivos, (req, res, next) => {
  const cv = req.files?.cv?.[0]
  const rechazar = (status, error) => { borrarTemporales(req.files); return res.status(status).json({ error }) }
  const oferta = db.prepare('SELECT id, cargo, familia_cargo FROM ofertas WHERE id = ? AND publicada = 1').get(req.params.id)
  if (!oferta) return rechazar(404, 'La oferta no existe o ya no está publicada')

  const b = req.body || {}
  const datos = {
    nombre: texto(b.nombre),
    correo: texto(b.correo).toLowerCase(),
    telefono: texto(b.telefono),
    ciudad: texto(b.ciudad),
    mensaje: texto(b.mensaje),
  }
  if (datos.nombre.length < 3 || datos.nombre.length > 100) return rechazar(400, 'Ingresa tu nombre completo')
  if (!correoValido.test(datos.correo) || datos.correo.length > 120) return rechazar(400, 'Ingresa un correo válido')
  if (!/^[+\d\s()-]{8,20}$/.test(datos.telefono)) return rechazar(400, 'Ingresa un teléfono válido (8 a 20 dígitos)')
  if (datos.ciudad.length > 80 || datos.mensaje.length > 2000) return rechazar(400, 'Ciudad o mensaje demasiado largos')
  if (b.aceptaPrivacidad !== 'true') return rechazar(400, 'Debes aceptar el uso de tus datos para el proceso de selección')
  if (!cv) return rechazar(400, 'Adjunta tu CV (PDF, DOC o DOCX, hasta 10 MB)')
  if (db.prepare('SELECT id FROM postulaciones WHERE oferta_id = ? AND correo = ?').get(oferta.id, datos.correo)) {
    return rechazar(409, 'Ya existe una postulación con este correo para esta oferta')
  }

  const t = ahora()
  let carpetaCreada = null
  let postulacionId
  db.exec('BEGIN')
  try {
    // El postulante queda como candidato (se reutiliza si ya postuló antes con el mismo correo).
    let candidato = db.prepare('SELECT id FROM candidatos WHERE lower(correo) = ? ORDER BY id DESC').get(datos.correo)
    if (!candidato) {
      const c = db.prepare('INSERT INTO candidatos (nombre, correo, telefono, cargo, familia_cargo, creado_en) VALUES (?, ?, ?, ?, ?, ?)')
        .run(datos.nombre, datos.correo, datos.telefono, oferta.cargo, oferta.familia_cargo, t)
      candidato = { id: Number(c.lastInsertRowid) }
    }
    const info = db.prepare('INSERT INTO postulaciones (oferta_id, candidato_id, nombre, correo, telefono, ciudad, mensaje, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .run(oferta.id, candidato.id, datos.nombre, datos.correo, datos.telefono, datos.ciudad, datos.mensaje, t)
    postulacionId = Number(info.lastInsertRowid)

    const r = crearCarpetaPostulacion({ postulacionId, nombre: datos.nombre, cv })
    carpetaCreada = r.carpetaAbs
    db.prepare('UPDATE postulaciones SET carpeta = ? WHERE id = ?').run(r.carpeta, postulacionId)
    db.prepare('INSERT INTO documentos_postulacion (postulacion_id, tipo, nombre, ruta, creado_en) VALUES (?, ?, ?, ?, ?)')
      .run(postulacionId, r.documento.tipo, r.documento.nombre, r.documento.ruta, t)

    for (const u of db.prepare("SELECT id FROM usuarios WHERE activo = 1 AND rol IN ('Administrador','Analista','Jefatura')").all()) {
      notify(u.id, 'Nueva postulación', `${datos.nombre} postuló a ${oferta.cargo}`, `/postulaciones/${postulacionId}`)
    }
    db.exec('COMMIT')
  } catch (err) {
    db.exec('ROLLBACK')
    if (carpetaCreada) rmSync(carpetaCreada, { recursive: true, force: true })
    borrarTemporales(req.files)
    return next(err)
  }
  res.status(201).json({ id: postulacionId, mensaje: '¡Postulación enviada! Te contactaremos si tu perfil avanza en el proceso.' })
})
