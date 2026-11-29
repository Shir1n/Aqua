import { describe, test, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import AgendaPage from './AgendaPage'

const mocks = vi.hoisted(() => ({ getAgenda: vi.fn(), listSolicitudes: vi.fn(), crearEvento: vi.fn(), eliminarEvento: vi.fn() }))
vi.mock('../../api', () => ({ api: mocks }))
vi.mock('react-router-dom', () => ({ Link: ({ to, children, state: _s, ...props }) => <a href={to} {...props}>{children}</a> }))

const solicitud = { id: 5, candidato_nombre: 'Luis Rojas', cargo: 'Supervisor', estado: 'Pendiente', responsable_id: 1 }
const citaCreada = { id: 40, solicitud_id: 5, fecha: '2099-03-10', hora: '11:15', notas: '', candidato_nombre: 'Luis Rojas', cargo: 'Supervisor', evaluador_nombre: 'Ana', evaluador_id: 1 }

beforeEach(() => {
  mocks.getAgenda.mockReset().mockResolvedValue([])
  mocks.listSolicitudes.mockReset().mockResolvedValue([solicitud])
  mocks.crearEvento.mockReset().mockImplementation(async () => {
    mocks.getAgenda.mockResolvedValue([citaCreada])
    return { id: 40 }
  })
})

describe('AgendaPage', () => {
  test('tras guardar una cita ofrece agregarla a Google Calendar', async () => {
    const { container } = render(<AgendaPage />)
    fireEvent.change(await screen.findByRole('combobox'), { target: { value: '5' } })
    fireEvent.change(container.querySelector('input[type=date]'), { target: { value: '2099-03-10' } })
    fireEvent.change(container.querySelector('input[type=time]'), { target: { value: '11:15' } })
    fireEvent.click(screen.getByRole('button', { name: 'Guardar cita' }))

    expect(await screen.findByText('✓ Cita guardada')).toBeInTheDocument()
    expect(mocks.crearEvento).toHaveBeenCalledWith({ solicitudId: 5, fecha: '2099-03-10', hora: '11:15', notas: '' })
    const enlace = screen.getByRole('link', { name: /Agregar a Google Calendar/ })
    const url = new URL(enlace.getAttribute('href'))
    expect(url.searchParams.get('dates')).toBe('20990310T111500/20990310T121500')
    expect(url.searchParams.get('text')).toBe('Evaluación psicolaboral · Luis Rojas')

    // Descarga del archivo .ics (Outlook / Apple Calendar)
    const crearUrl = vi.fn(() => 'blob:cita'), revocar = vi.fn()
    globalThis.URL.createObjectURL = crearUrl
    globalThis.URL.revokeObjectURL = revocar
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    fireEvent.click(screen.getByRole('button', { name: 'Descargar .ics' }))
    expect(crearUrl).toHaveBeenCalledTimes(1)
    const blob = crearUrl.mock.calls[0][0]
    expect(blob.type).toBe('text/calendar;charset=utf-8')
    expect(await blob.text()).toContain('DTSTART;TZID=America/Santiago:20990310T111500')
    expect(clickSpy.mock.contexts[0].download).toBe('cita-2099-03-10-luis-rojas.ics')
    clickSpy.mockRestore()

    fireEvent.click(screen.getByLabelText('Cerrar aviso'))
    expect(screen.queryByText('✓ Cita guardada')).not.toBeInTheDocument()
  })
})
