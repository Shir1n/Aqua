import { Router } from 'express'
import { existsSync } from 'node:fs'
import { db } from '../db.js'
import { rutaAbsoluta } from '../carpetas.js'
import { antecedentesSugeridos, competenciasDeFamilia } from '../informe.js'
import { ErrorIA, analizarCandidato, configuracionIA, extraerTextoCv } from '../ia.js'
import { audit } from '../security.js'
import { asincrono } from '../asincrono.js'

// Asistente de IA sobre una solicitud de evaluación (apoyo con revisión humana obligatoria).
const router = Router()

const SELECT_ANALISIS = `SELECT a.*, uc.nombre AS creado_por_nombre, ur.nombre AS revisado_por_nombre
  FROM ia_analisis a LEFT JOIN usuarios uc ON uc.id = a.creado_por LEFT JOIN usuarios ur ON ur.id = a.revisado_por`

const formatear = (fila) => fila && { ...fila, resultado: JSON.parse(fila.resultado) }

/** Carga la solicitud y verifica que el usuario pueda verla (el evaluador, solo las suyas). */
function solicitudPermitida(req, res) {
  const s = db.prepare(`SELECT s.*, c.nombre AS candidato_nombre, c.correo AS candidato_correo, c.telefono AS candidato_telefono
    FROM solicitudes s JOIN candidatos c ON c.id = s.candidato_id WHERE s.id = ?`).get(req.params.id)
  if (!s) { res.status(404).json({ error: 'Solicitud no encontrada' }); return null }
  if (req.user.rol === 'Evaluador' && s.responsable_id !== req.user.id) {
    res.status(403).json({ error: 'Solo el evaluador asignado puede usar el asistente en esta solicitud' }); return null
  }
  return s
}

router.get('/estado', (req, res) => {
  res.json(configuracionIA())
})

router.get('/solicitudes/:id', (req, res) => {
  const s = solicitudPermitida(req, res)
  if (!s) return
  const ultimo = db.prepare(`${SELECT_ANALISIS} WHERE a.solicitud_id = ? ORDER BY a.id DESC`).get(s.id)
  const total = db.prepare('SELECT COUNT(*) AS n FROM ia_analisis WHERE solicitud_id = ?').get(s.id).n
  res.json({ analisis: formatear(ultimo) ?? null, total })
})

router.post('/solicitudes/:id/analizar', asincrono(async (req, res) => {
  const s = solicitudPermitida(req, res)
  if (!s) return

  // CV más reciente de la carpeta (si es .doc antiguo o no existe, se analiza sin CV y se avisa).
  const cvDoc = db.prepare("SELECT ruta FROM documentos WHERE solicitud_id = ? AND tipo = 'cv' ORDER BY id DESC").get(s.id)
  let cvTexto = ''
  if (cvDoc) {
    const abs = rutaAbsoluta(cvDoc.ruta)
    if (existsSync(abs)) {
      try { cvTexto = await extraerTextoCv(abs) } catch (err) { console.error('[SIGMA-Aqua] No se pudo leer el CV para la IA:', err.message) }
    }
  }

  try {
    const { analisis, modelo, datosEnviados } = await analizarCandidato({
      cargo: s.cargo,
      familiaCargo: s.familia_cargo,
      competencias: await competenciasDeFamilia(s.familia_cargo).catch(() => []),
      antecedentes: antecedentesSugeridos(s),
      cvTexto,
      candidato: { nombre: s.candidato_nombre, correo: s.candidato_correo, telefono: s.candidato_telefono },
    })
    const info = db.prepare('INSERT INTO ia_analisis (solicitud_id, resultado, modelo, datos_enviados, creado_por, creado_en) VALUES (?, ?, ?, ?, ?, ?)')
      .run(s.id, JSON.stringify(analisis), modelo, datosEnviados, req.user.id, new Date().toISOString())
    audit(req, 'Análisis de IA generado', `Solicitud #${s.id} (${modelo}) · pendiente de revisión humana`)
    res.status(201).json(formatear(db.prepare(`${SELECT_ANALISIS} WHERE a.id = ?`).get(info.lastInsertRowid)))
  } catch (err) {
    if (err instanceof ErrorIA) return res.status(err.status).json({ error: err.message })
    throw err
  }
}))

// La revisión humana es obligatoria: quien revisa queda registrado y puede dejar una nota.
router.post('/analisis/:id/revisar', (req, res) => {
  const a = db.prepare('SELECT id, solicitud_id, revisado_en FROM ia_analisis WHERE id = ?').get(req.params.id)
  if (!a) return res.status(404).json({ error: 'Análisis no encontrado' })
  req.params.id = String(a.solicitud_id)
  if (!solicitudPermitida(req, res)) return
  if (a.revisado_en) return res.status(409).json({ error: 'Este análisis ya fue revisado' })
  const nota = typeof req.body?.nota === 'string' ? req.body.nota.trim().slice(0, 1000) : ''
  db.prepare('UPDATE ia_analisis SET revisado_por = ?, revisado_en = ?, nota_revision = ? WHERE id = ?').run(req.user.id, new Date().toISOString(), nota, a.id)
  db.prepare('INSERT INTO historial_solicitudes (solicitud_id, accion, detalle, usuario, creado_en) VALUES (?, ?, ?, ?, ?)')
    .run(a.solicitud_id, 'Análisis de IA revisado', nota || 'Revisado sin observaciones', req.user.nombre, new Date().toISOString())
  audit(req, 'Análisis de IA revisado', `Análisis #${a.id} de la solicitud #${a.solicitud_id}`)
  res.json(formatear(db.prepare(`${SELECT_ANALISIS} WHERE a.id = ?`).get(a.id)))
})

export default router
