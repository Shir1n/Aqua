import { beforeAll, describe, expect, test } from 'vitest'
import request from 'supertest'
import { CLAVE, CORREOS, ID, iniciar, sesiones } from './helpers.js'

let app, db, s
beforeAll(async () => {
  ;({ app, db } = iniciar())
  s = await sesiones(app)
})

const manana = () => new Date(Date.now() + 86400000).toISOString().slice(0, 10)

describe('agenda de citas', () => {
  let citaId

  test('POST valida datos, existencia y permisos', async () => {
    expect((await s.Evaluador.post('/api/extra/agenda').send({ solicitudId: 2, fecha: '30-11-2026', hora: '09:00' })).status).toBe(400)
    expect((await s.Evaluador.post('/api/extra/agenda').send({ solicitudId: 2, fecha: manana(), hora: '9h' })).status).toBe(400)
    expect((await s.Evaluador.post('/api/extra/agenda').send({ solicitudId: 99999, fecha: manana(), hora: '09:00' })).status).toBe(404)
    // La solicitud 3 no está asignada al evaluador.
    expect((await s.Evaluador.post('/api/extra/agenda').send({ solicitudId: 3, fecha: manana(), hora: '09:00' })).status).toBe(403)
  })

  test('el evaluador asignado agenda; se notifica y aparece en agenda y recordatorios', async () => {
    const r = await s.Evaluador.post('/api/extra/agenda').send({ solicitudId: 2, fecha: manana(), hora: '10:30', notas: 'Entrevista inicial' })
    expect(r.status).toBe(201)
    citaId = r.body.id
    const agenda = await s.Evaluador.get('/api/extra/agenda')
    expect(agenda.body.find((c) => c.id === citaId)).toMatchObject({ candidato_nombre: 'María González', hora: '10:30', evaluador_id: ID.Evaluador })
    const rec = await s.Evaluador.get('/api/extra/recordatorios')
    expect(rec.body.agenda.map((c) => c.id)).toContain(citaId)
    expect(rec.body.sinAsignar).toEqual([])
    const recAnalista = await s.Analista.get('/api/extra/recordatorios')
    expect(recAnalista.body.sinAsignar.map((x) => x.id)).toContain(3)
  })

  test('Jefatura puede agendar en cualquier solicitud y ve todas las citas', async () => {
    expect((await s.Jefatura.post('/api/extra/agenda').send({ solicitudId: 3, fecha: manana(), hora: '15:00' })).status).toBe(201)
    expect((await s.Jefatura.get('/api/extra/agenda')).body.length).toBeGreaterThanOrEqual(2)
  })

  test('DELETE: 404, 403 para quien no es el evaluador y 204', async () => {
    expect((await s.Evaluador.delete('/api/extra/agenda/99999')).status).toBe(404)
    expect((await s.Analista.delete(`/api/extra/agenda/${citaId}`)).status).toBe(403)
    expect((await s.Evaluador.delete(`/api/extra/agenda/${citaId}`)).status).toBe(204)
  })
})

describe('notificaciones', () => {
  test('lista, marca una y marca todas como leídas', async () => {
    const lista = await s.Evaluador.get('/api/extra/notificaciones')
    expect(lista.body.length).toBeGreaterThan(0)
    const id = lista.body[0].id
    expect((await s.Evaluador.patch(`/api/extra/notificaciones/${id}/leida`)).status).toBe(204)
    expect(db.prepare('SELECT leida FROM notificaciones WHERE id = ?').get(id).leida).toBe(1)
    expect((await s.Evaluador.post('/api/extra/notificaciones/leer-todas')).status).toBe(204)
    expect(db.prepare('SELECT COUNT(*) AS n FROM notificaciones WHERE usuario_id = ? AND leida = 0').get(ID.Evaluador).n).toBe(0)
  })
})

describe('dashboard y estadísticas', () => {
  test('totales por estado', async () => {
    const r = await s.Evaluador.get('/api/dashboard')
    expect(r.status).toBe(200)
    expect(r.body).toEqual({ totalCandidatos: 5, totalSolicitudes: 5, pendientes: 2, enProceso: 2, finalizadas: 1 })
  })

  test('estadísticas por mes y evaluador', async () => {
    const r = await s.Analista.get('/api/extra/estadisticas')
    expect(r.body.resumen).toMatchObject({ total: 5, finalizadas: 1 })
    expect(r.body.porMes[0]).toMatchObject({ mes: '2026-09', total: 5 })
    expect(r.body.porEvaluador.map((e) => e.nombre)).toEqual(expect.arrayContaining(['María Victoria', 'Sin asignar']))
  })
})

