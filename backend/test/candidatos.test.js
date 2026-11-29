import { beforeAll, describe, expect, test } from 'vitest'
import { existsSync } from 'node:fs'
import { iniciar, sesiones } from './helpers.js'
import { rutaAbsoluta } from '../src/carpetas.js'

let app, db, s
beforeAll(async () => {
  ;({ app, db } = iniciar())
  s = await sesiones(app)
})

const NUEVO = { nombre: 'Rocío Ficticia', correo: 'rocio@ejemplo.cl', telefono: '+56 9 7777 8888', cargo: 'Bodeguera', familiaCargo: 'Operario Calificado' }

describe('candidatos', () => {
  let id

  test('listar y buscar', async () => {
    const todos = await s.Evaluador.get('/api/candidatos')
    expect(todos.status).toBe(200)
    expect(todos.body).toHaveLength(5)
    const q = await s.Evaluador.get('/api/candidatos').query({ q: 'Gruero' })
    expect(q.body.map((c) => c.nombre)).toEqual(['Pedro Soto'])
  })

  test('crear: 400 sin campos obligatorios, 403 para Evaluador, 201 válido', async () => {
    expect((await s.Analista.post('/api/candidatos').send({ nombre: 'Sin datos' })).status).toBe(400)
    expect((await s.Evaluador.post('/api/candidatos').send(NUEVO)).status).toBe(403)
    const r = await s.Analista.post('/api/candidatos').send({ ...NUEVO, telefono: undefined })
    expect(r.status).toBe(201)
    expect(r.body).toMatchObject({ nombre: NUEVO.nombre, telefono: '', familia_cargo: NUEVO.familiaCargo })
    id = r.body.id
  })

  test('detalle e historial', async () => {
    expect((await s.Analista.get(`/api/candidatos/${id}`)).body.correo).toBe(NUEVO.correo)
    expect((await s.Analista.get('/api/candidatos/99999')).status).toBe(404)
    const h = await s.Analista.get('/api/candidatos/1/historial')
    expect(h.status).toBe(200)
    expect(h.body.candidato.nombre).toBe('Juan Pérez')
    expect(h.body.solicitudes[0]).toMatchObject({ estado: 'Finalizada', resultado: 'Recomendado' })
    expect((await s.Analista.get('/api/candidatos/99999/historial')).status).toBe(404)
  })

  test('editar solo los campos enviados y auditar el cambio', async () => {
    const r = await s.Jefatura.put(`/api/candidatos/${id}`).send({ cargo: 'Jefa de bodega', telefono: '+56 9 0000 1111' })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ cargo: 'Jefa de bodega', nombre: NUEVO.nombre })
    expect(db.prepare("SELECT detalle FROM auditoria WHERE accion = 'Candidato actualizado' ORDER BY id DESC").get().detalle).toMatch(/teléfono, cargo/)
    expect((await s.Jefatura.put('/api/candidatos/99999').send({ cargo: 'x' })).status).toBe(404)
  })

  test('eliminar: 403 para Analista, 204 para Jefatura y borra las carpetas de sus solicitudes', async () => {
    const sol = await s.Analista.post('/api/solicitudes').send({ candidatoId: id, cargo: 'Bodeguera', familiaCargo: 'Operario Calificado' })
    const carpeta = rutaAbsoluta(sol.body.carpeta)
    expect(existsSync(carpeta)).toBe(true)
    expect((await s.Analista.delete(`/api/candidatos/${id}`)).status).toBe(403)
    expect((await s.Jefatura.delete(`/api/candidatos/${id}`)).status).toBe(204)
    expect(existsSync(carpeta)).toBe(false)
    expect(db.prepare('SELECT COUNT(*) AS n FROM solicitudes WHERE candidato_id = ?').get(id).n).toBe(0)
    expect((await s.Jefatura.delete(`/api/candidatos/${id}`)).status).toBe(404)
  })
})
