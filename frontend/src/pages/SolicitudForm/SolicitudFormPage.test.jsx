import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen } from '@testing-library/react'
import SolicitudForm from './SolicitudFormPage'
import { apiFalsa, error, iniciarSesion, renderEn } from '../../test/api-falsa'

const CANDIDATOS = [{ id: 3, nombre: 'Pedro Soto', correo: 'p@e.cl', telefono: '', cargo: 'Gruero', familia_cargo: 'Operario Calificado' }]
const USUARIOS = [{ id: 2, nombre: 'Camila Muñoz', rol: 'Analista' }, { id: 3, nombre: 'María Victoria', rol: 'Evaluador' }]
const pdf = (nombre) => new File(['%PDF-1.4'], nombre, { type: 'application/pdf' })
const abrir = () => renderEn(<SolicitudForm />, { url: '/solicitudes/nueva', patron: '/solicitudes/nueva', extras: ['/solicitudes', '/solicitudes/:id'] })

beforeEach(() => iniciarSesion('Analista'))
afterEach(() => vi.unstubAllGlobals())

describe('SolicitudFormPage', () => {
  test('al elegir el candidato completa cargo y familia; solo ofrece evaluadores como responsables', async () => {
    apiFalsa({ 'GET /api/candidatos': CANDIDATOS, 'GET /api/auth/usuarios': USUARIOS })
    const { usuario } = abrir()
    await usuario.selectOptions(await screen.findByLabelText('Candidato *'), 'Pedro Soto — Gruero')
    expect(screen.getByLabelText('Cargo *')).toHaveValue('Gruero')
    expect(screen.getByLabelText('Familia de cargo *')).toHaveValue('Operario Calificado')
    const responsable = screen.getByLabelText('Responsable (evaluador)')
    expect(await screen.findByRole('option', { name: 'María Victoria' })).toBeInTheDocument()
    expect(responsable).not.toHaveTextContent('Camila Muñoz')
    // Una solicitud nueva no puede crearse Finalizada.
    expect(screen.getByLabelText('Estado')).not.toHaveTextContent('Finalizada')
  })

  test('crea la solicitud sin documentos y vuelve al listado', async () => {
    const api = apiFalsa({ 'GET /api/candidatos': CANDIDATOS, 'GET /api/auth/usuarios': USUARIOS, 'POST /api/solicitudes': { id: 20 } })
    const { usuario } = abrir()
    await usuario.selectOptions(await screen.findByLabelText('Candidato *'), 'Pedro Soto — Gruero')
    await usuario.selectOptions(screen.getByLabelText('Responsable (evaluador)'), await screen.findByRole('option', { name: 'María Victoria' }))
    await usuario.selectOptions(screen.getByLabelText('Estado'), 'En proceso')
    await usuario.clear(screen.getByLabelText('Fecha de solicitud'))
    await usuario.type(screen.getByLabelText('Fecha de solicitud'), '2026-12-01')
    await usuario.type(screen.getByLabelText('Observaciones'), 'Indagar trabajo en altura')
    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud' }))
    expect(await screen.findByText('Pantalla /solicitudes')).toBeInTheDocument()
    expect(api.a('POST', '/api/solicitudes')[0].cuerpo).toEqual({ candidatoId: 3, cargo: 'Gruero', familiaCargo: 'Operario Calificado', fechaSolicitud: '2026-12-01', estado: 'En proceso', responsableId: 3, observaciones: 'Indagar trabajo en altura' })
  })

  test('con CV y descriptor los sube a la nueva solicitud y abre su detalle', async () => {
    const api = apiFalsa({ 'GET /api/candidatos': CANDIDATOS, 'GET /api/auth/usuarios': USUARIOS, 'POST /api/solicitudes': { id: 21 }, 'POST /api/solicitudes/21/documentos': [] })
    const { usuario } = abrir()
    await usuario.selectOptions(await screen.findByLabelText('Candidato *'), 'Pedro Soto — Gruero')
    await usuario.upload(screen.getByLabelText('Currículum (CV)'), pdf('cv.pdf'))
    await usuario.upload(screen.getByLabelText('Descriptor del cargo'), pdf('descriptor.pdf'))
    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud' }))
    expect(await screen.findByText('Pantalla /solicitudes/:id')).toBeInTheDocument()
    const subida = api.a('POST', '/api/solicitudes/21/documentos')[0]
    expect(subida.cuerpo).toBeInstanceOf(FormData)
    expect(subida.cuerpo.get('cv').name).toBe('cv.pdf')
    expect(subida.cuerpo.get('descriptor').name).toBe('descriptor.pdf')
  })

  test('si falla la subida, igual abre la solicitud creada', async () => {
    apiFalsa({ 'GET /api/candidatos': CANDIDATOS, 'GET /api/auth/usuarios': USUARIOS, 'POST /api/solicitudes': { id: 22 }, 'POST /api/solicitudes/22/documentos': error(400, 'Formato no permitido: solo PDF, DOC o DOCX') })
    const { usuario } = abrir()
    await usuario.selectOptions(await screen.findByLabelText('Candidato *'), 'Pedro Soto — Gruero')
    await usuario.upload(screen.getByLabelText('Currículum (CV)'), pdf('cv.pdf'))
    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud' }))
    expect(await screen.findByText('Pantalla /solicitudes/:id')).toBeInTheDocument()
  })

  test('muestra el error del backend', async () => {
    apiFalsa({ 'GET /api/candidatos': CANDIDATOS, 'GET /api/auth/usuarios': error(500, 'x'), 'POST /api/solicitudes': error(400, 'El responsable no existe o está desactivado') })
    const { usuario } = abrir()
    await usuario.selectOptions(await screen.findByLabelText('Candidato *'), 'Pedro Soto — Gruero')
    await usuario.click(screen.getByRole('button', { name: 'Crear solicitud' }))
    expect(await screen.findByText('El responsable no existe o está desactivado')).toBeInTheDocument()
  })

  test('avisa si no se pueden cargar los candidatos y Cancelar vuelve al listado', async () => {
    apiFalsa({ 'GET /api/candidatos': error(500, 'x'), 'GET /api/auth/usuarios': [] })
    const { usuario } = abrir()
    expect(await screen.findByText('No se pudieron cargar los candidatos')).toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.getByText('Pantalla /solicitudes')).toBeInTheDocument()
  })
})