describe('administración de usuarios (solo Administrador)', () => {
  let nuevoId

  test('403 para otros roles', async () => {
    for (const rol of ['Analista', 'Evaluador', 'Jefatura']) expect((await s[rol].get('/api/extra/usuarios')).status).toBe(403)
    expect((await s.Administrador.get('/api/extra/usuarios')).body).toHaveLength(4)
  })

  test('crear usuario: validaciones, 409 duplicado y 201', async () => {
    const base = { nombre: 'Nuevo Evaluador', correo: 'nuevo.evaluador@aqua.test', rol: 'Evaluador', contrasena: 'Clave-nueva-segura-1' }
    expect((await s.Administrador.post('/api/extra/usuarios').send({ ...base, nombre: 'x' })).status).toBe(400)
    expect((await s.Administrador.post('/api/extra/usuarios').send({ ...base, correo: 'mal' })).status).toBe(400)
    expect((await s.Administrador.post('/api/extra/usuarios').send({ ...base, rol: 'Dios' })).status).toBe(400)
    expect((await s.Administrador.post('/api/extra/usuarios').send({ ...base, contrasena: 'corta' })).status).toBe(400)
    expect((await s.Administrador.post('/api/extra/usuarios').send({ ...base, correo: CORREOS.Analista })).status).toBe(409)
    const r = await s.Administrador.post('/api/extra/usuarios').send(base)
    expect(r.status).toBe(201)
    nuevoId = r.body.id
    expect((await request(app).post('/api/auth/login').send({ correo: base.correo, contrasena: base.contrasena })).status).toBe(200)
  })

  test('cambiar rol / desactivar cierra las sesiones del usuario', async () => {
    const login = await request(app).post('/api/auth/login').send({ correo: 'nuevo.evaluador@aqua.test', contrasena: 'Clave-nueva-segura-1' })
    expect((await s.Administrador.patch('/api/extra/usuarios/99999').send({ rol: 'Analista' })).status).toBe(404)
    expect((await s.Administrador.patch(`/api/extra/usuarios/${ID.Administrador}`).send({ rol: 'Analista' })).status).toBe(403)
    expect((await s.Administrador.patch(`/api/extra/usuarios/${nuevoId}`).send({ rol: 'Dios' })).status).toBe(400)
    expect((await s.Administrador.patch(`/api/extra/usuarios/${nuevoId}`).send({ activo: 'no' })).status).toBe(400)
    const r = await s.Administrador.patch(`/api/extra/usuarios/${nuevoId}`).send({ rol: 'Analista', activo: false })
    expect(r.status).toBe(200)
    expect(db.prepare('SELECT rol, activo FROM usuarios WHERE id = ?').get(nuevoId)).toEqual({ rol: 'Analista', activo: 0 })
    expect((await request(app).get('/api/auth/me').set('Authorization', `Bearer ${login.body.token}`)).status).toBe(401)
  })

  test('un administrador no puede quitarse su propio acceso', async () => {
    db.prepare("INSERT INTO usuarios (nombre, correo, rol, password_hash, verificado, activo) VALUES ('Admin 2', 'admin2@aqua.test', 'Administrador', (SELECT password_hash FROM usuarios WHERE id = 1), 1, 1)").run()
    const login = await request(app).post('/api/auth/login').send({ correo: 'admin2@aqua.test', contrasena: CLAVE })
    const id = login.body.id
    const r = await request(app).patch(`/api/extra/usuarios/${id}`).set('Authorization', `Bearer ${login.body.token}`).send({ activo: false })
    expect(r.status).toBe(400)
  })

  test('restablecer la contraseña de otro usuario', async () => {
    expect((await s.Administrador.put('/api/extra/usuarios/99999/clave').send({ contrasena: 'Clave-restablecida-1' })).status).toBe(404)
    expect((await s.Administrador.put(`/api/extra/usuarios/${ID.Administrador}/clave`).send({ contrasena: 'Clave-restablecida-1' })).status).toBe(400)
    expect((await s.Administrador.put(`/api/extra/usuarios/${nuevoId}/clave`).send({ contrasena: 'corta' })).status).toBe(400)
    expect((await s.Administrador.put(`/api/extra/usuarios/${nuevoId}/clave`).send({ contrasena: 'Clave-restablecida-1' })).status).toBe(200)
  })

  test('auditoría y respaldo de la base', async () => {
    const aud = await s.Administrador.get('/api/extra/auditoria')
    expect(aud.body.map((a) => a.accion)).toEqual(expect.arrayContaining(['Usuario creado', 'Usuario actualizado', 'Contraseña restablecida']))
    const resp = await s.Administrador.get('/api/extra/respaldo').buffer(true).parse((res, cb) => {
      const partes = []; res.on('data', (c) => partes.push(c)); res.on('end', () => cb(null, Buffer.concat(partes)))
    })
    expect(resp.status).toBe(200)
    expect(resp.headers['content-type']).toMatch(/sqlite/)
    expect(resp.body.subarray(0, 15).toString()).toBe('SQLite format 3')
    expect((await s.Jefatura.get('/api/extra/respaldo')).status).toBe(403)
  })
})

