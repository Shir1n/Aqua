import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { createEvent, fireEvent, screen, waitFor, within } from '@testing-library/react'
import KanbanPage from './KanbanPage'
import HerramientasPage from './HerramientasPage'
import BusquedaPage from './BusquedaPage'
import HistorialCandidatoPage from './HistorialCandidatoPage'
import EstadisticasPage from './EstadisticasPage'
import { apiFalsa, error, iniciarSesion, renderEn } from '../../test/api-falsa'

const SOL = (id, estado, extra = {}) => ({ id, estado, candidato_nombre: `Candidato ${id}`, cargo: 'Operario', familia_cargo: 'Operario Calificado', responsable_nombre: null, fecha_solicitud: '2026-11-30', ...extra })
const columna = (estado) => screen.getByRole('heading', { name: new RegExp(`^${estado}`) }).closest('section')

beforeEach(() => iniciarSesion('Administrador'))
afterEach(() => vi.unstubAllGlobals())

describe('Tablero Kanban: cambio de estados', () => {
  test('mueve una solicitud con el selector y confirma con el backend', async () => {
    const api = apiFalsa({ 'GET /api/solicitudes': [SOL(1, 'Pendiente'), SOL(2, 'En proceso')], 'PATCH /api/solicitudes/:id/estado': (l) => SOL(1, l.cuerpo.estado) })
    const { usuario } = renderEn(<KanbanPage />)
    const tarjeta = (await screen.findByText('#1 · Candidato 1')).closest('article')
    expect(within(columna('Pendiente')).getByText('#1 · Candidato 1')).toBeInTheDocument()
    await usuario.selectOptions(within(tarjeta).getByLabelText('Mover a'), 'En proceso')
    expect(await screen.findByRole('status')).toHaveTextContent('Solicitud #1 actualizada a En proceso')
    expect(within(columna('En proceso')).getByText('#1 · Candidato 1')).toBeInTheDocument()
    expect(api.a('PATCH', '/api/solicitudes/1/estado')[0].cuerpo).toEqual({ estado: 'En proceso' })
    await usuario.click(screen.getByRole('button', { name: 'Cerrar aviso' }))
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  test('arrastrar y soltar cambia el estado; si el backend rechaza, la tarjeta vuelve a su columna', async () => {
    apiFalsa({ 'GET /api/solicitudes': [SOL(3, 'En proceso')], 'PATCH /api/solicitudes/:id/estado': error(409, 'Finaliza primero la evaluación con resultado y fecha antes de cerrar la solicitud') })
    renderEn(<KanbanPage />)
    const tarjeta = (await screen.findByText('#3 · Candidato 3')).closest('article')
    const datos = { getData: () => '3', setData: vi.fn(), effectAllowed: '', dropEffect: '' }
    fireEvent.dragStart(tarjeta, { dataTransfer: datos })
    fireEvent.dragEnter(columna('Finalizada'), { dataTransfer: datos })
    fireEvent.dragOver(columna('Finalizada'), { dataTransfer: datos })
    const soltar = createEvent.drop(columna('Finalizada'))
    Object.defineProperty(soltar, 'dataTransfer', { value: datos })
    fireEvent(columna('Finalizada'), soltar)
    expect(await screen.findByRole('status')).toHaveTextContent('Finaliza primero la evaluación')
    await waitFor(() => expect(within(columna('En proceso')).getByText('#3 · Candidato 3')).toBeInTheDocument())
    expect(within(columna('Finalizada')).getByText('Suelta una solicitud aquí')).toBeInTheDocument()
    fireEvent.dragLeave(columna('Finalizada'), { relatedTarget: document.body })
    fireEvent.dragEnd(tarjeta)
  })

  test('error al cargar', async () => {
    apiFalsa({ 'GET /api/solicitudes': error(500, 'Error interno del servidor') })
    renderEn(<KanbanPage />)
    expect(await screen.findByRole('status')).toHaveTextContent('Error interno del servidor')
  })
})

describe('Herramientas', () => {
  test('exporta CSV de candidatos y solicitudes, y descarga el respaldo (Administrador)', async () => {
    const api = apiFalsa({
      'GET /api/extra/recordatorios': { agenda: [{ id: 1, solicitud_id: 2, candidato_nombre: 'Ana', fecha: '2026-12-01', hora: '09:00' }], sinAsignar: [{ id: 3, cargo: 'Gruero' }] },
      'GET /api/candidatos': [{ id: 1, nombre: 'Ana "La" Pérez', correo: 'a@e.cl', telefono: '', cargo: 'X', familia_cargo: 'Y' }],
      'GET /api/solicitudes': [SOL(1, 'Pendiente')],
      'GET /api/extra/respaldo': new Blob(['SQLite format 3']),
    })
    const blobs = []
    globalThis.URL.createObjectURL = vi.fn((b) => { blobs.push(b); return 'blob:x' })
    globalThis.URL.revokeObjectURL = vi.fn()
    const clic = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    const { usuario } = renderEn(<HerramientasPage />)
    expect(await screen.findByText('Ana')).toBeInTheDocument()
    expect(screen.getByText('Solicitud #3')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Exportar candidatos' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Archivo CSV compatible con Excel generado')
    // Empieza con el BOM UTF-8 (EF BB BF) para que Excel muestre bien las tildes.
    expect([...new Uint8Array(await blobs[0].arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf])
    const csv = await blobs[0].text()
    expect(csv.split('\r\n')[0]).toBe('"ID";"Nombre";"Correo";"Teléfono";"Cargo";"Familia"')
    expect(csv).toContain('"Ana ""La"" Pérez"')
    await usuario.click(screen.getByRole('button', { name: 'Exportar solicitudes' }))
    await usuario.click(screen.getByRole('button', { name: 'Descargar respaldo SQLite' }))
    expect(await screen.findByText(/Respaldo descargado/)).toBeInTheDocument()
    expect(api.a('GET', '/api/extra/respaldo')[0].headers.authorization).toMatch(/^Bearer /)
    expect(clic.mock.contexts.map((a) => a.download)).toEqual(['candidatos-sigma.csv', 'solicitudes-sigma.csv', expect.stringMatching(/^sigma-aqua-\d{4}-\d{2}-\d{2}\.sqlite$/)])
    clic.mockRestore()
  })

  test('sin recordatorios, sin respaldo para otros roles y error de respaldo', async () => {
    apiFalsa({ 'GET /api/extra/recordatorios': { agenda: [], sinAsignar: [] }, 'GET /api/extra/respaldo': error(403, 'No tienes permiso para esta acción') })
    const { usuario } = renderEn(<HerramientasPage />)
    expect(await screen.findByText('Sin citas próximas pendientes.')).toBeInTheDocument()
    expect(screen.getByText('Sin solicitudes pendientes de asignación.')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Descargar respaldo SQLite' }))
    expect(await screen.findByRole('status')).toHaveTextContent('No tienes permiso')
  })

  test('Analista no ve el respaldo', async () => {
    iniciarSesion('Analista')
    apiFalsa({ 'GET /api/extra/recordatorios': error(500, 'Error interno del servidor') })
    renderEn(<HerramientasPage />)
    expect(await screen.findByRole('status')).toHaveTextContent('Error interno del servidor')
    expect(screen.queryByRole('button', { name: 'Descargar respaldo SQLite' })).not.toBeInTheDocument()
  })
})

describe('Búsqueda y trazabilidad', () => {
  test('busca candidatos y solicitudes desde la URL', async () => {
    const api = apiFalsa({ 'GET /api/candidatos': [{ id: 3, nombre: 'Pedro Soto', cargo: 'Gruero', familia_cargo: 'Operario Calificado' }], 'GET /api/solicitudes': [SOL(7, 'Pendiente', { candidato_nombre: 'Pedro Soto' })] })
    const { usuario } = renderEn(<BusquedaPage />, { url: '/buscar?q=soto', patron: '/buscar' })
    expect(await screen.findByRole('link', { name: /Pedro Soto.*Gruero/ })).toHaveAttribute('href', '/candidatos/3/historial')
    expect(screen.getByRole('link', { name: /#7 · Pedro Soto/ })).toHaveAttribute('href', '/solicitudes/7')
    expect(api.a('GET', '/api/candidatos?q=soto')).toHaveLength(1)
    await usuario.clear(screen.getByPlaceholderText('Nombre, cargo o familia…'))
    await usuario.type(screen.getByPlaceholderText('Nombre, cargo o familia…'), 'x')
    await waitFor(() => expect(api.a('GET', '/api/candidatos?q=x').length).toBeGreaterThan(0))
  })

  test('muestra errores de búsqueda', async () => {
    apiFalsa({ 'GET /api/candidatos': error(500, 'Error interno del servidor'), 'GET /api/solicitudes': [] })
    renderEn(<BusquedaPage />, { url: '/buscar', patron: '/buscar' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor')
  })

  test('historial del candidato con solicitudes y movimientos', async () => {
    apiFalsa({ 'GET /api/candidatos/1/historial': {
      candidato: { id: 1, nombre: 'Juan Pérez' },
      solicitudes: [{ ...SOL(1, 'Finalizada'), resultado: 'Recomendado' }],
      historial: [{ id: 1, solicitud_id: 1, accion: 'Cambio de estado', detalle: 'En proceso → Finalizada', creado_en: '2026-11-30T12:00:00Z' }],
    } })
    renderEn(<HistorialCandidatoPage />, { url: '/candidatos/1/historial', patron: '/candidatos/:id/historial' })
    expect(await screen.findByText('Juan Pérez')).toBeInTheDocument()
    expect(screen.getByText(/Resultado: Recomendado/)).toBeInTheDocument()
    expect(screen.getByText('Cambio de estado')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: '← Volver' })).toHaveAttribute('href', '/candidatos')
  })

  test('historial vacío y con error', async () => {
    apiFalsa({ 'GET /api/candidatos/2/historial': { candidato: { id: 2, nombre: 'Sin Movimientos' }, solicitudes: [], historial: [] }, 'GET /api/candidatos/9/historial': error(404, 'Candidato no encontrado') })
    renderEn(<HistorialCandidatoPage />, { url: '/candidatos/2/historial', patron: '/candidatos/:id/historial' })
    expect(await screen.findByText('Sin solicitudes registradas.')).toBeInTheDocument()
    expect(screen.getByText('Sin movimientos.')).toBeInTheDocument()
    renderEn(<HistorialCandidatoPage />, { url: '/candidatos/9/historial', patron: '/candidatos/:id/historial' })
    expect(await screen.findByRole('alert')).toHaveTextContent('Candidato no encontrado')
  })
})

describe('Estadísticas', () => {
  test('muestra indicadores, gráfico por estado, solicitudes por mes y por evaluador', async () => {
    apiFalsa({
      'GET /api/extra/estadisticas': { resumen: { total: 8, finalizadas: 2, diasAproximados: 4 }, porMes: [{ mes: '2026-11', total: 5, finalizadas: 1 }], porEvaluador: [{ nombre: 'María Victoria', total: 6, finalizadas: 2 }] },
      'GET /api/dashboard': { totalCandidatos: 9, totalSolicitudes: 8, pendientes: 3, enProceso: 3, finalizadas: 2 },
    })
    renderEn(<EstadisticasPage />)
    expect(await screen.findByText('25%')).toBeInTheDocument()
    expect(screen.getByText('2026-11')).toBeInTheDocument()
    expect(screen.getByRole('cell', { name: 'María Victoria' })).toBeInTheDocument()
    expect(await screen.findByRole('img', { name: '8 solicitudes en total' })).toBeInTheDocument()
  })

  test('sin datos y con error', async () => {
    apiFalsa({ 'GET /api/extra/estadisticas': { resumen: { total: 0, finalizadas: 0 }, porMes: [], porEvaluador: [] }, 'GET /api/dashboard': error(500, 'x') })
    renderEn(<EstadisticasPage />)
    expect(await screen.findByText('Sin datos aún.')).toBeInTheDocument()
    expect(screen.getByText('0%')).toBeInTheDocument()
    vi.unstubAllGlobals()
    apiFalsa({ 'GET /api/extra/estadisticas': error(403, 'Sin permiso'), 'GET /api/dashboard': {} })
    renderEn(<EstadisticasPage />)
    expect(await screen.findByText(/Sin permiso/)).toBeInTheDocument()
  })
})
