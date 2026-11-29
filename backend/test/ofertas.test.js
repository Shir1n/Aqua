import { beforeAll, describe, expect, test } from 'vitest'
import request from 'supertest'
import { existsSync } from 'node:fs'
import { CV_PDF, OFERTA_VALIDA, iniciar, sesiones } from './helpers.js'
import { validarOferta } from '../src/routes/ofertas.js'
import { rutaAbsoluta } from '../src/carpetas.js'

let app, db, s
beforeAll(async () => {
  ;({ app, db } = iniciar())
  s = await sesiones(app)
})

describe('validarOferta', () => {
  test.each([
    [{ cargo: 'ab' }, /cargo/],
    [{ familiaCargo: 'Inventada' }, /Familia/],
    [{ ubicacion: '' }, /ubicación/],
    [{ modalidad: 'Teletrabajo' }, /modalidad/],
    [{ cupos: 0 }, /cupos/],
    [{ cupos: 2.5 }, /cupos/],
    [{ descripcion: 'corta' }, /descripción/],
    [{ funciones: '' }, /funciones/],
    [{ requisitos: 'x'.repeat(3001) }, /requisitos/],
    [{ beneficios: 'a' }, /beneficios/],
    [{ sueldo: '' }, /sueldo/],
  ])('rechaza %o', (cambio, mensaje) => {
    expect(validarOferta({ ...OFERTA_VALIDA, ...cambio }).error).toMatch(mensaje)
  })

  test('normaliza una oferta válida', () => {
    const { datos, error } = validarOferta({ ...OFERTA_VALIDA, cargo: '  Operario  ', cupos: '3' })
    expect(error).toBeUndefined()
    expect(datos).toMatchObject({ cargo: 'Operario', cupos: 3 })
    expect(validarOferta().error).toBeTruthy()
  })
})

describe('administración de ofertas (/api/ofertas)', () => {
  let ofertaId

  test('crear: 201 como borrador, 400 con datos inválidos, 403 para Evaluador', async () => {
    const r = await s.Analista.post('/api/ofertas').send(OFERTA_VALIDA)
    expect(r.status).toBe(201)
    expect(r.body).toMatchObject({ cargo: OFERTA_VALIDA.cargo, publicada: 0, fecha_publicacion: null, total_postulaciones: 0, creado_por_nombre: 'Camila Muñoz' })
    ofertaId = r.body.id
    expect((await s.Analista.post('/api/ofertas').send({ ...OFERTA_VALIDA, modalidad: 'Otra' })).status).toBe(400)
    expect((await s.Evaluador.post('/api/ofertas').send(OFERTA_VALIDA)).status).toBe(403)
  })

  test('crear publicada fija la fecha de publicación', async () => {
    const r = await s.Jefatura.post('/api/ofertas').send({ ...OFERTA_VALIDA, cargo: 'Oferta publicada al crear', publicada: true })
    expect(r.status).toBe(201)
    expect(r.body.publicada).toBe(1)
    expect(r.body.fecha_publicacion).toMatch(/^\d{4}-\d{2}-\d{2}$/)
  })

  test('listar y ver detalle', async () => {
    const lista = await s.Evaluador.get('/api/ofertas')
    expect(lista.status).toBe(200)
    expect(lista.body.some((o) => o.id === ofertaId)).toBe(true)
    expect((await s.Evaluador.get(`/api/ofertas/${ofertaId}`)).body.id).toBe(ofertaId)
    expect((await s.Evaluador.get('/api/ofertas/99999')).status).toBe(404)
  })

  test('editar: 200, 400 y 404', async () => {
    const r = await s.Analista.put(`/api/ofertas/${ofertaId}`).send({ ...OFERTA_VALIDA, cargo: 'Operario editado', cupos: 5 })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ cargo: 'Operario editado', cupos: 5 })
    expect((await s.Analista.put(`/api/ofertas/${ofertaId}`).send({ ...OFERTA_VALIDA, cupos: 500 })).status).toBe(400)
    expect((await s.Analista.put('/api/ofertas/99999').send(OFERTA_VALIDA)).status).toBe(404)
  })

  test('publicar y despublicar', async () => {
    expect((await s.Analista.patch(`/api/ofertas/${ofertaId}/publicacion`).send({ publicada: 'si' })).status).toBe(400)
    expect((await s.Analista.patch('/api/ofertas/99999/publicacion').send({ publicada: true })).status).toBe(404)
    const pub = await s.Analista.patch(`/api/ofertas/${ofertaId}/publicacion`).send({ publicada: true })
    expect(pub.body).toMatchObject({ publicada: 1 })
    const fecha = pub.body.fecha_publicacion
    const despub = await s.Analista.patch(`/api/ofertas/${ofertaId}/publicacion`).send({ publicada: false })
    expect(despub.body.publicada).toBe(0)
    // La fecha de la primera publicación se conserva.
    expect(despub.body.fecha_publicacion).toBe(fecha)
  })

  test('eliminar: solo Administración/Jefatura y sin postulaciones', async () => {
    const borrable = (await s.Analista.post('/api/ofertas').send({ ...OFERTA_VALIDA, cargo: 'Oferta a eliminar' })).body.id
    expect((await s.Analista.delete(`/api/ofertas/${borrable}`)).status).toBe(403)
    expect((await s.Jefatura.delete(`/api/ofertas/${borrable}`)).status).toBe(204)
    expect((await s.Jefatura.delete(`/api/ofertas/${borrable}`)).status).toBe(404)
  })
})

