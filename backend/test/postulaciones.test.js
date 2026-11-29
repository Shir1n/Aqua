import { beforeAll, describe, expect, test } from 'vitest'
import request from 'supertest'
import { existsSync, unlinkSync } from 'node:fs'
import { CV_PDF, ID, iniciar, sesiones } from './helpers.js'
import { rutaAbsoluta } from '../src/carpetas.js'

let app, db, s, ofertaId
const ids = {}

async function postular(nombre, correo) {
  const r = await request(app).post(`/api/publico/ofertas/${ofertaId}/postulaciones`)
    .field('nombre', nombre).field('correo', correo).field('telefono', '+56 9 1111 2222').field('aceptaPrivacidad', 'true')
    .attach('cv', CV_PDF, 'cv.pdf')
  expect(r.status).toBe(201)
  return r.body.id
}

beforeAll(async () => {
  ;({ app, db } = iniciar())
  s = await sesiones(app)
  ofertaId = db.prepare('SELECT id FROM ofertas WHERE publicada = 1 ORDER BY id LIMIT 1').get().id
  ids.a = await postular('Tomás Ficticio', 'tomas@ejemplo.cl')
  ids.b = await postular('Fernanda Ficticia', 'fernanda@ejemplo.cl')
  ids.c = await postular('Ignacio Ficticio', 'ignacio@ejemplo.cl')
})

describe('consulta de postulaciones', () => {
  test('solo los roles que reclutan pueden verlas', async () => {
    expect((await s.Evaluador.get('/api/postulaciones')).status).toBe(403)
    expect((await s.Analista.get('/api/postulaciones')).status).toBe(200)
  })

  test('filtra por oferta, estado y texto', async () => {
    expect((await s.Analista.get('/api/postulaciones').query({ oferta_id: ofertaId })).body).toHaveLength(3)
    expect((await s.Analista.get('/api/postulaciones').query({ oferta_id: 99999 })).body).toHaveLength(0)
    expect((await s.Analista.get('/api/postulaciones').query({ estado: 'Recibida' })).body.length).toBe(3)
    const q = await s.Analista.get('/api/postulaciones').query({ q: 'Fernanda' })
    expect(q.body.map((p) => p.nombre)).toEqual(['Fernanda Ficticia'])
  })

  test('detalle con documentos y 404', async () => {
    const r = await s.Jefatura.get(`/api/postulaciones/${ids.a}`)
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ nombre: 'Tomás Ficticio', oferta_id: ofertaId })
    expect(r.body.documentos.map((d) => d.tipo)).toEqual(['cv'])
    expect((await s.Jefatura.get('/api/postulaciones/99999')).status).toBe(404)
  })

  test('descarga del CV desde el panel autorizado (queda auditada)', async () => {
    const r = await s.Analista.get(`/api/postulaciones/${ids.a}/cv`).buffer(true).parse((res, cb) => {
      const partes = []; res.on('data', (c) => partes.push(c)); res.on('end', () => cb(null, Buffer.concat(partes)))
    })
    expect(r.status).toBe(200)
    expect(r.body.equals(CV_PDF)).toBe(true)
    expect(db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE accion = 'CV de postulación descargado'").get().n).toBe(1)
    // Sin sesión no hay acceso al CV.
    expect((await request(app).get(`/api/postulaciones/${ids.a}/cv`)).status).toBe(401)
    expect((await s.Analista.get('/api/postulaciones/99999/cv')).status).toBe(404)
  })

  test('404 si el archivo del CV ya no existe en la carpeta', async () => {
    const doc = db.prepare("SELECT ruta FROM documentos_postulacion WHERE postulacion_id = ? AND tipo = 'cv'").get(ids.c)
    unlinkSync(rutaAbsoluta(doc.ruta))
    const r = await s.Analista.get(`/api/postulaciones/${ids.c}/cv`)
    expect(r.status).toBe(404)
    expect(r.body.error).toMatch(/ya no existe/)
  })
})

describe('estado de la postulación', () => {
  test('valida el estado y la existencia', async () => {
    expect((await s.Analista.patch(`/api/postulaciones/${ids.b}/estado`).send({ estado: 'Derivada a evaluación' })).status).toBe(400)
    expect((await s.Analista.patch('/api/postulaciones/99999/estado').send({ estado: 'En revisión' })).status).toBe(404)
  })

  test('cambia a En revisión y a Descartada', async () => {
    const r = await s.Analista.patch(`/api/postulaciones/${ids.b}/estado`).send({ estado: 'En revisión' })
    expect(r.status).toBe(200)
    expect(r.body.estado).toBe('En revisión')
    expect((await s.Analista.patch(`/api/postulaciones/${ids.b}/estado`).send({ estado: 'Descartada' })).body.estado).toBe('Descartada')
  })
})

