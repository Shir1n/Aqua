import { beforeAll, describe, expect, test, vi } from 'vitest'
import request from 'supertest'
import { existsSync } from 'node:fs'

const correo = vi.hoisted(() => ({ enviarCodigoVerificacion: vi.fn(), enviarAvisosNuevaSolicitud: vi.fn() }))
vi.mock('../src/services/email.js', () => correo)

import { CV_PDF, iniciar } from './helpers.js'
import { rutaAbsoluta } from '../src/carpetas.js'

let app, db
beforeAll(() => ({ app, db } = iniciar()))

const enviar = (campos = {}, archivos = { cv: CV_PDF }) => {
  const datos = {
    reclutador: 'Analista Ficticia', correoSolicitante: 'Analista@Empresa.cl', nombreCandidato: 'Diego Ficticio', origen: 'Interno',
    familiaCargo: 'Técnico A', nombreCargo: 'Técnico de mantención', ubicacion: 'Puerto Montt', unidad: 'Mantención', ceco: 'A170010301',
    requiereReferencias: 'Sí', esReferido: 'No', aspectos: 'Indagar trabajo bajo presión', ...campos,
  }
  let req = request(app).post('/api/solicitud')
  for (const [k, v] of Object.entries(datos)) if (v !== undefined) req = req.field(k, v)
  for (const [k, v] of Object.entries(archivos)) req = req.attach(k, v, `${k}.pdf`)
  return req
}

describe('formulario público de solicitud (POST /api/solicitud)', () => {
  test.each([
    ['sin CV', {}, {}, /CV/],
    ['correo inválido', { correoSolicitante: 'mal' }, undefined, /correo electrónico válido/],
    ['sin nombre del candidato', { nombreCandidato: '' }, undefined, /obligatorios/],
    ['familia inexistente', { familiaCargo: 'Inventada' }, undefined, /Familia de cargo no válida/],
  ])('400 %s', async (_, campos, archivos, mensaje) => {
    const r = await enviar(campos, archivos)
    expect(r.status).toBe(400)
    expect(r.body.error).toMatch(mensaje)
  })

  test('201: registra candidato y solicitud, crea la carpeta, notifica y envía los avisos por correo', async () => {
    correo.enviarAvisosNuevaSolicitud.mockResolvedValue({ solicitante: true, administrador: true })
    const r = await enviar({}, { cv: CV_PDF, descriptor: CV_PDF })
    expect(r.status).toBe(201)
    const sol = db.prepare('SELECT * FROM solicitudes WHERE id = ?').get(r.body.id)
    expect(sol).toMatchObject({ estado: 'Pendiente', reclutador: 'Analista Ficticia', origen: 'Interno', ceco: 'A170010301', observaciones: 'Indagar trabajo bajo presión' })
    const docs = db.prepare('SELECT tipo, ruta FROM documentos WHERE solicitud_id = ?').all(sol.id)
    expect(docs.map((d) => d.tipo).sort()).toEqual(['cv', 'descriptor', 'formulario', 'informe', 'pauta'])
    for (const d of docs) expect(existsSync(rutaAbsoluta(d.ruta))).toBe(true)
    expect(db.prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE titulo = 'Nueva solicitud recibida'").get().n).toBe(3)
    expect(correo.enviarAvisosNuevaSolicitud).toHaveBeenCalledWith(expect.objectContaining({ id: sol.id, correoSolicitante: 'analista@empresa.cl', nombreCandidato: 'Diego Ficticio' }))
  })

  test('un fallo del correo no afecta el registro', async () => {
    correo.enviarAvisosNuevaSolicitud.mockRejectedValueOnce(new Error('SMTP caído'))
    const r = await enviar({ nombreCandidato: 'Otra Persona' })
    expect(r.status).toBe(201)
    await new Promise((res) => setTimeout(res, 20))
    expect(console.error).toHaveBeenCalledWith('Error de avisos por correo:', expect.any(Error))
  })

  test('limita los envíos por conexión (429)', async () => {
    correo.enviarAvisosNuevaSolicitud.mockResolvedValue({})
    let ultimo
    for (let i = 0; i < 20; i++) ultimo = await enviar({ nombreCandidato: '' })
    expect(ultimo.status).toBe(429)
  })
})