describe('portal público (/api/publico)', () => {
  test('lista solo ofertas publicadas, sin datos internos', async () => {
    const r = await request(app).get('/api/publico/ofertas')
    expect(r.status).toBe(200)
    expect(r.body.length).toBeGreaterThan(0)
    const publicadas = db.prepare('SELECT COUNT(*) AS n FROM ofertas WHERE publicada = 1').get().n
    expect(r.body).toHaveLength(publicadas)
    expect(r.body[0]).not.toHaveProperty('creado_por')
    expect(r.body[0]).not.toHaveProperty('publicada')
  })

  test('busca y filtra por familia y modalidad', async () => {
    const q = await request(app).get('/api/publico/ofertas').query({ q: 'Acuicultura' })
    expect(q.body.map((o) => o.cargo)).toEqual(['Técnico/a en Acuicultura'])
    const familia = await request(app).get('/api/publico/ofertas').query({ familia: 'Profesional B C' })
    expect(familia.body.every((o) => o.familia_cargo === 'Profesional B C')).toBe(true)
    const modalidad = await request(app).get('/api/publico/ofertas').query({ modalidad: 'Híbrida' })
    expect(modalidad.body.length).toBeGreaterThan(0)
    expect(modalidad.body.every((o) => o.modalidad === 'Híbrida')).toBe(true)
  })

  test('detalle: 200 publicada y 404 no publicada', async () => {
    const publicada = db.prepare('SELECT id FROM ofertas WHERE publicada = 1 LIMIT 1').get().id
    const borrador = db.prepare('SELECT id FROM ofertas WHERE publicada = 0 LIMIT 1').get().id
    expect((await request(app).get(`/api/publico/ofertas/${publicada}`)).status).toBe(200)
    expect((await request(app).get(`/api/publico/ofertas/${borrador}`)).status).toBe(404)
  })
})

describe('postular con CV (POST /api/publico/ofertas/:id/postulaciones)', () => {
  const postular = (ofertaId, campos = {}, cv = CV_PDF, nombreArchivo = 'cv-ficticio.pdf') => {
    const datos = { nombre: 'Valentina Ficticia', correo: 'valentina.ficticia@ejemplo.cl', telefono: '+56 9 8765 4321', ciudad: 'Osorno', mensaje: 'Me interesa el cargo.', aceptaPrivacidad: 'true', ...campos }
    let req = request(app).post(`/api/publico/ofertas/${ofertaId}/postulaciones`)
    for (const [k, v] of Object.entries(datos)) if (v !== undefined) req = req.field(k, v)
    return cv ? req.attach('cv', cv, nombreArchivo) : req
  }
  let ofertaId
  beforeAll(() => { ofertaId = db.prepare('SELECT id FROM ofertas WHERE publicada = 1 ORDER BY id LIMIT 1').get().id })

  test.each([
    [{ nombre: 'Al' }, /nombre/],
    [{ correo: 'no-es-correo' }, /correo/],
    [{ telefono: '123' }, /teléfono/],
    [{ ciudad: 'x'.repeat(81) }, /demasiado largos/],
    [{ aceptaPrivacidad: 'false' }, /aceptar/],
  ])('valida %o', async (campos, mensaje) => {
    const r = await postular(ofertaId, campos)
    expect(r.status).toBe(400)
    expect(r.body.error).toMatch(mensaje)
  })

  test('exige CV y solo acepta PDF, DOC o DOCX', async () => {
    expect((await postular(ofertaId, {}, null)).body.error).toMatch(/Adjunta tu CV/)
    const exe = await postular(ofertaId, {}, Buffer.from('MZ'), 'virus.exe')
    expect(exe.status).toBe(400)
    expect(exe.body.error).toMatch(/Formato no permitido/)
  })

  test('404 si la oferta no está publicada', async () => {
    const borrador = db.prepare('SELECT id FROM ofertas WHERE publicada = 0 LIMIT 1').get().id
    expect((await postular(borrador)).status).toBe(404)
  })

  test('201: crea candidato, postulación y carpeta privada con el CV', async () => {
    const r = await postular(ofertaId)
    expect(r.status).toBe(201)
    const p = db.prepare('SELECT * FROM postulaciones WHERE id = ?').get(r.body.id)
    expect(p).toMatchObject({ oferta_id: ofertaId, nombre: 'Valentina Ficticia', estado: 'Recibida' })
    expect(p.carpeta).toMatch(new RegExp(`^postulaciones/${String(p.id).padStart(4, '0')}_Valentina_Ficticia$`))
    const doc = db.prepare('SELECT * FROM documentos_postulacion WHERE postulacion_id = ?').get(p.id)
    expect(doc.tipo).toBe('cv')
    expect(existsSync(rutaAbsoluta(doc.ruta))).toBe(true)
    expect(db.prepare('SELECT COUNT(*) AS n FROM candidatos WHERE correo = ?').get('valentina.ficticia@ejemplo.cl').n).toBe(1)
    // Se notifica a quienes reclutan.
    expect(db.prepare("SELECT COUNT(*) AS n FROM notificaciones WHERE titulo = 'Nueva postulación'").get().n).toBeGreaterThan(0)
    // Una oferta con postulaciones no se puede eliminar.
    expect((await s.Administrador.delete(`/api/ofertas/${ofertaId}`)).status).toBe(409)
  })

  test('409 si el mismo correo postula dos veces a la misma oferta', async () => {
    expect((await postular(ofertaId)).status).toBe(409)
  })

  // Las validaciones anteriores también cuentan para el límite de 10 envíos por conexión.
  test('limita la cantidad de postulaciones por conexión (429)', async () => {
    let ultimo
    for (let i = 0; i < 12; i++) ultimo = await postular(ofertaId, { correo: `limite${i}@ejemplo.cl` })
    expect(ultimo.status).toBe(429)
  })
})