describe('derivar a evaluación psicolaboral', () => {
  test('crea la solicitud con carpeta, CV copiado y responsable notificado', async () => {
    const r = await s.Analista.post(`/api/postulaciones/${ids.a}/derivar`).send({ responsableId: ID.Evaluador })
    expect(r.status).toBe(201)
    const sol = db.prepare('SELECT * FROM solicitudes WHERE id = ?').get(r.body.solicitudId)
    expect(sol).toMatchObject({ estado: 'Pendiente', responsable_id: ID.Evaluador, origen: 'Externo', reclutador: 'Camila Muñoz' })
    const docs = db.prepare('SELECT tipo, ruta FROM documentos WHERE solicitud_id = ?').all(sol.id)
    expect(docs.map((d) => d.tipo)).toEqual(expect.arrayContaining(['cv', 'formulario', 'informe', 'pauta']))
    for (const d of docs) expect(existsSync(rutaAbsoluta(d.ruta))).toBe(true)
    expect(db.prepare('SELECT estado, solicitud_id FROM postulaciones WHERE id = ?').get(ids.a)).toEqual({ estado: 'Derivada a evaluación', solicitud_id: sol.id })
    expect(db.prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND titulo = 'Nueva evaluación asignada'").get(ID.Evaluador).n).toBe(1)
  })

  test('no se puede derivar dos veces ni cambiar el estado después', async () => {
    expect((await s.Analista.post(`/api/postulaciones/${ids.a}/derivar`)).status).toBe(409)
    expect((await s.Analista.patch(`/api/postulaciones/${ids.a}/estado`).send({ estado: 'Recibida' })).status).toBe(409)
  })

  test('409 descartada, 400 responsable inválido, 404 inexistente', async () => {
    expect((await s.Analista.post(`/api/postulaciones/${ids.b}/derivar`)).status).toBe(409)
    expect((await s.Analista.post(`/api/postulaciones/${ids.c}/derivar`).send({ responsableId: 99999 })).status).toBe(400)
    expect((await s.Analista.post('/api/postulaciones/99999/derivar')).status).toBe(404)
  })

  test('reutiliza el candidato si el mismo correo postula a otra oferta', async () => {
    const otra = db.prepare('SELECT id FROM ofertas WHERE publicada = 1 AND id <> ? ORDER BY id LIMIT 1').get(ofertaId).id
    const r = await request(app).post(`/api/publico/ofertas/${otra}/postulaciones`)
      .field('nombre', 'Tomás Ficticio').field('correo', 'tomas@ejemplo.cl').field('telefono', '+56 9 1111 2222').field('aceptaPrivacidad', 'true')
      .attach('cv', CV_PDF, 'cv.pdf')
    expect(r.status).toBe(201)
    expect(db.prepare('SELECT COUNT(*) AS n FROM candidatos WHERE correo = ?').get('tomas@ejemplo.cl').n).toBe(1)
  })

  test('si el archivo del CV se perdió, deriva igual y deja una advertencia (antes: error 500)', async () => {
    const id = await postular('Sofía Ficticia', 'sofia@ejemplo.cl')
    const doc = db.prepare("SELECT ruta FROM documentos_postulacion WHERE postulacion_id = ? AND tipo = 'cv'").get(id)
    unlinkSync(rutaAbsoluta(doc.ruta))
    const r = await s.Analista.post(`/api/postulaciones/${id}/derivar`).send({ responsableId: ID.Evaluador })
    expect(r.status).toBe(201)
    expect(r.body.advertencia).toMatch(/no se encontró/)
    const docs = db.prepare('SELECT tipo FROM documentos WHERE solicitud_id = ?').all(r.body.solicitudId).map((d) => d.tipo)
    expect(docs).not.toContain('cv')
    expect(docs).toContain('informe')
    expect(db.prepare("SELECT detalle FROM historial_solicitudes WHERE solicitud_id = ? AND accion = 'Advertencia'").get(r.body.solicitudId).detalle).toMatch(/adjúntalo/)
    // El CV se puede adjuntar después en la solicitud.
    const adj = await s.Analista.post(`/api/solicitudes/${r.body.solicitudId}/documentos`).attach('cv', CV_PDF, 'cv.pdf')
    expect(adj.body.map((d) => d.tipo)).toContain('cv')
  })

  test('una derivación normal no trae advertencia', async () => {
    const id = await postular('Matías Ficticio', 'matias@ejemplo.cl')
    const r = await s.Analista.post(`/api/postulaciones/${id}/derivar`).send({})
    expect(r.status).toBe(201)
    expect(r.body.advertencia).toBeNull()
  })

  test('deriva sin CV y sin responsable (crea el candidato si falta)', async () => {
    db.prepare('UPDATE postulaciones SET candidato_id = NULL WHERE id = ?').run(ids.c)
    db.prepare('DELETE FROM documentos_postulacion WHERE postulacion_id = ?').run(ids.c)
    const r = await s.Jefatura.post(`/api/postulaciones/${ids.c}/derivar`).send({})
    expect(r.status).toBe(201)
    const sol = db.prepare('SELECT responsable_id, candidato_id FROM solicitudes WHERE id = ?').get(r.body.solicitudId)
    expect(sol.responsable_id).toBeNull()
    expect(sol.candidato_id).toBeGreaterThan(0)
  })
})
