import { beforeAll, describe, expect, test, vi } from 'vitest'
import request from 'supertest'
import jwt from 'jsonwebtoken'

// El correo se simula: las pruebas nunca contactan un servidor SMTP real.
const correo = vi.hoisted(() => ({ enviarCodigoVerificacion: vi.fn(), enviarAvisosNuevaSolicitud: vi.fn() }))
vi.mock('../src/services/email.js', () => correo)

import { CLAVE, CORREOS, ID, como, iniciar, tokenDe } from './helpers.js'
import { JWT_AUDIENCE, JWT_ISSUER, createSession, sha, verifyPassword } from '../src/security.js'

let app, db
beforeAll(() => ({ app, db } = iniciar()))

const firmar = (payload, opciones = {}, secreto = process.env.JWT_SECRET) =>
  jwt.sign(payload, secreto, { algorithm: 'HS256', issuer: JWT_ISSUER, audience: JWT_AUDIENCE, expiresIn: 60, ...opciones })

describe('POST /api/auth/login', () => {
  test('entrega un JWT HS256 con sub, rol, jti y vencimiento de 12 h', async () => {
    const r = await request(app).post('/api/auth/login').send({ correo: CORREOS.Analista, contrasena: CLAVE })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ id: ID.Analista, rol: 'Analista', tipo: 'Bearer', expiraEn: 43200 })
    const [cabecera, cuerpo] = r.body.token.split('.').slice(0, 2).map((p) => JSON.parse(Buffer.from(p, 'base64url').toString()))
    expect(cabecera.alg).toBe('HS256')
    expect(cuerpo).toMatchObject({ sub: String(ID.Analista), rol: 'Analista', iss: JWT_ISSUER, aud: JWT_AUDIENCE })
    expect(cuerpo.exp - cuerpo.iat).toBe(12 * 60 * 60)
    expect(db.prepare('SELECT usuario_id FROM sesiones WHERE token_hash = ?').get(sha(cuerpo.jti)).usuario_id).toBe(ID.Analista)
  })

  test('el correo no distingue mayúsculas', async () => {
    const r = await request(app).post('/api/auth/login').send({ correo: '  CAMILA@AQUA.TEST ', contrasena: CLAVE })
    expect(r.status).toBe(200)
  })

  test.each([
    ['contraseña incorrecta', { correo: CORREOS.Analista, contrasena: 'otra-clave-cualquiera' }],
    ['usuario inexistente', { correo: 'nadie@aqua.test', contrasena: CLAVE }],
    ['cuerpo vacío', {}],
  ])('rechaza %s con 401', async (_, cuerpo) => {
    const r = await request(app).post('/api/auth/login').send(cuerpo)
    expect(r.status).toBe(401)
    expect(r.body.error).toMatch(/Credenciales incorrectas/)
  })

  test('rechaza cuentas desactivadas y no verificadas', async () => {
    db.prepare("INSERT INTO usuarios (nombre, correo, rol, password_hash, verificado, activo) VALUES ('Inactiva', 'inactiva@aqua.test', 'Analista', (SELECT password_hash FROM usuarios WHERE id = 1), 1, 0)").run()
    db.prepare("INSERT INTO usuarios (nombre, correo, rol, password_hash, verificado, activo) VALUES ('Sin verificar', 'sinverificar@aqua.test', 'Analista', (SELECT password_hash FROM usuarios WHERE id = 1), 0, 1)").run()
    for (const c of ['inactiva@aqua.test', 'sinverificar@aqua.test']) {
      expect((await request(app).post('/api/auth/login').send({ correo: c, contrasena: CLAVE })).status).toBe(401)
    }
  })
})

