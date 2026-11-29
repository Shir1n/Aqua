import { afterEach, describe, expect, test } from 'vitest'
import { clearSession, getStoredUser, getToken, saveSession, tokenExpiraEn, tokenVencido } from './session'

// JWT de prueba (sin firma válida: el frontend solo lee `exp`, la firma la valida el backend).
function jwtFalso(payload: object) {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64(payload)}.firma`
}
const usuario = { id: 1, nombre: 'Ana', correo: 'ana@aqua.test', rol: 'Analista' as const }

afterEach(() => clearSession())

describe('sesión con JWT', () => {
  test('lee el vencimiento del token', () => {
    expect(tokenExpiraEn(jwtFalso({ exp: 2000000000 }))).toBe(2000000000 * 1000)
    expect(tokenExpiraEn('no-es-jwt')).toBeNull()
    expect(tokenExpiraEn('a.%%%.c')).toBeNull()
    expect(tokenExpiraEn(jwtFalso({ sub: '1' }))).toBeNull()
  })

  test('detecta tokens vencidos', () => {
    const ahora = Date.UTC(2026, 10, 30)
    expect(tokenVencido(jwtFalso({ exp: ahora / 1000 - 1 }), ahora)).toBe(true)
    expect(tokenVencido(jwtFalso({ exp: ahora / 1000 + 60 }), ahora)).toBe(false)
  })

  test('guarda y recupera una sesión vigente', () => {
    const token = jwtFalso({ exp: Math.floor(Date.now() / 1000) + 3600 })
    saveSession({ ...usuario, token }, false)
    expect(getToken()).toBe(token)
    expect(getStoredUser()?.nombre).toBe('Ana')
  })

  test('descarta la sesión guardada si el JWT ya venció', () => {
    const token = jwtFalso({ exp: Math.floor(Date.now() / 1000) - 10 })
    saveSession({ ...usuario, token }, true)
    expect(getStoredUser()).toBeNull()
    expect(getToken()).toBe('')
    expect(localStorage.getItem('aqua.token')).toBeNull()
  })
})
