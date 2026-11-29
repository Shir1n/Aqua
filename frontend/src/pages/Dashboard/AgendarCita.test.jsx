import { describe, test, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import Dashboard from './DashboardPage'

// Flujo de agenda en el Inicio: agendar, exportar a calendario y eliminar citas.
const mocks = vi.hoisted(() => ({ getDashboard: vi.fn(), getAgenda: vi.fn(), listSolicitudes: vi.fn(), crearEvento: vi.fn(), eliminarEvento: vi.fn() }))
vi.mock('../../api', () => ({ api: mocks }))
vi.mock('../../AuthContext', () => ({ useAuth: () => ({ user: { id: 1, nombre: 'Ana Soto', rol: 'Evaluador' } }) }))
vi.mock('react-router-dom', () => ({ Link: ({ to, children, state: _s, ...props }) => <a href={to} {...props}>{children}</a> }))

const solicitud = { id: 5, candidato_nombre: 'Luis Rojas', cargo: 'Supervisor', estado: 'Pendiente', responsable_id: 1 }
const citaCreada = { id: 40, solicitud_id: 5, fecha: '2099-03-10', hora: '11:15', notas: '', candidato_nombre: 'Luis Rojas', cargo: 'Supervisor', evaluador_nombre: 'Ana Soto', evaluador_id: 1 }

beforeEach(() => {
  mocks.getDashboard.mockReset().mockResolvedValue({ totalCandidatos: 1, totalSolicitudes: 1, pendientes: 1, enProceso: 0, finalizadas: 0 })
  mocks.getAgenda.mockReset().mockResolvedValue([])
  mocks.listSolicitudes.mockReset().mockResolvedValue([solicitud])
  mocks.crearEvento.mockReset().mockImplementation(async () => {
    mocks.getAgenda.mockResolvedValue([citaCreada])
    return { id: 40 }
  })
  mocks.eliminarEvento.mockReset().mockImplementation(async () => { mocks.getAgenda.mockResolvedValue([]) })
})
afterEach(() => { vi.restoreAllMocks() })

describe('Agendar cita desde el Inicio', () => {
  test('tras guardar una cita ofrece agregarla a Google Calendar o descargar .ics', async () => {
    const { container } = render(<Dashboard />)
    fireEvent.click(await screen.findByRole('button', { name: '+ Agendar cita' }))
    fireEvent.change(screen.getByRole('combobox'), { target: { value: '5' } })
    fireEvent.change(container.querySelector('input[type=date]'), { target: { value: '2099-03-10' } })
    fireEvent.change(container.querySelector('input[type=time]'), { target: { value: '11:15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cita' }))

    expect(await screen.findByText('✓ Cita guardada')).toBeInTheDocument()
    expect(mocks.crearEvento).toHaveBeenCalledWith({ solicitudId: 5, fecha: '2099-03-10', hora: '11:15', notas: '' })
    const enlace = screen.getByRole('link', { name: /^Agregar a Google Calendar$/ })
    const url = new URL(enlace.getAttribute('href'))
    expect(url.searchParams.get('dates')).toBe('20990310T111500/20990310T121500')
    expect(url.searchParams.get('text')).toBe('Evaluación psicolaboral · Luis Rojas')

    // Descarga del archivo .ics (Outlook / Apple Calendar)
    const crearUrl = vi.fn(() => 'blob:cita')
    globalThis.URL.createObjectURL = crearUrl
    globalThis.URL.revokeObjectURL = vi.fn()
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Descargar .ics' }))
    const blob = crearUrl.mock.calls[0][0]
    expect(blob.type).toBe('text/calendar;charset=utf-8')
    expect(await blob.text()).toContain('DTSTART;TZID=America/Santiago:20990310T111500')
    expect(clickSpy.mock.contexts[0].download).toBe('cita-2099-03-10-luis-rojas.ics')

    fireEvent.click(screen.getByLabelText('Cerrar aviso'))
    expect(screen.queryByText('✓ Cita guardada')).not.toBeInTheDocument()
  })

  test('permite eliminar una cita desde el Inicio', async () => {
    mocks.getAgenda.mockResolvedValue([citaCreada])
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    render(<Dashboard />)
    // La cita es futura: aparece en "Próximas citas" del día de hoy
    fireEvent.click(await screen.findByLabelText('Eliminar cita con Luis Rojas'))
    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar esta cita?')
    expect(mocks.eliminarEvento).toHaveBeenCalledWith(40)
    await waitFor(() => expect(screen.queryByLabelText('Eliminar cita con Luis Rojas')).not.toBeInTheDocument())
  })
})
