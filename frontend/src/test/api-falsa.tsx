// Utilidades para pruebas de interfaz: un "servidor" falso a nivel de fetch (las páginas usan el
// api.ts real, así se prueba también la capa HTTP) y render con router y sesión reales.
import { vi } from 'vitest'
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import type { ReactElement } from 'react'
import { AuthProvider } from '../AuthContext'
import { saveSession, clearSession } from '../session'
import type { Rol } from '../types'

const MARCA = Symbol('respuesta')
type Respuesta = { [MARCA]: true; status: number; body: unknown }
/** Respuesta con código HTTP explícito (por defecto las rutas responden 200 con el valor dado). */
export const respuesta = (status: number, body?: unknown): Respuesta => ({ [MARCA]: true, status, body })
export const error = (status: number, mensaje: string) => respuesta(status, { error: mensaje })

export interface Llamada { metodo: string; url: string; cuerpo: unknown; headers: Record<string, string> }
type Manejador = unknown | ((l: Llamada) => unknown | Promise<unknown>)

/**
 * Reemplaza fetch por un servidor falso. Las claves son "MÉTODO /ruta" (con :param); el valor es
 * el cuerpo JSON a responder, `respuesta(status, body)` o una función que recibe la llamada.
 */
export function apiFalsa(rutasPropias: Record<string, Manejador>) {
  // Rutas que la app consulta siempre (validar la sesión, notificaciones); se pueden reemplazar.
  const rutas: Record<string, Manejador> = {
    'GET /api/auth/me': { id: 1 },
    'GET /api/extra/notificaciones': [],
    ...rutasPropias,
  }
  const llamadas: Llamada[] = []
  const fetchFalso = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    const metodo = (init.method || 'GET').toUpperCase()
    const ruta = url.split('?')[0]
    let cuerpo: unknown = init.body
    if (typeof cuerpo === 'string') { try { cuerpo = JSON.parse(cuerpo) } catch { /* texto */ } }
    const headers = Object.fromEntries(new Headers(init.headers as HeadersInit | undefined).entries())
    const llamada = { metodo, url, cuerpo, headers }
    llamadas.push(llamada)
    const clave = Object.keys(rutas).find((k) => {
      const [m, p] = k.split(' ')
      return m === metodo && new RegExp(`^${p.replace(/:\w+/g, '[^/]+')}$`).test(ruta)
    })
    if (!clave) return new Response(JSON.stringify({ error: `Sin respuesta simulada para ${metodo} ${url}` }), { status: 404, headers: { 'Content-Type': 'application/json' } })
    const manejador = rutas[clave]
    const valor = typeof manejador === 'function' ? await (manejador as (l: Llamada) => unknown)(llamada) : manejador
    const { status, body } = valor && typeof valor === 'object' && MARCA in valor ? (valor as Respuesta) : { status: 200, body: valor }
    if (status === 204) return new Response(null, { status })
    if (body instanceof Blob) return new Response(body, { status })
    return new Response(JSON.stringify(body ?? {}), { status, headers: { 'Content-Type': 'application/json' } })
  })
  vi.stubGlobal('fetch', fetchFalso)
  return {
    llamadas,
    fetch: fetchFalso,
    /** Llamadas hechas a un método y ruta (la ruta puede ser parcial). */
    a: (metodo: string, ruta: string) => llamadas.filter((l) => l.metodo === metodo && l.url.includes(ruta)),
  }
}

/** JWT de prueba: el frontend solo lee `exp` (la firma la valida el backend). */
export function jwtDePrueba(exp = Math.floor(Date.now() / 1000) + 3600) {
  const b64 = (o: object) => btoa(JSON.stringify(o)).replace(/=+$/, '').replace(/\+/g, '-').replace(/\//g, '_')
  return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: '1', exp })}.firma`
}

export const USUARIOS = {
  Administrador: { id: 1, nombre: 'Sistema Admin', correo: 'admin@aqua.test', rol: 'Administrador' as Rol },
  Analista: { id: 2, nombre: 'Camila Muñoz', correo: 'camila@aqua.test', rol: 'Analista' as Rol },
  Evaluador: { id: 3, nombre: 'María Victoria', correo: 'maria.victoria@aqua.test', rol: 'Evaluador' as Rol },
  Jefatura: { id: 4, nombre: 'Jefatura RRHH', correo: 'jefatura@aqua.test', rol: 'Jefatura' as Rol },
}

/** Deja una sesión guardada como si el usuario hubiera iniciado sesión. */
export function iniciarSesion(rol: keyof typeof USUARIOS = 'Analista') {
  clearSession()
  saveSession({ ...USUARIOS[rol], token: jwtDePrueba() }, false)
  return USUARIOS[rol]
}

/**
 * Renderiza un elemento dentro de AuthProvider y un MemoryRouter real.
 * `patron` es la ruta de React Router (p. ej. "/solicitudes/:id") y `url` la dirección inicial.
 * Las rutas extra permiten comprobar navegaciones (muestran su nombre).
 */
export function renderEn(ui: ReactElement, { url = '/', patron = '*', extras = [] as string[] } = {}) {
  const usuario = userEvent.setup()
  const resultado = render(
    <AuthProvider>
      <MemoryRouter initialEntries={[url]}>
        <Routes>
          <Route path={patron} element={ui} />
          {extras.map((p) => <Route key={p} path={p} element={<div>Pantalla {p}</div>} />)}
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  )
  return { usuario, ...resultado }
}
