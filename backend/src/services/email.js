
import nodemailer from 'nodemailer'

let transport

function getTransport() {
  const {
    SMTP_HOST,
    SMTP_PORT = '587',
    SMTP_USER,
    SMTP_PASSWORD,
    SMTP_FROM,
  } = process.env

  if (!SMTP_HOST || !SMTP_USER || !SMTP_PASSWORD || !SMTP_FROM) {
    throw new Error(
      'SMTP no configurado: revisa backend/.env'
    )
  }

  const port = Number(SMTP_PORT)

  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new Error('SMTP_PORT inválido')
  }

  if (!transport) {
    transport = nodemailer.createTransport({
      host: SMTP_HOST,
      port,
      secure: port === 465,
      auth: {
        user: SMTP_USER,
        pass: SMTP_PASSWORD,
      },
      connectionTimeout: 12000,
      greetingTimeout: 12000,
      socketTimeout: 15000,
    })
  }

  return { client: transport, from: SMTP_FROM }
}

const correoValido = (valor) =>
  typeof valor === 'string' &&
  valor.length <= 254 &&
  /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(valor)

const limpiarHtml = (valor) =>
  String(valor ?? '').replace(/[&<>"']/g, (caracter) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[caracter])

async function enviarCorreo(destinatario, asunto, texto, html) {
  const { client, from } = getTransport()

  const correo = String(destinatario ?? '').trim()

  if (!correoValido(correo)) {
    throw new Error('Dirección de correo inválida')
  }

  const info = await client.sendMail({
    from,
    to: correo,
    subject: asunto,
    text: texto,
    html,
  })

  const aceptado = info.accepted?.some(
    (direccion) =>
      direccion.toLowerCase() === correo.toLowerCase()
  )

  if (!aceptado) {
    throw new Error(
      `SMTP no aceptó al destinatario: ${correo}`
    )
  }

  return {
    aceptado: true,
    messageId: info.messageId,
    destinatario: correo,
  }
}

// --------------------------------------------------
// 1. CÓDIGOS DE VERIFICACIÓN DE CUENTAS
// --------------------------------------------------

export async function enviarCodigoVerificacion(correo, codigo) {
  const codigoSeguro = limpiarHtml(codigo)

  const texto =
    `Tu código de verificación de SIGMA-Aqua es: ${codigo}\n\n` +
    'Vence en 10 minutos.\n' +
    'Si no solicitaste este registro, ignora este mensaje.'

  const html = `
    <div style="background:#f2f7fa;padding:32px 12px;
                font-family:Arial,sans-serif;color:#17334a">
      <div style="max-width:520px;margin:auto;background:#fff;
                  border-radius:16px;overflow:hidden;
                  border:1px solid #dce9f0">
        <div style="background:#0b3550;color:#fff;
                    padding:24px 30px">
          <div style="font-size:13px;letter-spacing:2px;
                      color:#89d9e9">
            SIGMA-AQUA
          </div>
          <h1 style="font-size:23px;margin:9px 0 0">
            Verificación de correo
          </h1>
        </div>
        <div style="padding:28px 30px">
          <p>Utiliza este código para confirmar tu cuenta:</p>
          <div style="background:#eaf6fa;border-radius:12px;
                      padding:18px;text-align:center;
                      font-size:36px;font-weight:bold;
                      letter-spacing:8px;color:#0b5277">
            ${codigoSeguro}
          </div>
          <p style="font-size:14px;color:#526d7f">
            El código vence en <strong>10 minutos</strong>.
          </p>
          <p style="font-size:13px;color:#718897">
            Si no solicitaste esta cuenta, ignora este mensaje.
          </p>
        </div>
      </div>
    </div>
  `

  await enviarCorreo(
    correo,
    'SIGMA-Aqua | Verifica tu correo electrónico',
    texto,
    html
  )
}

// --------------------------------------------------
// 2. NOTIFICACIONES DE NUEVAS SOLICITUDES
// --------------------------------------------------

export async function enviarAvisosNuevaSolicitud({
  id,
  correoSolicitante,
  reclutador,
  nombreCandidato,
  nombreCargo,
}) {
  const administrador = (
    process.env.ADMIN_NOTIFICATION_EMAIL ||
    process.env.SMTP_USER ||
    ''
  ).trim()

  const destinatarioSolicitante =
    String(correoSolicitante ?? '').trim()

  const fecha = new Date().toLocaleDateString('es-CL', {
    timeZone: 'America/Santiago',
  })

  const resultados = {
    solicitante: false,
    administrador: false,
  }

  const errores = []

  const detallesTexto =
    `Solicitud #${id}\n` +
    `Fecha: ${fecha}\n` +
    `Reclutador/a: ${reclutador}\n` +
    `Candidato/a: ${nombreCandidato}\n` +
    `Cargo: ${nombreCargo}`

  const detallesHtml = `
    <p><strong>Solicitud:</strong> #${limpiarHtml(id)}</p>
    <p><strong>Fecha:</strong> ${limpiarHtml(fecha)}</p>
    <p><strong>Reclutador/a:</strong> ${limpiarHtml(reclutador)}</p>
    <p><strong>Candidato/a:</strong> ${limpiarHtml(nombreCandidato)}</p>
    <p><strong>Cargo:</strong> ${limpiarHtml(nombreCargo)}</p>
  `

  // Confirmación al solicitante
  if (correoValido(destinatarioSolicitante)) {
    try {
      const resultado = await enviarCorreo(
        destinatarioSolicitante,
        `SIGMA-Aqua | Solicitud #${id} recibida`,
        `Hola ${reclutador},\n\n` +
          'Recibimos correctamente tu solicitud de evaluación psicolaboral.\n\n' +
          detallesTexto +
          '\n\nNuestro equipo revisará los antecedentes.\n\n' +
          'Equipo SIGMA-Aqua',
        `
          <div style="font-family:Arial,sans-serif;
                      max-width:580px;margin:auto;
                      padding:24px;color:#17334a">
            <h2>Solicitud recibida</h2>
            <p>Hola ${limpiarHtml(reclutador)},</p>
            <p>
              Recibimos correctamente tu solicitud
              de evaluación psicolaboral.
            </p>
            ${detallesHtml}
            <p>Nuestro equipo revisará los antecedentes.</p>
            <p><strong>Equipo SIGMA-Aqua</strong></p>
          </div>
        `
      )

      resultados.solicitante = true

      console.log(
        `[SIGMA-Aqua] Confirmación #${id} aceptada por SMTP:`,
        resultado.destinatario,
        resultado.messageId
      )
    } catch (error) {
      errores.push(`Solicitante: ${error.message}`)
    }
  } else {
    errores.push('Correo del solicitante inválido o ausente')
  }

  // Notificación al administrador
  if (correoValido(administrador)) {
    try {
      const resultado = await enviarCorreo(
        administrador,
        `SIGMA-Aqua | Nueva solicitud #${id}`,
        'Se registró una nueva solicitud de evaluación psicolaboral.\n\n' +
          detallesTexto +
          '\n\nIngresa al panel para revisarla.',
        `
          <div style="font-family:Arial,sans-serif;
                      max-width:580px;margin:auto;
                      padding:24px;color:#17334a">
            <h2>Nueva solicitud recibida</h2>
            ${detallesHtml}
            <p>Ingresa al panel de solicitudes para revisarla.</p>
          </div>
        `
      )

      resultados.administrador = true

      console.log(
        `[SIGMA-Aqua] Aviso administrativo #${id} aceptado por SMTP:`,
        resultado.destinatario,
        resultado.messageId
      )
    } catch (error) {
      errores.push(`Administrador: ${error.message}`)
    }
  } else {
    errores.push('Correo administrativo inválido o ausente')
  }

  console.log(`[SIGMA-Aqua] Resultado solicitud #${id}:`, {
    solicitante: resultados.solicitante
      ? 'ACEPTADO POR SMTP'
      : 'NO ENVIADO',
    administrador: resultados.administrador
      ? 'ACEPTADO POR SMTP'
      : 'NO ENVIADO',
    correoSolicitante: destinatarioSolicitante,
  })

  if (errores.length) {
    console.error(
      `[SIGMA-Aqua] Errores de correo #${id}:`,
      errores.join(' | ')
    )
  }

  return resultados
}
