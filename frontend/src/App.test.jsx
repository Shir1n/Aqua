import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import App from './App'
import { apiFalsa, error, iniciarSesion, jwtDePrueba, respuesta, USUARIOS } from './test/api-falsa'
import { clearSession, getToken } from './session'

// Respuestas mínimas para que el Inicio y la barra superior se dibujen.
const BASE = {
  'GET /api/extra/agenda': [],
  'GET /api/solicitudes': [{ id: 7, candidato_nombre: 'Pedro Soto', cargo: 'Gruero', familia_cargo: 'Operario Calificado', estado: 'Pendiente', responsable_id: null, fecha_solicitud: '2026-09-20' }],
  'GET /api/dashboard': { totalCandidatos: 5, totalSolicitudes: 5, pendientes: 2, enProceso: 2, finalizadas: 1 },
  'GET /api/candidatos': [{ id: 3, nombre: 'Pedro Soto', correo: 'p@e.cl', telefono: '', cargo: 'Gruero', familia_cargo: 'Operario Calificado' }],
}

function abrirApp(ruta = '/') {
  window.history.pushState({}, '', ruta)
  const usuario = userEvent.setup()
  render(<App />)
  return usuario
}

beforeEach(() => { clearSession(); localStorage.clear() })
afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

describe('acceso y rutas protegidas', () => {
  test('sin sesión redirige al login; con credenciales válidas entra al Inicio con el JWT', async () => {
    const api = apiFalsa({ ...BASE, 'POST /api/auth/login': { ...USUARIOS.Analista, token: jwtDePrueba(), tipo: 'Bearer', expiraEn: 43200 } })
    const usuario = abrirApp('/solicitudes')
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
    await usuario.type(screen.getByLabelText('Correo'), 'camila@aqua.test')
    await usuario.type(screen.getByLabelText('Contraseña'), 'clave-de-prueba-12')
    await usuario.click(screen.getByRole('button', { name: 'Mostrar contraseña' }))
    expect(screen.getByLabelText('Contraseña')).toHaveAttribute('type', 'text')
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByText(/Buenas|Buenos/)).toBeInTheDocument()
    expect(api.a('POST', '/api/auth/login')[0].cuerpo).toEqual({ correo: 'camila@aqua.test', contrasena: 'clave-de-prueba-12' })
    expect(getToken().split('.')).toHaveLength(3)
    // Las siguientes peticiones llevan el JWT.
    expect(api.a('GET', '/api/dashboard')[0].headers.authorization).toBe(`Bearer ${getToken()}`)
  })

  test('muestra el error de credenciales', async () => {
    apiFalsa({ 'POST /api/auth/login': error(401, 'Credenciales incorrectas o cuenta no verificada') })
    const usuario = abrirApp('/login')
    await usuario.type(screen.getByLabelText('Correo'), 'x@aqua.test')
    await usuario.type(screen.getByLabelText('Contraseña'), 'mala')
    await usuario.click(screen.getByRole('button', { name: 'Ingresar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Credenciales incorrectas')
  })

  test('el menú y las rutas dependen del rol (Evaluador no ve Ofertas ni Usuarios)', async () => {
    apiFalsa(BASE)
    iniciarSesion('Evaluador')
    abrirApp('/usuarios')
    const nav = await screen.findByRole('navigation', { name: 'Navegación principal' })
    expect(within(nav).queryByText('Ofertas')).not.toBeInTheDocument()
    expect(within(nav).queryByText('Usuarios')).not.toBeInTheDocument()
    // /usuarios redirige al Inicio para quien no es Administrador.
    expect(await screen.findByText(/Buenas|Buenos/)).toBeInTheDocument()
    expect(window.location.pathname).toBe('/')
  })

  test('Administrador ve Ofertas, Postulaciones y Usuarios', async () => {
    apiFalsa(BASE)
    iniciarSesion('Administrador')
    abrirApp('/')
    const nav = await screen.findByRole('navigation', { name: 'Navegación principal' })
    for (const item of ['Inicio', 'Candidatos', 'Solicitudes', 'Ofertas', 'Postulaciones', 'Usuarios']) expect(within(nav).getByText(item)).toBeInTheDocument()
  })

  test('si la API responde 401, la sesión se cierra y vuelve al login', async () => {
    apiFalsa({ ...BASE, 'GET /api/dashboard': error(401, 'La sesión venció; inicia sesión nuevamente') })
    iniciarSesion('Analista')
    abrirApp('/')
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
    expect(getToken()).toBe('')
  })

  test('cuando el JWT vence, la interfaz cierra la sesión sola', async () => {
    apiFalsa(BASE)
    iniciarSesion('Analista')
    sessionStorage.setItem('aqua.token', jwtDePrueba(Math.floor(Date.now() / 1000) + 1))
    abrirApp('/')
    expect(await screen.findByText(/Buenas|Buenos/)).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Ingresar' }, { timeout: 3000 })).toBeInTheDocument()
  })
})

describe('barra superior y menú de usuario', () => {
  beforeEach(() => iniciarSesion('Analista'))

  test('búsqueda global: abre con el botón y con Ctrl+K, busca y navega al resultado', async () => {
    const api = apiFalsa({ ...BASE, 'GET /api/solicitudes/7': error(404, 'Solicitud no encontrada') })
    const usuario = abrirApp('/')
    await usuario.click(await screen.findByRole('button', { name: 'Buscar candidatos y solicitudes' }))
    const dialogo = screen.getByRole('dialog', { name: 'Búsqueda global' })
    await usuario.type(within(dialogo).getByRole('searchbox', { name: 'Buscar' }), 'soto')
    await waitFor(() => expect(api.a('GET', '/api/candidatos?q=soto').length).toBeGreaterThan(0))
    await usuario.click(await within(dialogo).findByRole('button', { name: /#7 · Pedro Soto/ }))
    expect(window.location.pathname).toBe('/solicitudes/7')
    expect(screen.queryByRole('dialog', { name: 'Búsqueda global' })).not.toBeInTheDocument()

    await usuario.keyboard('{Control>}k{/Control}')
    expect(screen.getByRole('dialog', { name: 'Búsqueda global' })).toBeInTheDocument()
    await usuario.keyboard('{Escape}')
    expect(screen.queryByRole('dialog', { name: 'Búsqueda global' })).not.toBeInTheDocument()
  })

  test('la búsqueda muestra errores y la ausencia de resultados', async () => {
    apiFalsa({ ...BASE, 'GET /api/candidatos': error(500, 'Error interno del servidor') })
    const usuario = abrirApp('/')
    await usuario.click(await screen.findByRole('button', { name: 'Buscar candidatos y solicitudes' }))
    expect(await screen.findByText('Error interno del servidor')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Cerrar búsqueda' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('Mi perfil: actualiza el nombre', async () => {
    const api = apiFalsa({ ...BASE, 'PATCH /api/auth/perfil': { nombre: 'Camila Muñoz Rojas' } })
    const usuario = abrirApp('/')
    await usuario.click(await screen.findByRole('button', { name: /Camila Muñoz/ }))
    await usuario.click(screen.getByRole('menuitem', { name: /Mi perfil/ }))
    const dialogo = screen.getByRole('dialog', { name: 'Configuración de usuario' })
    const nombre = within(dialogo).getByLabelText('Nombre completo')
    await usuario.clear(nombre)
    await usuario.type(nombre, 'Camila Muñoz Rojas')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    expect(await within(dialogo).findByRole('status')).toHaveTextContent('Cambios guardados correctamente')
    expect(api.a('PATCH', '/api/auth/perfil')[0].cuerpo).toEqual({ nombre: 'Camila Muñoz Rojas' })
    expect(screen.getAllByText('Camila Muñoz Rojas').length).toBeGreaterThan(0)
  })

  test('Cambiar contraseña: valida la confirmación y muestra el resultado del backend', async () => {
    const api = apiFalsa({ ...BASE, 'POST /api/auth/cambiar-clave': error(403, 'La contraseña actual es incorrecta') })
    const usuario = abrirApp('/')
    await usuario.click(await screen.findByRole('button', { name: /Camila Muñoz/ }))
    await usuario.click(screen.getByRole('menuitem', { name: /Cambiar contraseña/ }))
    const dialogo = screen.getByRole('dialog', { name: 'Configuración de usuario' })
    await usuario.type(within(dialogo).getByLabelText('Contraseña actual'), 'actual-123456')
    await usuario.type(within(dialogo).getByLabelText(/Nueva contraseña/), 'Nueva-clave-123')
    await usuario.type(within(dialogo).getByLabelText(/Confirmar/), 'Otra-clave-123')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    expect(within(dialogo).getByRole('status')).toHaveTextContent('Las contraseñas no coinciden')
    expect(api.a('POST', '/api/auth/cambiar-clave')).toHaveLength(0)
    await usuario.clear(within(dialogo).getByLabelText(/Confirmar/))
    await usuario.type(within(dialogo).getByLabelText(/Confirmar/), 'Nueva-clave-123')
    await usuario.click(within(dialogo).getByRole('button', { name: 'Guardar cambios' }))
    expect(await within(dialogo).findByText('La contraseña actual es incorrecta')).toBeInTheDocument()
    expect(api.a('POST', '/api/auth/cambiar-clave')[0].cuerpo).toEqual({ actual: 'actual-123456', nueva: 'Nueva-clave-123' })
    await usuario.click(within(dialogo).getByRole('button', { name: 'Cerrar' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  test('Mi actividad, Apariencia y Preferencias', async () => {
    apiFalsa({ ...BASE, 'GET /api/auth/mi-actividad': [{ accion: 'sesion_cerrada', detalle: 'Cierre de sesión', creado_en: '2026-11-30T12:00:00Z' }] })
    const usuario = abrirApp('/')
    const abrirPanel = async (nombre) => {
      await usuario.click(await screen.findByRole('button', { name: /Camila Muñoz/ }))
      await usuario.click(screen.getByRole('menuitem', { name: new RegExp(nombre) }))
      return screen.getByRole('dialog', { name: 'Configuración de usuario' })
    }
    expect(await within(await abrirPanel('Mi actividad')).findByText('sesion cerrada')).toBeInTheDocument()
    await usuario.keyboard('{Escape}')

    const apariencia = await abrirPanel('Apariencia')
    await usuario.click(within(apariencia).getByRole('button', { name: /Modo oscuro/ }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    await usuario.keyboard('{Escape}')

    const preferencias = await abrirPanel('Preferencias')
    expect(screen.getByRole('button', { name: /^Notificaciones/ })).toBeInTheDocument()
    await usuario.click(within(preferencias).getByRole('checkbox'))
    expect(localStorage.getItem('sigma.notify.preference')).toBe('off')
    expect(screen.queryByRole('button', { name: /^Notificaciones/ })).not.toBeInTheDocument()
  })

  test('el botón de tema alterna claro y oscuro', async () => {
    apiFalsa(BASE)
    const usuario = abrirApp('/')
    await usuario.click(await screen.findByRole('button', { name: 'Activar modo oscuro' }))
    expect(document.documentElement.dataset.theme).toBe('dark')
    await usuario.click(screen.getByRole('button', { name: 'Activar modo claro' }))
    expect(document.documentElement.dataset.theme).toBe('light')
  })

  test('menú móvil y botón volver', async () => {
    apiFalsa({ ...BASE, 'GET /api/candidatos': [] })
    const usuario = abrirApp('/')
    const menu = await screen.findByRole('button', { name: 'Abrir menú' })
    await usuario.click(menu)
    expect(menu).toHaveAttribute('aria-expanded', 'true')
    await usuario.click(screen.getByRole('button', { name: 'Cerrar menú' }))
    expect(menu).toHaveAttribute('aria-expanded', 'false')
    await usuario.click(within(screen.getByRole('navigation', { name: 'Navegación principal' })).getByText('Candidatos'))
    expect(window.location.pathname).toBe('/candidatos')
    await usuario.click(screen.getByRole('button', { name: 'Volver a la página anterior' }))
    await waitFor(() => expect(window.location.pathname).toBe('/'))
  })

  test('Cerrar sesión llama al backend, borra el token y vuelve al login', async () => {
    const api = apiFalsa({ ...BASE, 'POST /api/auth/logout': respuesta(204) })
    const usuario = abrirApp('/')
    await usuario.click(await screen.findByRole('button', { name: /Camila Muñoz/ }))
    await usuario.click(screen.getByRole('menuitem', { name: /Cerrar sesión/ }))
    expect(await screen.findByRole('button', { name: 'Ingresar' })).toBeInTheDocument()
    expect(api.a('POST', '/api/auth/logout')).toHaveLength(1)
    expect(getToken()).toBe('')
  })
})
