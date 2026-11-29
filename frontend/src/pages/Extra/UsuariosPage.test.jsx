import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import UsuariosPage from './UsuariosPage'
import { apiFalsa, error, iniciarSesion, renderEn } from '../../test/api-falsa'

const USUARIOS = [
  { id: 1, nombre: 'Sistema Admin', correo: 'admin@aqua.test', rol: 'Administrador', activo: 1, verificado: 1 },
  { id: 2, nombre: 'Camila Muñoz', correo: 'camila@aqua.test', rol: 'Analista', activo: 1, verificado: 1 },
  { id: 3, nombre: 'María Victoria', correo: 'maria.victoria@aqua.test', rol: 'Evaluador', activo: 0, verificado: 1 },
]
const AUDITORIA = [{ id: 1, accion: 'Usuario creado', detalle: 'Usuario #3', usuario_nombre: 'Sistema Admin', creado_en: '2026-11-30T12:00:00Z' }]
const fila = (nombre) => screen.getByText(nombre).closest('tr')

beforeEach(() => iniciarSesion('Administrador'))
afterEach(() => vi.unstubAllGlobals())

describe('UsuariosPage', () => {
  test('lista usuarios y auditoría; la cuenta principal está protegida', async () => {
    apiFalsa({ 'GET /api/extra/usuarios': USUARIOS, 'GET /api/extra/auditoria': AUDITORIA })
    renderEn(<UsuariosPage />)
    expect(await screen.findByText('camila@aqua.test')).toBeInTheDocument()
    expect(within(fila('Sistema Admin')).getByText('Protegido')).toBeInTheDocument()
    expect(within(fila('María Victoria')).getByText('Desactivado')).toBeInTheDocument()
    expect(screen.getByText('Usuario creado')).toBeInTheDocument()
  })

  test('crea un usuario con contraseña generada', async () => {
    const api = apiFalsa({ 'GET /api/extra/usuarios': USUARIOS, 'GET /api/extra/auditoria': [], 'POST /api/extra/usuarios': { id: 9, mensaje: 'Usuario creado; ya puede iniciar sesión con su contraseña' } })
    const { usuario } = renderEn(<UsuariosPage />)
    await screen.findByText('camila@aqua.test')
    const formulario = screen.getByRole('button', { name: 'Crear usuario' }).closest('form')
    await usuario.type(within(formulario).getByLabelText('Nombre'), 'Nueva Jefa')
    await usuario.type(within(formulario).getByLabelText('Correo'), 'nueva@aqua.test')
    await usuario.selectOptions(within(formulario).getByLabelText('Rol'), 'Jefatura')
    await usuario.click(within(formulario).getByRole('button', { name: 'Generar' }))
    const clave = within(formulario).getByLabelText(/Contraseña/)
    expect(clave.value).toHaveLength(14)
    await usuario.click(screen.getByRole('button', { name: 'Crear usuario' }))
    expect(await screen.findByText(/Entrega la contraseña a nueva@aqua.test/)).toBeInTheDocument()
    expect(api.a('POST', '/api/extra/usuarios')[0].cuerpo).toMatchObject({ nombre: 'Nueva Jefa', correo: 'nueva@aqua.test', rol: 'Jefatura', contrasena: clave.value || expect.any(String) })
  })

  test('cambia el rol y activa una cuenta tras confirmar', async () => {
    const api = apiFalsa({
      'GET /api/extra/usuarios': USUARIOS, 'GET /api/extra/auditoria': [],
      'PATCH /api/extra/usuarios/:id': { mensaje: 'Usuario actualizado; sus sesiones se cerraron' },
    })
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { usuario } = renderEn(<UsuariosPage />)
    await usuario.selectOptions(await screen.findByRole('combobox', { name: 'Rol de Camila Muñoz' }), 'Jefatura')
    expect(api.a('PATCH', '/api/extra/usuarios')).toHaveLength(0)
    confirmar.mockReturnValue(true)
    await usuario.selectOptions(screen.getByRole('combobox', { name: 'Rol de Camila Muñoz' }), 'Jefatura')
    expect(await screen.findByText('Usuario actualizado; sus sesiones se cerraron')).toBeInTheDocument()
    await usuario.click(within(fila('María Victoria')).getByRole('button', { name: 'Activar' }))
    expect(api.a('PATCH', '/api/extra/usuarios/3')[0].cuerpo).toEqual({ activo: true })
    expect(api.a('PATCH', '/api/extra/usuarios/2')[0].cuerpo).toEqual({ rol: 'Jefatura' })
  })

  test('restablece la contraseña de otro usuario', async () => {
    const api = apiFalsa({ 'GET /api/extra/usuarios': USUARIOS, 'GET /api/extra/auditoria': [], 'PUT /api/extra/usuarios/:id/clave': { mensaje: 'Contraseña restablecida; las sesiones del usuario se cerraron' } })
    const { usuario } = renderEn(<UsuariosPage />)
    await usuario.click(within(await screen.findByText('Camila Muñoz').then((e) => e.closest('tr'))).getByRole('button', { name: 'Restablecer' }))
    expect(screen.getByText('camila@aqua.test', { selector: 'strong' })).toBeInTheDocument()
    await usuario.click(screen.getAllByRole('button', { name: 'Generar' }).at(-1))
    const nueva = screen.getByLabelText('Nueva contraseña')
    expect(nueva.value).toHaveLength(14)
    await usuario.click(screen.getByRole('button', { name: 'Guardar' }))
    expect(await screen.findByText(/Contraseña restablecida/)).toBeInTheDocument()
    expect(api.a('PUT', '/api/extra/usuarios/2/clave')).toHaveLength(1)
    expect(screen.queryByLabelText('Nueva contraseña')).not.toBeInTheDocument()
  })

  test('cancelar el restablecimiento y mostrar errores del backend', async () => {
    apiFalsa({ 'GET /api/extra/usuarios': USUARIOS, 'GET /api/extra/auditoria': [], 'POST /api/extra/usuarios': error(409, 'Ya existe una cuenta con ese correo') })
    const { usuario } = renderEn(<UsuariosPage />)
    await usuario.click(within(await screen.findByText('Camila Muñoz').then((e) => e.closest('tr'))).getByRole('button', { name: 'Restablecer' }))
    await usuario.click(screen.getByRole('button', { name: 'Cancelar' }))
    expect(screen.queryByLabelText('Nueva contraseña')).not.toBeInTheDocument()
    const formulario = screen.getByRole('button', { name: 'Crear usuario' }).closest('form')
    await usuario.type(within(formulario).getByLabelText('Nombre'), 'Duplicada')
    await usuario.type(within(formulario).getByLabelText('Correo'), 'camila@aqua.test')
    await usuario.type(within(formulario).getByLabelText(/Contraseña/), 'Clave-larga-123')
    await usuario.click(screen.getByRole('button', { name: 'Crear usuario' }))
    expect(await screen.findByText('Ya existe una cuenta con ese correo')).toBeInTheDocument()
  })

  test('muestra el error si no se puede cargar', async () => {
    apiFalsa({ 'GET /api/extra/usuarios': error(403, 'No tienes permiso para esta acción'), 'GET /api/extra/auditoria': [] })
    renderEn(<UsuariosPage />)
    expect(await screen.findByText('No tienes permiso para esta acción')).toBeInTheDocument()
    expect(screen.getByText('Sin acciones registradas.')).toBeInTheDocument()
  })
})