describe('protección de rutas con JWT', () => {
  test('sin cabecera Authorization responde 401', async () => {
    const r = await request(app).get('/api/dashboard')
    expect(r.status).toBe(401)
    expect(r.body.error).toBe('Inicia sesión para continuar')
  })

  test('con un JWT válido permite el acceso', async () => {
    const r = await como(app, await tokenDe(app, 'Evaluador')).get('/api/auth/me')
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ id: ID.Evaluador, rol: 'Evaluador', correo: CORREOS.Evaluador })
  })

  test('rechaza firma adulterada, otra clave, alg none, emisor ajeno y formato antiguo', async () => {
    const valido = await tokenDe(app, 'Analista')
    const { jti, sub } = jwt.decode(valido)
    const casos = [
      valido.slice(0, -2) + (valido.endsWith('AA') ? 'BB' : 'AA'),
      firmar({ rol: 'Administrador' }, { subject: sub, jwtid: jti }, 'otra-clave-distinta-de-al-menos-32-caracteres'),
      jwt.sign({ rol: 'Administrador' }, null, { algorithm: 'none', subject: sub, jwtid: jti, issuer: JWT_ISSUER, audience: JWT_AUDIENCE }),
      firmar({ rol: 'Administrador' }, { subject: sub, jwtid: jti, issuer: 'otro-sistema' }),
      'a'.repeat(64),
    ]
    for (const t of casos) {
      const r = await como(app, t).get('/api/dashboard')
      expect(r.status).toBe(401)
      expect(r.body.error).toBe('Token inválido; inicia sesión nuevamente')
    }
  })

  test('distingue un token vencido', async () => {
    const { jti, sub } = jwt.decode(await tokenDe(app, 'Analista'))
    const r = await como(app, firmar({}, { subject: sub, jwtid: jti, expiresIn: -10 })).get('/api/dashboard')
    expect(r.status).toBe(401)
    expect(r.body.error).toMatch(/venció/)
  })

  test('rechaza tokens bien firmados sin sesión registrada o de otro usuario', async () => {
    const { jti } = jwt.decode(await tokenDe(app, 'Analista'))
    const sinSesion = firmar({}, { subject: String(ID.Analista), jwtid: 'jti-que-no-existe' })
    const otroUsuario = firmar({}, { subject: String(ID.Administrador), jwtid: jti })
    const sinJti = firmar({}, { subject: String(ID.Analista) })
    for (const t of [sinSesion, otroUsuario]) expect((await como(app, t).get('/api/dashboard')).body.error).toMatch(/Sesión cerrada/)
    expect((await como(app, sinJti).get('/api/dashboard')).status).toBe(401)
  })

  test('el logout invalida el token de inmediato', async () => {
    const token = await tokenDe(app, 'Jefatura')
    const cliente = como(app, token)
    expect((await cliente.get('/api/dashboard')).status).toBe(200)
    expect((await cliente.post('/api/auth/logout')).status).toBe(204)
    const r = await cliente.get('/api/dashboard')
    expect(r.status).toBe(401)
    expect(r.body.error).toMatch(/Sesión cerrada/)
  })

  test('una cuenta desactivada pierde el acceso aunque su JWT siga vigente', async () => {
    db.prepare("INSERT INTO usuarios (nombre, correo, rol, password_hash, verificado, activo) VALUES ('Temporal', 'temporal@aqua.test', 'Analista', (SELECT password_hash FROM usuarios WHERE id = 1), 1, 1)").run()
    const r = await request(app).post('/api/auth/login').send({ correo: 'temporal@aqua.test', contrasena: CLAVE })
    db.prepare("UPDATE usuarios SET activo = 0 WHERE correo = 'temporal@aqua.test'").run()
    expect((await como(app, r.body.token).get('/api/dashboard')).status).toBe(401)
  })

  test('los permisos por rol se aplican en la API (403)', async () => {
    const evaluador = como(app, await tokenDe(app, 'Evaluador'))
    const r = await evaluador.get('/api/extra/usuarios')
    expect(r.status).toBe(403)
    expect(r.body.error).toBe('No tienes permiso para esta acción')
  })
})

