import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import Dashboard from './DashboardPage'
import { apiFalsa, iniciarSesion, renderEn } from '../../test/api-falsa'
import { isoLocal, sumarDias } from '../../utils/fechas'

const hoy = isoLocal()
const cita = (id, fecha, hora, nombre) => ({ id, solicitud_id: id, fecha, hora, notas: '', candidato_nombre: nombre, cargo: 'Operario', evaluador_nombre: 'María Victoria', evaluador_id: 3 })
const CITAS = [cita(1, hoy, '09:00', 'Ana Uno'), cita(2, hoy, '10:00', 'Bruno Dos'), cita(3, hoy, '11:00', 'Carla Tres'), cita(4, sumarDias(hoy, 1), '12:00', 'Diego Cuatro')]

beforeEach(() => iniciarSesion('Evaluador'))
afterEach(() => vi.unstubAllGlobals())

const abrir = () => {
  apiFalsa({ 'GET /api/extra/agenda': CITAS, 'GET /api/solicitudes': [], 'GET /api/dashboard': { totalCandidatos: 0, totalSolicitudes: 0, pendientes: 0, enProceso: 0, finalizadas: 0 } })
  return renderEn(<Dashboard />)
}

describe('Inicio: vistas Semana y Mes de la agenda', () => {
  test('la vista Mes muestra hasta 2 citas por día con "+N más" y al tocar un día abre la vista Día', async () => {
    const { usuario } = abrir()
    await usuario.click(await screen.findByRole('tab', { name: 'Mes' }))
    const dia = screen.getByRole('button', { name: new RegExp(`, 3 citas$`) })
    const celda = dia.parentElement
    expect(within(celda).getAllByRole('link')).toHaveLength(2)
    expect(within(celda).getByText('+1 más')).toBeInTheDocument()
    await usuario.click(dia)
    expect(screen.getByRole('tab', { name: 'Día' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Carla Tres')).toBeInTheDocument()
  })

  test('navega por meses y semanas y vuelve a Hoy', async () => {
    const { usuario } = abrir()
    await usuario.click(await screen.findByRole('tab', { name: 'Mes' }))
    const titulo = () => screen.getByRole('heading', { level: 2, name: /\d{4}|Hoy|Semana/ }).textContent
    const mesActual = titulo()
    await usuario.click(screen.getByRole('button', { name: 'Siguiente' }))
    expect(titulo()).not.toBe(mesActual)
    await usuario.click(screen.getByRole('button', { name: 'Anterior' }))
    expect(titulo()).toBe(mesActual)
    await usuario.click(screen.getByRole('tab', { name: 'Semana' }))
    expect(titulo()).toMatch(/^Semana del/)
    await usuario.click(screen.getByRole('button', { name: 'Siguiente' }))
    await usuario.click(screen.getByRole('button', { name: 'Hoy' }))
    expect(titulo()).toBe('Hoy')
  })
})
