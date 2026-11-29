import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen } from '@testing-library/react'
import CandidatoForm from './CandidatoFormPage'
import { apiFalsa, error, iniciarSesion, renderEn } from '../../test/api-falsa'

beforeEach(() => iniciarSesion('Analista'))
afterEach(() => vi.unstubAllGlobals())

const existentes = [{ id: 9, nombre: 'Otro', correo: 'o@e.cl', telefono: '', cargo: 'Cargo Interno Único', familia_cargo: 'Técnico A' }]

describe('CandidatoFormPage · registrar', () => {
  test('crea el candidato con los datos ingresados y vuelve al listado', async () => {
    const api = apiFalsa({ 'GET /api/candidatos': existentes, 'POST /api/candidatos': { id: 10 } })
    const { usuario } = renderEn(<CandidatoForm />, { url: '/candidatos/nuevo', patron: '/candidatos/nuevo', extras: ['/candidatos'] })
    expect(screen.getByRole('heading', { name: 'Registrar candidato' })).toBeInTheDocument()

    await usuario.type(screen.getByLabelText('Nombre *'), 'Ana Pérez')
    await usuario.type(screen.getByLabelText('Correo *'), 'ana@ejemplo.cl')
    await usuario.type(screen.getByLabelText('Teléfono'), '+56 9 1234 5678')
    const cargo = screen.getByLabelText('Cargo al que postula *')
    expect(cargo).toBeDisabled()
    await usuario.selectOptions(screen.getByLabelText('Familia de cargo *'), 'Técnico A')
    expect(cargo).toBeEnabled()
    // El catálogo incluye cargos de referencia y los ya registrados en SIGMA-Aqua para esa familia.
    expect(await screen.findByRole('option', { name: 'Cargo Interno Único' })).toBeInTheDocument()
    await usuario.selectOptions(cargo, 'Técnico Eléctrico')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))

    expect(await screen.findByText('Pantalla /candidatos')).toBeInTheDocument()
    expect(api.a('POST', '/api/candidatos')[0].cuerpo).toEqual({ nombre: 'Ana Pérez', correo: 'ana@ejemplo.cl', telefono: '+56 9 1234 5678', cargo: 'Técnico Eléctrico', familiaCargo: 'Técnico A' })
  })

  test('permite escribir un cargo que no está en la lista', async () => {
    const api = apiFalsa({ 'GET /api/candidatos': [], 'POST /api/candidatos': { id: 11 } })
    const { usuario } = renderEn(<CandidatoForm />, { url: '/candidatos/nuevo', patron: '/candidatos/nuevo', extras: ['/candidatos'] })
    await usuario.type(screen.getByLabelText('Nombre *'), 'Luis Rojas')
    await usuario.type(screen.getByLabelText('Correo *'), 'luis@ejemplo.cl')
    await usuario.selectOptions(screen.getByLabelText('Familia de cargo *'), 'Jefatura')
    await usuario.click(screen.getByRole('checkbox', { name: 'Mi cargo no aparece en la lista' }))
    await usuario.type(screen.getByPlaceholderText('Escribe el cargo al que postula'), 'Jefe de Innovación')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByText('Pantalla /candidatos')
    expect(api.a('POST', '/api/candidatos')[0].cuerpo).toMatchObject({ cargo: 'Jefe de Innovación', familiaCargo: 'Jefatura' })
  })

  test('muestra el error del backend y no navega', async () => {
    apiFalsa({ 'GET /api/candidatos': [], 'POST /api/candidatos': error(400, 'Nombre, correo, cargo y familia de cargo son obligatorios') })
    const { usuario } = renderEn(<CandidatoForm />, { url: '/candidatos/nuevo', patron: '/candidatos/nuevo', extras: ['/candidatos'] })
    await usuario.type(screen.getByLabelText('Nombre *'), 'Sin Cargo')
    await usuario.type(screen.getByLabelText('Correo *'), 'sin@ejemplo.cl')
    await usuario.selectOptions(screen.getByLabelText('Familia de cargo *'), 'Técnico A')
    await usuario.selectOptions(screen.getByLabelText('Cargo al que postula *'), 'Técnico Eléctrico')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText('Nombre, correo, cargo y familia de cargo son obligatorios')).toBeInTheDocument()
    expect(screen.queryByText('Pantalla /candidatos')).not.toBeInTheDocument()
  })

  test('Cancelar vuelve al listado', async () => {
    apiFalsa({ 'GET /api/candidatos': error(500, 'Error interno del servidor') })
    const { usuario } = renderEn(<CandidatoForm />, { url: '/candidatos/nuevo', patron: '/candidatos/nuevo', extras: ['/candidatos'] })
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByText('Pantalla /candidatos')).toBeInTheDocument()
  })
})

describe('CandidatoFormPage · editar', () => {
  const candidato = { id: 5, nombre: 'Rocío Díaz', correo: 'rocio@ejemplo.cl', telefono: '+56 9 3', cargo: 'Cargo Personalizado', familia_cargo: 'Técnico A' }

  test('carga los datos y guarda los cambios con PUT', async () => {
    const api = apiFalsa({ 'GET /api/candidatos': [], 'GET /api/candidatos/5': candidato, 'PUT /api/candidatos/5': candidato })
    const { usuario } = renderEn(<CandidatoForm />, { url: '/candidatos/5/editar', patron: '/candidatos/:id/editar', extras: ['/candidatos'] })
    expect(screen.getByRole('heading', { name: 'Editar candidato' })).toBeInTheDocument()
    const nombre = screen.getByLabelText('Nombre *')
    expect(await screen.findByDisplayValue('Rocío Díaz')).toBe(nombre)
    // Un cargo fuera del catálogo se muestra como texto libre.
    expect(screen.getByLabelText('Cargo al que postula *')).toHaveValue('Cargo Personalizado')
    await usuario.clear(nombre)
    await usuario.type(nombre, 'Rocío Díaz Soto')
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    await screen.findByText('Pantalla /candidatos')
    expect(api.a('PUT', '/api/candidatos/5')[0].cuerpo).toMatchObject({ nombre: 'Rocío Díaz Soto', cargo: 'Cargo Personalizado' })
  })

  test('muestra un error si el candidato no existe', async () => {
    apiFalsa({ 'GET /api/candidatos': [], 'GET /api/candidatos/99': error(404, 'Candidato no encontrado') })
    renderEn(<CandidatoForm />, { url: '/candidatos/99/editar', patron: '/candidatos/:id/editar' })
    expect(await screen.findByText('Candidato no encontrado')).toBeInTheDocument()
  })
})