describe('perfil y contraseña', () => {
  test('GET /auth/usuarios y /auth/mi-actividad', async () => {
    const cliente = como(app, await tokenDe(app, 'Analista'))
    const usuarios = await cliente.get('/api/auth/usuarios')
    expect(usuarios.status).toBe(200)
    expect(usuarios.body.map((u) => u.correo)).toContain(CORREOS.Evaluador)
    expect(usuarios.body[0]).not.toHaveProperty('password_hash')
    expect((await cliente.get('/api/auth/mi-actividad')).status).toBe(200)
  })

  test('PATCH /auth/perfil valida y actualiza el nombre', async () => {
    const cliente = como(app, await tokenDe(app, 'Jefatura'))
    expect((await cliente.patch('/api/auth/perfil').send({ nombre: 'x' })).status).toBe(400)
    expect((await cliente.patch('/api/auth/perfil').send({})).status).toBe(400)
    const r = await cliente.patch('/api/auth/perfil').send({ nombre: '  Jefatura de Personas ' })
    expect(r.status).toBe(200)
    expect(r.body.nombre).toBe('Jefatura de Personas')
  })

  test('cambiar la contraseña valida datos y cierra las demás sesiones', async () => {
    db.prepare("INSERT INTO usuarios (nombre, correo, rol, password_hash, verificado, activo) VALUES ('Cambia Clave', 'cambia@aqua.test', 'Evaluador', (SELECT password_hash FROM usuarios WHERE id = 1), 1, 1)").run()
    const login = () => request(app).post('/api/auth/login').send({ correo: 'cambia@aqua.test', contrasena: CLAVE }).then((r) => r.body.token)
    const actual = como(app, await login())
    const otra = como(app, await login())
    expect((await actual.post('/api/auth/cambiar-clave').send({ actual: CLAVE, nueva: 'corta' })).status).toBe(400)
    const mal = await actual.post('/api/auth/cambiar-clave').send({ actual: 'clave-equivocada', nueva: 'Una-clave-nueva-larga' })
    expect(mal.status).toBe(403)
    const ok = await actual.post('/api/auth/cambiar-clave').send({ actual: CLAVE, nueva: 'Una-clave-nueva-larga' })
    expect(ok.status).toBe(200)
    expect((await actual.get('/api/auth/me')).status).toBe(200)
    expect((await otra.get('/api/auth/me')).status).toBe(401)
  })
})

