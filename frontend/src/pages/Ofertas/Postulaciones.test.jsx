import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen, waitFor } from '@testing-library/react'
import PostulacionesPage from './PostulacionesPage'
import PostulacionDetallePage from './PostulacionDetallePage'
import { apiFalsa, error, iniciarSesion, renderEn } from '../../test/api-falsa'

const POSTULACION = {
  id: 4, oferta_id: 1, nombre: 'Valentina Ficticia', correo: 'vale@ejemplo.cl', telefono: '+56 9 1', ciudad: 'Osorno', mensaje: 'Me interesa el cargo.',
  estado: 'Recibida', carpeta: 'postulaciones/0004_Valentina_Ficticia', solicitud_id: null, creado_en: '2026-11-28T12:00:00Z',
  oferta_cargo: 'Técnico/a en Acuicultura', oferta_ubicacion: 'Castro', oferta_modalidad: 'Presencial',
  documentos: [{ id: 1, tipo: 'cv', nombre: 'CV_Valentina.pdf', creado_en: '2026-11-28T12:00:00Z' }],
}
const USUARIOS = [{ id: 3, nombre: 'María Victoria', rol: 'Evaluador' }, { id: 2, nombre: 'Camila', rol: 'Analista' }]

beforeEach(() => iniciarSesion('Analista'))
afterEach(() => vi.unstubAllGlobals())

