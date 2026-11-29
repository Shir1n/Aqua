import request from 'supertest'
import { db, initDb } from '../src/db.js'
import { createApp } from '../src/app.js'
import { passwordHash } from '../src/security.js'

// Datos ficticios: la base de pruebas se crea con el seed (4 usuarios, 5 candidatos, 5 solicitudes, 4 ofertas).
export const CLAVE = 'Clave-de-prueba-2026'
export const CORREOS = {
  Administrador: 'admin@aqua.test',
  Analista: 'camila@aqua.test',
  Evaluador: 'maria.victoria@aqua.test',
  Jefatura: 'jefatura@aqua.test',
}
export const ID = { Administrador: 1, Analista: 2, Evaluador: 3, Jefatura: 4 }

/** Crea la base de prueba y la app. Todas las cuentas del seed quedan con la clave CLAVE. */
export function iniciar() {
  initDb()
  db.prepare('UPDATE usuarios SET password_hash = ?, verificado = 1, activo = 1').run(passwordHash(CLAVE))
  return { app: createApp(), db }
}

/** Inicia sesión con el rol indicado y devuelve el JWT. */
export async function tokenDe(app, rol) {
  const r = await request(app).post('/api/auth/login').send({ correo: CORREOS[rol], contrasena: CLAVE })
  if (r.status !== 200) throw new Error(`No se pudo iniciar sesión como ${rol}: ${r.status}`)
  return r.body.token
}

/** Cliente supertest con la cabecera Authorization ya puesta. */
export function como(app, token) {
  const auth = (req) => req.set('Authorization', `Bearer ${token}`)
  return {
    get: (url) => auth(request(app).get(url)),
    post: (url) => auth(request(app).post(url)),
    put: (url) => auth(request(app).put(url)),
    patch: (url) => auth(request(app).patch(url)),
    delete: (url) => auth(request(app).delete(url)),
  }
}

/** Sesiones de los 4 roles. */
export async function sesiones(app) {
  const s = {}
  for (const rol of Object.keys(CORREOS)) s[rol] = como(app, await tokenDe(app, rol))
  return s
}

/** CV de prueba (PDF mínimo, ficticio). */
export const CV_PDF = Buffer.from('%PDF-1.4\n% CV ficticio para pruebas\n%%EOF\n')

export const OFERTA_VALIDA = {
  cargo: 'Operario de pruebas',
  familiaCargo: 'Operario Calificado',
  ubicacion: 'Puerto Montt',
  modalidad: 'Presencial',
  cupos: 2,
  descripcion: 'Oferta ficticia creada por las pruebas automáticas.',
  funciones: 'Operar la línea de proceso.',
  requisitos: 'Enseñanza media completa.',
  beneficios: 'Casino y transporte.',
  sueldo: '$700.000 líquidos',
}