describe('registro de cuentas con código por correo', () => {
  const datos = { nombre: 'Postulante Interno', correo: 'nuevo.analista@aqua.test', contrasena: 'Clave-de-registro-1', rol: 'Evaluador' }

  test('valida los datos y el rol permitido', async () => {
    expect((await request(app).post('/api/auth/registro').send({ ...datos, correo: 'no-es-correo' })).status).toBe(400)
    expect((await request(app).post('/api/auth/registro').send({ ...datos, contrasena: 'corta' })).status).toBe(400)
    expect((await request(app).post('/api/auth/registro').send({ ...datos, rol: 'Administrador' })).status).toBe(403)
    expect((await request(app).post('/api/auth/registro').send({ ...datos, correo: CORREOS.Analista })).status).toBe(409)
  })

  test('si el SMTP falla responde 503 y permite reintentar', async () => {
    correo.enviarCodigoVerificacion.mockRejectedValueOnce(new Error('SMTP caído'))
    const r = await request(app).post('/api/auth/registro').send({ ...datos, correo: 'falla.smtp@aqua.test' })
    expect(r.status).toBe(503)
  })

  test('registra, limita reenvíos, verifica el código y permite iniciar sesión', async () => {
    correo.enviarCodigoVerificacion.mockResolvedValue(undefined)
    const r = await request(app).post('/api/auth/registro').send(datos)
    expect(r.status).toBe(201)
    const codigo = correo.enviarCodigoVerificacion.mock.calls.at(-1)[1]
    expect(codigo).toMatch(/^\d{6}$/)
    // Un segundo registro inmediato queda limitado.
    expect((await request(app).post('/api/auth/registro').send(datos)).status).toBe(429)

    expect((await request(app).post('/api/auth/verificar').send({ correo: datos.correo, codigo: '000000' })).status).toBe(400)
    // Reintentos demasiado seguidos quedan limitados.
    expect((await request(app).post('/api/auth/verificar').send({ correo: datos.correo, codigo })).status).toBe(429)
    await new Promise((res) => setTimeout(res, 1600))
    const v = await request(app).post('/api/auth/verificar').send({ correo: datos.correo, codigo })
    expect(v.status).toBe(200)
    const login = await request(app).post('/api/auth/login').send({ correo: datos.correo, contrasena: datos.contrasena })
    expect(login.status).toBe(200)
    expect(login.body.rol).toBe('Evaluador')
  })

  test('reenviar código: 404 sin registro pendiente, 200, 429 y 503', async () => {
    expect((await request(app).post('/api/auth/reenviar-codigo').send({ correo: 'sin.registro@aqua.test' })).status).toBe(404)
    correo.enviarCodigoVerificacion.mockResolvedValue(undefined)
    const pendiente = { ...datos, correo: 'pendiente@aqua.test' }
    expect((await request(app).post('/api/auth/registro').send(pendiente)).status).toBe(201)
    expect((await request(app).post('/api/auth/reenviar-codigo').send({ correo: pendiente.correo })).status).toBe(200)
    expect((await request(app).post('/api/auth/reenviar-codigo').send({ correo: pendiente.correo })).status).toBe(429)

    const otro = { ...datos, correo: 'pendiente2@aqua.test' }
    expect((await request(app).post('/api/auth/registro').send(otro)).status).toBe(201)
    correo.enviarCodigoVerificacion.mockRejectedValueOnce(new Error('SMTP caído'))
    expect((await request(app).post('/api/auth/reenviar-codigo').send({ correo: otro.correo })).status).toBe(503)
  })

  test('verificar rechaza registros pendientes con roles no permitidos o correos ya usados', async () => {
    const { passwordHash } = await import('../src/security.js')
    const vence = new Date(Date.now() + 60000).toISOString()
    db.prepare('INSERT INTO codigos_verificacion (correo, codigo, vence_en, nombre, password_hash, rol) VALUES (?, ?, ?, ?, ?, ?)')
      .run('rol.antiguo@aqua.test', sha('123456'), vence, 'Antiguo', passwordHash(CLAVE), 'Administrador')
    expect((await request(app).post('/api/auth/verificar').send({ correo: 'rol.antiguo@aqua.test', codigo: '123456' })).status).toBe(403)
    db.prepare('INSERT INTO codigos_verificacion (correo, codigo, vence_en, nombre, password_hash, rol) VALUES (?, ?, ?, ?, ?, ?)')
      .run(CORREOS.Jefatura, sha('654321'), vence, 'Duplicado', passwordHash(CLAVE), 'Analista')
    expect((await request(app).post('/api/auth/verificar').send({ correo: CORREOS.Jefatura, codigo: '654321' })).status).toBe(409)
  })
})

describe('security.js', () => {
  test('verifica contraseñas scrypt y el formato antiguo sha256', () => {
    const stored = db.prepare('SELECT password_hash FROM usuarios WHERE id = 1').get().password_hash
    expect(verifyPassword(CLAVE, stored)).toBe(true)
    expect(verifyPassword('otra', stored)).toBe(false)
    expect(verifyPassword(CLAVE, '')).toBe(false)
    expect(verifyPassword(CLAVE, 'scrypt:mal:formato')).toBe(false)
    expect(verifyPassword('antigua', sha('antigua'))).toBe(true)
  })

  test('exige una JWT_SECRET de al menos 32 caracteres y la obliga en producción', () => {
    const original = { secreto: process.env.JWT_SECRET, entorno: process.env.NODE_ENV }
    try {
      process.env.JWT_SECRET = 'corta'
      expect(() => createSession({ id: 1, rol: 'Administrador', nombre: 'Admin' })).toThrow(/al menos 32/)
      delete process.env.JWT_SECRET
      process.env.NODE_ENV = 'production'
      expect(() => createSession({ id: 1, rol: 'Administrador', nombre: 'Admin' })).toThrow(/Falta JWT_SECRET/)
      process.env.NODE_ENV = 'development'
      const token = createSession({ id: 1, rol: 'Administrador', nombre: 'Admin' })
      expect(token.split('.')).toHaveLength(3)
      expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/clave temporal/))
    } finally {
      process.env.JWT_SECRET = original.secreto
      process.env.NODE_ENV = original.entorno
    }
  })
})
