import { beforeEach, describe, expect, test, vi } from 'vitest'

// Se simula nodemailer: ningún correo sale realmente.
const smtp = vi.hoisted(() => ({ sendMail: vi.fn(), createTransport: vi.fn() }))
vi.mock('nodemailer', () => ({ default: { createTransport: smtp.createTransport } }))

const CONFIG = { SMTP_HOST: 'smtp.ejemplo.test', SMTP_PORT: '465', SMTP_USER: 'sistema@ejemplo.test', SMTP_PASSWORD: 'clave-ficticia', SMTP_FROM: 'SIGMA-Aqua <sistema@ejemplo.test>' }

// email.js guarda el transporte en una variable del módulo: cada prueba importa una copia nueva.
async function cargar(env = CONFIG) {
  vi.resetModules()
  for (const k of [...Object.keys(CONFIG), 'ADMIN_NOTIFICATION_EMAIL']) delete process.env[k]
  Object.assign(process.env, env)
  return import('../src/services/email.js')
}

beforeEach(() => {
  smtp.sendMail.mockReset().mockImplementation(async (m) => ({ accepted: [m.to], messageId: '<id@ejemplo>' }))
  smtp.createTransport.mockReset().mockReturnValue({ sendMail: smtp.sendMail })
})

describe('configuración SMTP', () => {
  test('falla si falta configuración', async () => {
    const { enviarCodigoVerificacion } = await cargar({})
    await expect(enviarCodigoVerificacion('a@ejemplo.cl', '123456')).rejects.toThrow(/SMTP no configurado/)
  })

  test('falla con un puerto inválido', async () => {
    const { enviarCodigoVerificacion } = await cargar({ ...CONFIG, SMTP_PORT: '99999' })
    await expect(enviarCodigoVerificacion('a@ejemplo.cl', '123456')).rejects.toThrow(/SMTP_PORT inválido/)
  })

  test('usa TLS directo en el puerto 465 y reutiliza el transporte', async () => {
    const { enviarCodigoVerificacion } = await cargar()
    await enviarCodigoVerificacion('a@ejemplo.cl', '123456')
    await enviarCodigoVerificacion('b@ejemplo.cl', '654321')
    expect(smtp.createTransport).toHaveBeenCalledTimes(1)
    expect(smtp.createTransport.mock.calls[0][0]).toMatchObject({ host: CONFIG.SMTP_HOST, port: 465, secure: true })
  })
})

describe('código de verificación', () => {
  test('envía texto y HTML con el código escapado', async () => {
    const { enviarCodigoVerificacion } = await cargar()
    await enviarCodigoVerificacion('persona@ejemplo.cl', '<123>')
    const m = smtp.sendMail.mock.calls[0][0]
    expect(m).toMatchObject({ to: 'persona@ejemplo.cl', from: CONFIG.SMTP_FROM, subject: expect.stringMatching(/Verifica/) })
    expect(m.text).toContain('<123>')
    expect(m.html).toContain('&lt;123&gt;')
    expect(m.html).not.toContain('<123>')
  })

  test('rechaza direcciones inválidas y destinatarios no aceptados por el servidor', async () => {
    const { enviarCodigoVerificacion } = await cargar()
    await expect(enviarCodigoVerificacion('no-es-correo', '1')).rejects.toThrow(/inválida/)
    smtp.sendMail.mockResolvedValueOnce({ accepted: [] })
    await expect(enviarCodigoVerificacion('persona@ejemplo.cl', '1')).rejects.toThrow(/no aceptó/)
  })
})

describe('avisos de nueva solicitud', () => {
  const datos = { id: 7, correoSolicitante: 'reclutadora@ejemplo.cl', reclutador: 'Ana <b>', nombreCandidato: 'Diego', nombreCargo: 'Técnico' }

  test('envía confirmación al solicitante y aviso al administrador configurado', async () => {
    const { enviarAvisosNuevaSolicitud } = await cargar({ ...CONFIG, ADMIN_NOTIFICATION_EMAIL: 'jefa@ejemplo.cl' })
    const r = await enviarAvisosNuevaSolicitud(datos)
    expect(r).toEqual({ solicitante: true, administrador: true })
    const destinatarios = smtp.sendMail.mock.calls.map((c) => c[0].to)
    expect(destinatarios).toEqual(['reclutadora@ejemplo.cl', 'jefa@ejemplo.cl'])
    expect(smtp.sendMail.mock.calls[0][0].html).toContain('Ana &lt;b&gt;')
  })

  test('sin ADMIN_NOTIFICATION_EMAIL avisa a SMTP_USER', async () => {
    const { enviarAvisosNuevaSolicitud } = await cargar()
    await enviarAvisosNuevaSolicitud(datos)
    expect(smtp.sendMail.mock.calls[1][0].to).toBe(CONFIG.SMTP_USER)
  })

  test('registra los errores sin lanzar excepciones', async () => {
    const { enviarAvisosNuevaSolicitud } = await cargar()
    smtp.sendMail.mockRejectedValue(new Error('conexión rechazada'))
    const r = await enviarAvisosNuevaSolicitud(datos)
    expect(r).toEqual({ solicitante: false, administrador: false })
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/Errores de correo #7/), expect.stringMatching(/conexión rechazada/))
  })

  test('correos ausentes o inválidos no se envían', async () => {
    const { enviarAvisosNuevaSolicitud } = await cargar({ ...CONFIG, SMTP_USER: 'no-valido' })
    const r = await enviarAvisosNuevaSolicitud({ ...datos, correoSolicitante: '' })
    expect(r).toEqual({ solicitante: false, administrador: false })
    expect(smtp.sendMail).not.toHaveBeenCalled()
  })
})