describe('rutas generales y documentación', () => {
  test('404 en JSON para rutas desconocidas', async () => {
    const r = await s.Analista.get('/api/no-existe')
    expect(r.status).toBe(404)
    expect(r.body).toEqual({ error: 'Ruta no encontrada' })
  })

  test('Swagger UI y la especificación OpenAPI son públicas', async () => {
    const spec = await request(app).get('/api/openapi.json')
    expect(spec.status).toBe(200)
    expect(spec.body.openapi).toBe('3.0.3')
    expect(spec.body.components.securitySchemes.bearerAuth).toMatchObject({ scheme: 'bearer', bearerFormat: 'JWT' })
    const ui = await request(app).get('/api/docs/')
    expect(ui.status).toBe(200)
    expect(ui.text).toMatch(/swagger-ui/i)
  })

  test('la especificación documenta exactamente las rutas de Express', async () => {
    const spec = (await request(app).get('/api/openapi.json')).body
    const prefijo = (layer) => (layer.regexp?.source ?? '').split('\\/').join('/').replace(/^\^/, '').replace('/?(?=/|$)', '')
    const rutas = []
    for (const layer of app._router.stack) {
      if (layer.name !== 'router' || !layer.handle.stack) continue
      const base = prefijo(layer)
      for (const l of layer.handle.stack) if (l.route) for (const m of Object.keys(l.route.methods)) rutas.push(`${m.toUpperCase()} ${(base + (l.route.path === '/' ? '' : l.route.path)).replace('/api', '').replace(/:(\w+)/g, '{$1}')}`)
    }
    const documentadas = Object.entries(spec.paths).flatMap(([p, ops]) => Object.keys(ops).filter((k) => k !== 'parameters').map((m) => `${m.toUpperCase()} ${p}`))
    expect(documentadas.sort()).toEqual(rutas.filter((r) => r.includes(' /')).sort())
  })

  test('errores inesperados responden 500 genérico, sin exponer detalles internos', async () => {
    const original = db.prepare
    db.prepare = () => { throw new Error('SQLITE_ERROR en C:\\ruta\\interna\\aqua.db') }
    try {
      const r = await s.Analista.get('/api/candidatos')
      expect(r.status).toBe(500)
      expect(r.body).toEqual({ error: 'Error interno del servidor' })
      expect(JSON.stringify(r.body)).not.toMatch(/SQLITE|ruta/)
      expect(console.error).toHaveBeenCalledWith(expect.objectContaining({ message: expect.stringMatching(/SQLITE_ERROR/) }))
    } finally {
      db.prepare = original
    }
    // La API sigue respondiendo después del error.
    expect((await s.Analista.get('/api/candidatos')).status).toBe(200)
  })

  test('los errores 4xx conservan su mensaje (JSON mal formado → 400)', async () => {
    const r = await request(app).post('/api/auth/login').set('Content-Type', 'application/json').send('{"correo": ')
    expect(r.status).toBe(400)
    expect(r.body.error).not.toBe('Error interno del servidor')
  })
})
