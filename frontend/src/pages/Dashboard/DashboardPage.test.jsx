import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import Dashboard from './DashboardPage'
import { isoLocal, sumarDias } from '../../utils/fechas'

const mocks = vi.hoisted(() => ({ getDashboard: vi.fn(), listSolicitudes: vi.fn(), getAgenda: vi.fn(), crearEvento: vi.fn(), eliminarEvento: vi.fn() }))
const auth = vi.hoisted(() => ({ user: { id: 7, nombre: 'María Pérez', rol: 'Evaluador' } }))
vi.mock('../../api', () => ({ api: mocks }))
vi.mock('../../AuthContext', () => ({ useAuth: () => auth }))
vi.mock('react-router-dom', () => ({ Link: ({ to, children, state: _s, ...props }) => <a href={to} {...props}>{children}</a> }))

const hoy = isoLocal()
const solicitud = (id, extra = {}) => ({ id, candidato_nombre: `Candidato ${id}`, cargo: 'Operario', estado: 'Pendiente', responsable_id: 7, ...extra })
const cita = (id, fecha, hora, solicitud_id = id) => ({ id, solicitud_id, fecha, hora, notas: '', candidato_nombre: `Candidato ${solicitud_id}`, cargo: 'Operario', evaluador_nombre: 'María Pérez', evaluador_id: 7 })

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(`${hoy}T08:00:00`))
  auth.user = { id: 7, nombre: 'María Pérez', rol: 'Evaluador' }
  mocks.getDashboard.mockReset().mockResolvedValue({ totalCandidatos: 2, totalSolicitudes: 3, pendientes: 1, enProceso: 1, finalizadas: 1 })
  mocks.listSolicitudes.mockReset().mockResolvedValue([solicitud(1), solicitud(2), solicitud(3)])
  mocks.getAgenda.mockReset().mockResolvedValue([cita(11, hoy, '10:30', 1), cita(10, hoy, '09:00', 2), cita(12, sumarDias(hoy, 1), '11:00', 1)])
})
afterEach(() => { vi.useRealTimers() })

describe('Inicio (DashboardPage)', () => {
  test('muestra carga mientras espera la agenda', () => {
    mocks.getAgenda.mockReturnValue(new Promise(() => {}))
    render(<Dashboard />)
    expect(screen.getByText('Cargando tu agenda…')).toBeInTheDocument()
  })

  test('saluda y muestra las citas de hoy ordenadas por hora', async () => {
    render(<Dashboard />)
    expect(await screen.findByText(/Buenos días, María/)).toBeInTheDocument()
    expect(screen.getByText('2 citas')).toBeInTheDocument()
    const horas = screen.getAllByText(/^\d{2}:\d{2}$/).map(el => el.textContent)
    // Hoy (09:00, 10:30) y, debajo, la próxima cita de mañana (11:00)
    expect(horas).toEqual(['09:00', '10:30', '11:00'])
    expect(screen.getByText('Próximas citas')).toBeInTheDocument()
    // Cada cita se puede agregar a Google Calendar
    const gcal = screen.getAllByLabelText(/a Google Calendar$/)
    expect(gcal).toHaveLength(3)
    expect(gcal[0].getAttribute('href')).toMatch(/^https:\/\/calendar\.google\.com\/calendar\/render\?action=TEMPLATE/)
    expect(gcal[0].getAttribute('target')).toBe('_blank')
    expect(screen.getByText('En 1 h')).toBeInTheDocument()
  })

  test('avisa de solicitudes activas sin cita', async () => {
    render(<Dashboard />)
    expect(await screen.findByText(/solicitud activa sin cita agendada/)).toBeInTheDocument()
    expect(screen.getByText('#3 · Candidato 3')).toBeInTheDocument()
  })

  test('muestra mensaje cuando no hay citas hoy', async () => {
    mocks.getAgenda.mockResolvedValue([])
    render(<Dashboard />)
    expect(await screen.findByText(/Hoy no tienes citas agendadas/)).toBeInTheDocument()
    expect(screen.getByText(/No hay citas para hoy/)).toBeInTheDocument()
  })

  test('administración puede filtrar solo sus citas', async () => {
    auth.user = { id: 1, nombre: 'Ana Admin', rol: 'Administrador' }
    render(<Dashboard />)
    expect(await screen.findByText('2 citas')).toBeInTheDocument()
    fireEvent.click(screen.getByLabelText('Solo mis citas'))
    expect(screen.getByText(/No hay citas para hoy/)).toBeInTheDocument()
  })

  test('muestra error si falla la carga', async () => {
    mocks.getAgenda.mockRejectedValue(new Error('No se pudo conectar'))
    render(<Dashboard />)
    expect(await screen.findByText('No se pudo conectar')).toBeInTheDocument()
  })
})
