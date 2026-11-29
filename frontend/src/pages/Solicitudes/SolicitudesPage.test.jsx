import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen } from '@testing-library/react'
import Solicitudes from './SolicitudesPage'
import { apiFalsa, error, iniciarSesion, renderEn } from '../../test/api-falsa'

const SOLICITUDES = [
  { id: 1, candidato_nombre: 'Juan Pérez', cargo: 'Operador', familia_cargo: 'Operario Calificado', estado: 'Finalizada', responsable_nombre: 'María Victoria', fecha_solicitud: '2026-09-15', creado_en: '2026-09-15T10:00:00Z' },
  { id: 2, candidato_nombre: 'María González', cargo: 'Analista de Sistemas', familia_cargo: 'Profesional B C', estado: 'En proceso', responsable_nombre: null, fecha_solicitud: '2026-09-18', creado_en: '2026-09-18T10:00:00Z' },
  { id: 3, candidato_nombre: 'Pedro Soto', cargo: 'Gruero', familia_cargo: 'Operario Calificado', estado: 'Pendiente', responsable_nombre: null, fecha_solicitud: '2026-09-20', creado_en: '2026-09-20T10:00:00Z' },
]
const filas = () => screen.getAllByRole('row').slice(1)

beforeEach(() => iniciarSesion('Analista'))
afterEach(() => vi.unstubAllGlobals())

describe('SolicitudesPage', () => {
  test('lista las solicitudes de la más reciente a la más antigua, con conteos por estado', async () => {
    apiFalsa({ 'GET /api/solicitudes': SOLICITUDES })
    renderEn(<Solicitudes />)
    expect(await screen.findByText('Pedro Soto')).toBeInTheDocument()
    expect(filas().map((f) => f.textContent)).toEqual([expect.stringContaining('Pedro Soto'), expect.stringContaining('María González'), expect.stringContaining('Juan Pérez')])
    expect(screen.getByRole('button', { name: /Pendientes\s*1/ })).toBeInTheDocument()
  })

  test('filtra por estado con las pestañas y por texto', async () => {
    apiFalsa({ 'GET /api/solicitudes': SOLICITUDES })
    const { usuario } = renderEn(<Solicitudes />)
    await screen.findByText('Pedro Soto')
    await usuario.click(screen.getByRole('button', { name: /^Finalizadas/ }))
    expect(screen.getByRole('button', { name: /^Finalizadas/ })).toHaveAttribute('aria-pressed', 'true')
    expect(filas()).toHaveLength(1)
    expect(filas()[0]).toHaveTextContent('Juan Pérez')
    await usuario.click(screen.getByRole('button', { name: /^Todas/ }))
    await usuario.type(screen.getByRole('textbox', { name: 'Buscar solicitudes' }), 'gruero')
    expect(filas()).toHaveLength(1)
    expect(filas()[0]).toHaveTextContent('Pedro Soto')
  })

  test('al hacer clic o Enter en una fila abre el detalle', async () => {
    apiFalsa({ 'GET /api/solicitudes': SOLICITUDES })
    const { usuario } = renderEn(<Solicitudes />, { url: '/solicitudes', patron: '/solicitudes', extras: ['/solicitudes/:id'] })
    await usuario.click(await screen.findByText('María González'))
    expect(screen.getByText('Pantalla /solicitudes/:id')).toBeInTheDocument()
  })

  test('Enter sobre una fila también abre el detalle', async () => {
    apiFalsa({ 'GET /api/solicitudes': SOLICITUDES })
    const { usuario } = renderEn(<Solicitudes />, { url: '/solicitudes', patron: '/solicitudes', extras: ['/solicitudes/:id'] })
    await screen.findByText('Juan Pérez')
    filas()[0].focus()
    await usuario.keyboard('{Enter}')
    expect(screen.getByText('Pantalla /solicitudes/:id')).toBeInTheDocument()
  })

  test('muestra el error si no se pueden cargar', async () => {
    apiFalsa({ 'GET /api/solicitudes': error(500, 'Error interno del servidor') })
    renderEn(<Solicitudes />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor')
  })
})
