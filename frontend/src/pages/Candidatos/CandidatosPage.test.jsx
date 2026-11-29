import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import Candidatos from './CandidatosPage'
import { apiFalsa, error, iniciarSesion, renderEn, respuesta } from '../../test/api-falsa'

const CANDIDATOS = [
  { id: 1, nombre: 'Ana Pérez', correo: 'ana@ejemplo.cl', telefono: '+56 9 1111 1111', cargo: 'Analista de Datos', familia_cargo: 'Profesional B C' },
  { id: 2, nombre: 'Bruno Soto', correo: 'bruno@ejemplo.cl', telefono: '+56 9 2222 2222', cargo: 'Operador de Planta', familia_cargo: 'Operario Calificado' },
]

beforeEach(() => iniciarSesion('Analista'))
afterEach(() => vi.unstubAllGlobals())

describe('CandidatosPage', () => {
  test('lista los candidatos del backend con su contacto', async () => {
    apiFalsa({ 'GET /api/candidatos': CANDIDATOS })
    renderEn(<Candidatos />)
    expect(await screen.findByText('Ana Pérez')).toBeInTheDocument()
    expect(screen.getByText('bruno@ejemplo.cl')).toBeInTheDocument()
    expect(screen.getByText(/Mostrando 2 de 2 candidatos/)).toBeInTheDocument()
  })

  test('busca por texto y filtra por familia', async () => {
    apiFalsa({ 'GET /api/candidatos': CANDIDATOS })
    const { usuario } = renderEn(<Candidatos />)
    await screen.findByText('Ana Pérez')
    await usuario.type(screen.getByRole('textbox', { name: 'Buscar candidatos' }), 'operador')
    expect(screen.queryByText('Ana Pérez')).not.toBeInTheDocument()
    expect(screen.getByText('Bruno Soto')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Limpiar búsqueda' }))
    await usuario.selectOptions(screen.getByRole('combobox', { name: 'Filtrar por familia de cargo' }), 'Profesional B C')
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument()
    expect(screen.queryByText('Bruno Soto')).not.toBeInTheDocument()
  })

  test('muestra el estado vacío y permite limpiar filtros', async () => {
    apiFalsa({ 'GET /api/candidatos': CANDIDATOS })
    const { usuario } = renderEn(<Candidatos />)
    await screen.findByText('Ana Pérez')
    await usuario.type(screen.getByRole('textbox', { name: 'Buscar candidatos' }), 'zzz')
    expect(screen.getByText(/No se encontraron candidatos/)).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Limpiar filtros' }))
    expect(screen.getByText('Ana Pérez')).toBeInTheDocument()
  })

  test('elimina un candidato tras confirmar y recarga la lista', async () => {
    let lista = [...CANDIDATOS]
    const api = apiFalsa({
      'GET /api/candidatos': () => lista,
      'DELETE /api/candidatos/:id': () => { lista = lista.filter((c) => c.id !== 2); return respuesta(204) },
    })
    vi.spyOn(window, 'confirm').mockReturnValue(true)
    const { usuario } = renderEn(<Candidatos />)
    await usuario.click(await screen.findByRole('button', { name: 'Eliminar a Bruno Soto' }))
    expect(window.confirm).toHaveBeenCalledWith('¿Eliminar al candidato Bruno Soto?')
    expect(api.a('DELETE', '/api/candidatos/2')).toHaveLength(1)
    expect(await screen.findByText(/Mostrando 1 de 1/)).toBeInTheDocument()
    // La petición lleva el JWT de la sesión.
    expect(api.a('DELETE', '/api/candidatos/2')[0].headers.authorization).toMatch(/^Bearer ey/)
  })

  test('no elimina si se cancela y muestra el error del backend', async () => {
    const api = apiFalsa({ 'GET /api/candidatos': CANDIDATOS, 'DELETE /api/candidatos/:id': error(403, 'No tienes permiso para esta acción') })
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { usuario } = renderEn(<Candidatos />)
    await usuario.click(await screen.findByRole('button', { name: 'Eliminar a Ana Pérez' }))
    expect(api.a('DELETE', '/api/candidatos')).toHaveLength(0)
    confirmar.mockReturnValue(true)
    await usuario.click(screen.getByRole('button', { name: 'Eliminar a Ana Pérez' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso para esta acción')
  })

  test('muestra el error si no se puede cargar', async () => {
    apiFalsa({ 'GET /api/candidatos': error(500, 'Error interno del servidor') })
    renderEn(<Candidatos />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor')
  })

  test('el enlace de edición lleva al formulario del candidato', async () => {
    apiFalsa({ 'GET /api/candidatos': CANDIDATOS })
    renderEn(<Candidatos />)
    const fila = (await screen.findByText('Ana Pérez')).closest('tr')
    expect(within(fila).getByRole('link', { name: /Editar/ })).toHaveAttribute('href', '/candidatos/1/editar')
  })
})
