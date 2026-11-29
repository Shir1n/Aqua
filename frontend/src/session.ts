import type { Usuario } from './types'

// "Recordarme" marcado → localStorage (sobrevive al cierre del navegador).
// Sin marcar → sessionStorage (la sesión termina al cerrar el navegador).
const TOKEN_KEY = 'aqua.token'
const USER_KEY = 'aqua.user'

function stores(): Storage[] {
  const out: Storage[] = []
  try { out.push(localStorage) } catch { /* almacenamiento bloqueado */ }
  try { out.push(sessionStorage) } catch { /* almacenamiento bloqueado */ }
  return out
}

/**
 * Momento de vencimiento (ms) leído del campo `exp` del JWT, o null si no se puede leer.
 * Solo se lee para saber cuándo cerrar la sesión en la interfaz: la firma la valida el backend.
 */
export function tokenExpiraEn(token: string): number | null {
  const partes = token.split('.')
  if (partes.length !== 3) return null
  try {
    const base64 = partes[1].replace(/-/g, '+').replace(/_/g, '/')
    const payload = JSON.parse(atob(base64.padEnd(base64.length + (4 - base64.length % 4) % 4, '=')))
    return typeof payload.exp === 'number' ? payload.exp * 1000 : null
  } catch {
    return null
  }
}

export function tokenVencido(token: string, ahora = Date.now()): boolean {
  const exp = tokenExpiraEn(token)
  return exp !== null && exp <= ahora
}

export function getToken(): string {
  for (const s of stores()) {
    const token = s.getItem(TOKEN_KEY)
    if (token) {
      // Un JWT vencido no sirve: se descarta la sesión guardada.
      if (tokenVencido(token)) { clearSession(); return '' }
      return token
    }
  }
  return ''
}

export function getStoredUser(): Usuario | null {
  if (!getToken()) return null
  for (const s of stores()) {
    const raw = s.getItem(USER_KEY)
    if (raw && s.getItem(TOKEN_KEY)) {
      try { return JSON.parse(raw) as Usuario } catch { return null }
    }
  }
  return null
}

export function saveSession(user: Usuario, recordar: boolean) {
  clearSession()
  const target = recordar ? localStorage : sessionStorage
  if (user.token) target.setItem(TOKEN_KEY, user.token)
  target.setItem(USER_KEY, JSON.stringify(user))
}

/** Actualiza los datos del usuario donde ya esté guardada la sesión. */
export function updateStoredUser(user: Usuario) {
  for (const s of stores()) if (s.getItem(TOKEN_KEY)) s.setItem(USER_KEY, JSON.stringify(user))
}

export function clearSession() {
  for (const s of stores()) {
    s.removeItem(TOKEN_KEY)
    s.removeItem(USER_KEY)
  }
}