describe('PostulacionesPage', () => {
  test('lista y filtra por oferta (en la URL), estado y texto', async () => {
    const api = apiFalsa({ 'GET /api/ofertas': [{ id: 1, cargo: 'Técnico/a en Acuicultura' }], 'GET /api/postulaciones': [POSTULACION] })
    const { usuario } = renderEn(<PostulacionesPage />, { url: '/postulaciones?oferta=1', patron: '/postulaciones' })
    expect(await screen.findByText('Valentina Ficticia')).toBeInTheDocument()
    expect(screen.getByText('28-11-2026')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver postulación de Valentina Ficticia' })).toHaveAttribute('href', '/postulaciones/4')
    expect(api.a('GET', '/api/postulaciones?oferta_id=1')).toHaveLength(1)

    await usuario.selectOptions(screen.getByRole('combobox', { name: 'Filtrar por estado' }), 'Descartada')
    await waitFor(() => expect(api.a('GET', 'estado=Descartada')).toHaveLength(1))
    await usuario.selectOptions(await screen.findByRole('combobox', { name: 'Filtrar por oferta' }), 'Todas las ofertas')
    await usuario.type(screen.getByRole('textbox', { name: 'Buscar postulaciones' }), 'vale')
    await waitFor(() => expect(api.a('GET', 'q=vale').length).toBeGreaterThan(0))
    expect(api.a('GET', 'q=vale').at(-1).url).not.toContain('oferta_id')
  })

  test('estado vacío y error', async () => {
    apiFalsa({ 'GET /api/ofertas': error(500, 'x'), 'GET /api/postulaciones': [] })
    renderEn(<PostulacionesPage />)
    expect(await screen.findByText('No hay postulaciones con estos filtros.')).toBeInTheDocument()
    vi.unstubAllGlobals()
    apiFalsa({ 'GET /api/ofertas': [], 'GET /api/postulaciones': error(403, 'No tienes permiso para esta acción') })
    renderEn(<PostulacionesPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso')
  })
})

describe('PostulacionDetallePage', () => {
  const abrir = () => renderEn(<PostulacionDetallePage />, { url: '/postulaciones/4', patron: '/postulaciones/:id', extras: ['/solicitudes/:id'] })

  test('muestra los datos, la carpeta y descarga el CV con la sesión', async () => {
    const api = apiFalsa({ 'GET /api/postulaciones/4': POSTULACION, 'GET /api/auth/usuarios': USUARIOS, 'GET /api/postulaciones/4/cv': new Blob(['%PDF']) })
    globalThis.URL.createObjectURL = vi.fn(() => 'blob:cv')
    globalThis.URL.revokeObjectURL = vi.fn()
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { usuario } = abrir()
    expect(await screen.findByRole('heading', { name: /Valentina Ficticia/ })).toBeInTheDocument()
    expect(screen.getByText('postulaciones/0004_Valentina_Ficticia')).toBeInTheDocument()
    expect(screen.getByText('Me interesa el cargo.')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Descargar CV_Valentina.pdf' }))
    expect(await screen.findByText('CV descargado')).toBeInTheDocument()
    expect(api.a('GET', '/api/postulaciones/4/cv')[0].headers.authorization).toMatch(/^Bearer /)
    expect(clic.mock.contexts[0].download).toBe('CV_Valentina.pdf')
    clic.mockRestore()
  })

  test('marca en revisión, descarta y reabre', async () => {
    let actual = { ...POSTULACION }
    const api = apiFalsa({
      'GET /api/postulaciones/4': () => actual,
      'GET /api/auth/usuarios': USUARIOS,
      'PATCH /api/postulaciones/4/estado': (l) => { actual = { ...actual, estado: l.cuerpo.estado }; return actual },
    })
    const { usuario } = abrir()
    await usuario.click(await screen.findByRole('button', { name: 'Marcar en revisión' }))
    expect(await screen.findByText('Postulación en revisión')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Marcar en revisión' })).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Descartar' }))
    expect(await screen.findByText('Postulación descartada')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Derivar a evaluación' })).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Reabrir' }))
    expect(await screen.findByText('Postulación reabierta')).toBeInTheDocument()
    expect(api.a('PATCH', '/api/postulaciones/4/estado').map((l) => l.cuerpo.estado)).toEqual(['En revisión', 'Descartada', 'Recibida'])
  })

  test('deriva a evaluación con el evaluador elegido y abre la solicitud', async () => {
    const api = apiFalsa({ 'GET /api/postulaciones/4': POSTULACION, 'GET /api/auth/usuarios': USUARIOS, 'POST /api/postulaciones/4/derivar': { solicitudId: 31, mensaje: 'ok', advertencia: null } })
    const { usuario } = abrir()
    const responsable = await screen.findByLabelText('Evaluador responsable')
    expect(await screen.findByRole('option', { name: 'María Victoria' })).toBeInTheDocument()
    expect(responsable).not.toHaveTextContent('Camila')
    await usuario.selectOptions(responsable, 'María Victoria')
    await usuario.click(screen.getByRole('button', { name: 'Derivar a evaluación' }))
    expect(await screen.findByText('Pantalla /solicitudes/:id')).toBeInTheDocument()
    expect(api.a('POST', '/api/postulaciones/4/derivar')[0].cuerpo).toEqual({ responsableId: 3 })
  })

  test('muestra errores al derivar y al cargar; una derivada enlaza a su solicitud', async () => {
    apiFalsa({ 'GET /api/postulaciones/4': POSTULACION, 'GET /api/auth/usuarios': error(500, 'x'), 'POST /api/postulaciones/4/derivar': error(409, 'La postulación está descartada') })
    const { usuario } = abrir()
    await usuario.click(await screen.findByRole('button', { name: 'Derivar a evaluación' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('La postulación está descartada')

    vi.unstubAllGlobals()
    apiFalsa({ 'GET /api/postulaciones/4': { ...POSTULACION, estado: 'Derivada a evaluación', solicitud_id: 31, documentos: [], mensaje: '', telefono: '', ciudad: '', carpeta: null }, 'GET /api/auth/usuarios': [] })
    abrir()
    expect(await screen.findByRole('link', { name: 'ver solicitud #31' })).toHaveAttribute('href', '/solicitudes/31')
    expect(screen.getByText('Sin CV adjunto.')).toBeInTheDocument()
    expect(screen.getByText('El postulante no dejó un mensaje.')).toBeInTheDocument()

    vi.unstubAllGlobals()
    apiFalsa({ 'GET /api/postulaciones/4': error(404, 'Postulación no encontrada'), 'GET /api/auth/usuarios': [] })
    abrir()
    expect(await screen.findByText('Postulación no encontrada')).toBeInTheDocument()
  })
})
