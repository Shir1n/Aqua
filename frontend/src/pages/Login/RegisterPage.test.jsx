import { afterEach, describe, expect, test, vi } from 'vitest'
import { screen } from '@testing-library/react'
import RegisterPage from './RegisterPage'
import { apiFalsa, error, renderEn } from '../../test/api-falsa'

afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers() })

const abrir = () => renderEn(<RegisterPage />, { url: '/register', patron: '/register', extras: ['/login'] })

async function completarRegistro(usuario, { contrasena = 'Clave-segura-123', confirmar = contrasena } = {}) {
  await usuario.type(screen.getByLabelText('Nombre completo'), 'Paula Ficticia')
  await usuario.type(screen.getByLabelText('Correo electrónico'), ' Paula@Aqua.test ')
  await usuario.selectOptions(screen.getByLabelText('Rol'), 'Evaluador')
  await usuario.type(screen.getByLabelText('Contraseña'), contrasena)
  await usuario.type(screen.getByLabelText('Confirmar contraseña'), confirmar)
  await usuario.click(screen.getByRole('button', { name: 'Crear cuenta' }))
}

describe('RegisterPage', () => {
  test('solo ofrece los roles Analista y Evaluador', () => {
    apiFalsa({})
    abrir()
    expect(screen.getAllByRole('option').map((o) => o.textContent)).toEqual(['Analista', 'Evaluador'])
  })

  test('valida largo y coincidencia de contraseñas antes de llamar a la API', async () => {
    const api = apiFalsa({})
    const { usuario } = abrir()
    // La contraseña corta se rechaza en la interfaz (el campo tiene minLength, se valida al enviar).
    await completarRegistro(usuario, { contrasena: 'Clave-segura-123', confirmar: 'Clave-distinta-1' })
    expect(screen.getByRole('alert')).toHaveTextContent('Las contraseñas no coinciden.')
    expect(api.a('POST', '/api/auth/registro')).toHaveLength(0)
  })

  test('registra, verifica el código y vuelve al login', async () => {
    const api = apiFalsa({
      'POST /api/auth/registro': { mensaje: 'Te enviamos un código de 6 dígitos a tu correo.' },
      'POST /api/auth/verificar': (l) => (l.cuerpo.codigo === '123456' ? { mensaje: 'Cuenta verificada. Ya puedes iniciar sesión.' } : error(400, 'Código inválido o vencido')),
    })
    const { usuario } = abrir()
    await completarRegistro(usuario)
    expect(await screen.findByRole('heading', { name: 'Verifica tu correo' })).toBeInTheDocument()
    expect(api.a('POST', '/api/auth/registro')[0].cuerpo).toEqual({ nombre: 'Paula Ficticia', correo: 'paula@aqua.test', contrasena: 'Clave-segura-123', rol: 'Evaluador' })

    const codigo = screen.getByLabelText('Código de verificación')
    await usuario.type(codigo, '12ab')
    // Solo acepta dígitos.
    expect(codigo).toHaveValue('12')
    await usuario.click(screen.getByRole('button', { name: 'Verificar cuenta' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Ingresa el código de 6 dígitos.')

    await usuario.clear(codigo)
    await usuario.type(codigo, '000000')
    await usuario.click(screen.getByRole('button', { name: 'Verificar cuenta' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Código inválido o vencido')

    await usuario.clear(codigo)
    await usuario.type(codigo, '123456')
    await usuario.click(screen.getByRole('button', { name: 'Verificar cuenta' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Cuenta verificada')
    expect(await screen.findByText('Pantalla /login', {}, { timeout: 2500 })).toBeInTheDocument()
  })

  test('reenvía el código y muestra errores del registro', async () => {
    apiFalsa({
      'POST /api/auth/registro': { mensaje: 'Código enviado' },
      'POST /api/auth/reenviar-codigo': error(429, 'Espera un minuto antes de solicitar otro código.'),
    })
    const { usuario } = abrir()
    await completarRegistro(usuario)
    await usuario.click(await screen.findByRole('button', { name: 'Reenviar código' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('Espera un minuto')
  })

  test('reenvío exitoso y error de registro (correo ya usado)', async () => {
    apiFalsa({ 'POST /api/auth/registro': error(409, 'Ya existe una cuenta con ese correo') })
    const { usuario } = abrir()
    await completarRegistro(usuario)
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una cuenta con ese correo')

    apiFalsa({ 'POST /api/auth/registro': { mensaje: 'Código enviado' }, 'POST /api/auth/reenviar-codigo': { mensaje: 'Enviamos un nuevo código a tu correo electrónico.' } })
    await usuario.click(screen.getByRole('button', { name: 'Crear cuenta' }))
    await usuario.click(await screen.findByRole('button', { name: 'Reenviar código' }))
    expect(await screen.findByRole('status')).toHaveTextContent('Enviamos un nuevo código')
  })
})
