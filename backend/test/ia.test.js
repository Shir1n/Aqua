import { describe, it, expect, vi } from 'vitest'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { anonimizar, sinIdentificadoresInternos, construirPrompt, analizarCandidato, extraerTextoCv, ErrorIA, EsquemaAnalisis, configuracionIA, esquemaParaGemini } from '../src/ia.js'

// Las pruebas usan un cliente falso: no llaman a la API real ni consumen créditos.

const candidato = { nombre: 'Diego Ficticio Soto', correo: 'diego.ficticio@correo-prueba.cl', telefono: '+56 9 8765 4321' }

const analisisValido = {
  resumen: 'Técnico con experiencia en centros de cultivo.',
  fortalezas_observadas: ['Experiencia en terreno'],
  aspectos_a_indagar: ['Manejo de equipos'],
  preguntas: [{ competencia: 'Trabajo en equipo', pregunta: 'Cuéntame de una vez que…', que_observar: 'Colaboración' }],
  adecuacion: { puntaje: 120, nivel: 'Alta', justificacion: 'Cumple requisitos', criterios: [{ criterio: 'Título técnico', cumplimiento: 'Cumple', evidencia: 'Técnico en acuicultura' }] },
  limitaciones: [],
}

function clienteFalso(respuesta) {
  const parse = vi.fn(async () => respuesta)
  return { cliente: { beta: { messages: { parse } } }, parse }
}

const entrada = (extra = {}) => ({
  cargo: 'Técnico/a en Acuicultura',
  familiaCargo: 'Técnico A',
  competencias: [{ nombre: 'Trabajo en equipo', descripcion: 'Colabora con otros' }],
  antecedentes: 'Solicitud del 29-11-2026. Aspectos a indagar: Postulación #5 a la oferta. Contacto: diego.ficticio@correo-prueba.cl',
  cvTexto: 'Diego Ficticio Soto · RUT 12.345.678-9 · diego.ficticio@correo-prueba.cl · +56 9 8765 4321\nlinkedin.com/in/diego\nDiego trabajó 5 años en Chiloé.',
  candidato,
  ...extra,
})

describe('anonimizar', () => {
  it('quita nombre, RUT, correo, teléfono y enlaces', () => {
    const t = anonimizar(entrada().cvTexto, candidato)
    expect(t).not.toMatch(/Diego|Soto|12\.345|correo-prueba|8765|linkedin/)
    expect(t).toContain('[CANDIDATO]')
    expect(t).toContain('[RUT]')
    expect(t).toContain('[CORREO]')
    expect(t).toContain('[TELÉFONO]')
    expect(t).toContain('[ENLACE]')
    expect(t).toContain('trabajó 5 años en Chiloé')
  })

  it('reconoce el nombre con o sin tildes y no toca palabras que solo lo contienen', () => {
    const t = anonimizar('José Pérez. Jose Perez. Pereza no.', { nombre: 'José Pérez' })
    expect(t).toBe('[CANDIDATO]. [CANDIDATO]. Pereza no.')
  })

  it('quita el encabezado completo aunque el CV traiga nombres o apellidos no registrados', () => {
    const t = anonimizar('Paula Nicole Rubilar Alarcón\nTECNÓLOGA MÉDICA\nPaula lideró el laboratorio.', { nombre: 'Paula Rubilar' })
    expect(t).not.toMatch(/Nicole|Alarcón/)
    expect(t.split('\n')[0]).toBe('[CANDIDATO]')
    expect(t).toContain('TECNÓLOGA MÉDICA')
    expect(t).toContain('[CANDIDATO] lideró el laboratorio.')
  })

  it('quita la dirección hasta el siguiente dato de contacto', () => {
    const t = anonimizar('Dirección: Freire 1190, Depto 2202, Concepción, Chile Celular: +56 9 1111 2222\nDomicilio Los Aromos 45', {})
    expect(t).not.toMatch(/Freire|1190|Aromos/)
    expect(t).toContain('Dirección: [DIRECCIÓN]')
    expect(t).toContain('Celular: [TELÉFONO]')
    expect(t).toContain('Domicilio: [DIRECCIÓN]')
  })

  it('funciona sin datos del candidato y con texto vacío', () => {
    expect(anonimizar('', {})).toBe('')
    expect(anonimizar('Escribir a ana@x.cl', undefined)).toBe('Escribir a [CORREO]')
  })
})

describe('sinIdentificadoresInternos', () => {
  it('quita los números internos para que el modelo no los lea como cantidades', () => {
    const t = sinIdentificadoresInternos('Aspectos a indagar: Postulación #5 a la oferta "Técnico". Ver solicitud #18 y oferta 2. Postulación n.º 7.')
    expect(t).not.toMatch(/#5|#18|oferta 2|n.º 7/)
    expect(t).toContain('Postulación recibida por el sistema a la oferta "Técnico"')
  })

  it('no toca números que no son identificadores', () => {
    expect(sinIdentificadoresInternos('4 años de experiencia, equipo de 3 personas')).toBe('4 años de experiencia, equipo de 3 personas')
  })
})

describe('construirPrompt', () => {
  it('incluye cargo, competencias, antecedentes y CV', () => {
    const p = construirPrompt({ cargo: 'Operador', familiaCargo: 'Operario Calificado', competencias: [{ nombre: 'Seguridad', descripcion: 'Cumple normas' }], antecedentes: 'Turnos', cvAnonimizado: 'Texto CV' })
    expect(p).toContain('Operador (familia de cargo: Operario Calificado)')
    expect(p).toContain('- Seguridad: Cumple normas')
    expect(p).toContain('Turnos')
    expect(p).toContain('Texto CV')
  })

  it('avisa al modelo cuando faltan competencias o CV', () => {
    const p = construirPrompt({ cargo: 'X', familiaCargo: 'Y', competencias: [], antecedentes: '', cvAnonimizado: '' })
    expect(p).toContain('no tiene competencias definidas')
    expect(p).toContain('No se pudo leer el CV')
  })
})

describe('analizarCandidato', () => {
  it('envía solo texto anonimizado y devuelve el análisis validado', async () => {
    const { cliente, parse } = clienteFalso({ stop_reason: 'end_turn', model: 'claude-opus-5-5', parsed_output: structuredClone(analisisValido) })
    const r = await analizarCandidato(entrada(), { proveedor: 'anthropic', cliente })

    const params = parse.mock.calls[0][0]
    const enviado = JSON.stringify(params.messages)
    expect(enviado).not.toMatch(/Diego|correo-prueba|12\.345\.678|8765/)
    expect(params.model).toBe('claude-opus-5-5')
    expect(params.fallbacks).toBe('default')
    expect(params.output_config.effort).toBe('medium')
    expect(params.system).toMatch(/no decides contratar ni descartar/)

    expect(r.analisis.adecuacion.puntaje).toBe(100) // se acota a 0–100
    expect(r.modelo).toBe('claude-opus-5-5')
    expect(r.datosEnviados).toMatch(/CV anonimizado/)
    expect(r.datosEnviados).toMatch(/No se envió el archivo/)
  })

  it('analiza sin CV y lo indica en los datos enviados', async () => {
    const { cliente, parse } = clienteFalso({ stop_reason: 'end_turn', model: 'm', parsed_output: structuredClone(analisisValido) })
    const r = await analizarCandidato(entrada({ cvTexto: '' }), { proveedor: 'anthropic', cliente })
    expect(JSON.stringify(parse.mock.calls[0][0].messages)).toContain('No se pudo leer el CV')
    expect(r.datosEnviados).toMatch(/sin CV legible/)
  })

  it('acota CV muy largos y lo agrega a las limitaciones', async () => {
    const { cliente } = clienteFalso({ stop_reason: 'end_turn', model: 'm', parsed_output: structuredClone(analisisValido) })
    const r = await analizarCandidato(entrada({ cvTexto: 'experiencia '.repeat(5000) }), { proveedor: 'anthropic', cliente })
    expect(r.analisis.limitaciones[0]).toMatch(/muy extenso/)
  })

  it.each([
    [{ stop_reason: 'refusal', parsed_output: null }, 422],
    [{ stop_reason: 'max_tokens', parsed_output: null }, 502],
    [{ stop_reason: 'end_turn', parsed_output: null }, 502],
  ])('convierte respuestas no utilizables en ErrorIA (%o → %i)', async (respuesta, status) => {
    const { cliente } = clienteFalso(respuesta)
    await expect(analizarCandidato(entrada(), { proveedor: 'anthropic', cliente })).rejects.toMatchObject({ status })
    await expect(analizarCandidato(entrada(), { proveedor: 'anthropic', cliente })).rejects.toBeInstanceOf(ErrorIA)
  })

  it('sin clave configurada responde 503 con instrucciones', async () => {
    const antes = { key: process.env.ANTHROPIC_API_KEY, token: process.env.ANTHROPIC_AUTH_TOKEN }
    delete process.env.ANTHROPIC_API_KEY
    delete process.env.ANTHROPIC_AUTH_TOKEN
    try {
      await expect(analizarCandidato(entrada())).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/ANTHROPIC_API_KEY/) })
    } finally {
      if (antes.key !== undefined) process.env.ANTHROPIC_API_KEY = antes.key
      if (antes.token !== undefined) process.env.ANTHROPIC_AUTH_TOKEN = antes.token
    }
  })
})

describe('EsquemaAnalisis', () => {
  it('acepta un análisis completo y rechaza niveles inventados', () => {
    expect(EsquemaAnalisis.parse(analisisValido)).toBeTruthy()
    expect(() => EsquemaAnalisis.parse({ ...analisisValido, adecuacion: { ...analisisValido.adecuacion, nivel: 'Excelente' } })).toThrow()
  })
})

describe('extraerTextoCv', () => {
  it('devuelve vacío para formatos que no se pueden leer (.doc antiguo)', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'cv-'))
    const ruta = join(dir, 'cv.doc')
    writeFileSync(ruta, 'binario')
    expect(await extraerTextoCv(ruta)).toBe('')
  })
})

describe('Gemini', () => {
  function geminiFalso(respuesta) {
    const create = vi.fn(async () => (typeof respuesta === 'function' ? respuesta() : respuesta))
    return { cliente: { interactions: { create } }, create }
  }
  const completada = (datos = analisisValido) => ({ status: 'completed', model: 'gemini-3.5-flash-lite', output_text: JSON.stringify(datos) })

  it('envía instrucciones, CV anonimizado y el esquema JSON, sin guardar la conversación', async () => {
    const { cliente, create } = geminiFalso(completada())
    const r = await analizarCandidato(entrada(), { proveedor: 'gemini', modelo: 'gemini-3.5-flash-lite', cliente })
    const params = create.mock.calls[0][0]
    expect(params.model).toBe('gemini-3.5-flash-lite')
    expect(params.system_instruction).toMatch(/no decides contratar ni descartar/)
    expect(params.input).not.toMatch(/Diego|correo-prueba|12\.345\.678|8765/)
    expect(params.store).toBe(false)
    expect(params.response_format).toMatchObject({ type: 'text', mime_type: 'application/json' })
    expect(params.response_format.schema.$schema).toBeUndefined()
    expect(params.generation_config).toEqual({ max_output_tokens: 16000, thinking_level: 'medium' })
    expect(r.proveedor).toBe('gemini')
    expect(r.analisis.adecuacion.puntaje).toBe(100)
    expect(r.datosEnviados).toMatch(/Google \(Gemini\)/)
  })

  it('rechaza JSON inválido o que no cumple el esquema', async () => {
    for (const salida of ['no es json', JSON.stringify({ resumen: 'solo esto' })]) {
      const { cliente } = geminiFalso({ status: 'completed', output_text: salida })
      await expect(analizarCandidato(entrada(), { proveedor: 'gemini', cliente })).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/formato inesperado/) })
    }
  })

  it('avisa si la respuesta quedó incompleta', async () => {
    const { cliente } = geminiFalso({ status: 'incomplete', output_text: '' })
    await expect(analizarCandidato(entrada(), { proveedor: 'gemini', cliente })).rejects.toMatchObject({ status: 502, message: expect.stringMatching(/incompleta/) })
  })

  it.each([
    [401, 503, /GEMINI_API_KEY/],
    [429, 429, /límite de uso/],
    [404, 502, /IA_MODELO/],
    [400, 502, /rechazó la petición/],
    [500, 502, /\(500\)/],
  ])('traduce el error HTTP %i de Gemini', async (http, status, mensaje) => {
    const { cliente } = geminiFalso(() => { throw Object.assign(new Error('falla'), { status: http }) })
    await expect(analizarCandidato(entrada(), { proveedor: 'gemini', cliente })).rejects.toMatchObject({ status, message: expect.stringMatching(mensaje) })
  })

  it('explica cuando el proyecto no tiene capa gratuita (403)', async () => {
    const { cliente } = geminiFalso(() => { throw Object.assign(new Error('403 The Gemini API free tier is not available for this project.'), { status: 403 }) })
    await expect(analizarCandidato(entrada(), { proveedor: 'gemini', cliente })).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/capa gratuita/) })
  })

  it('traduce la falta de conexión', async () => {
    const { cliente } = geminiFalso(() => { throw new TypeError('fetch failed') })
    await expect(analizarCandidato(entrada(), { proveedor: 'gemini', cliente })).rejects.toMatchObject({ status: 503 })
  })

  it('el esquema para Gemini conserva los campos requeridos', () => {
    const esquema = esquemaParaGemini()
    expect(esquema.required).toEqual(expect.arrayContaining(['resumen', 'preguntas', 'adecuacion', 'limitaciones']))
  })
})

describe('configuracionIA', () => {
  const claves = ['IA_PROVEEDOR', 'IA_MODELO', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN']
  function conEntorno(valores, fn) {
    const antes = Object.fromEntries(claves.map((k) => [k, process.env[k]]))
    for (const k of claves) delete process.env[k]
    Object.assign(process.env, valores)
    try { return fn() } finally {
      for (const k of claves) { if (antes[k] === undefined) delete process.env[k]; else process.env[k] = antes[k] }
    }
  }

  it('usa Gemini con su modelo por defecto si hay GEMINI_API_KEY', () => {
    expect(conEntorno({ GEMINI_API_KEY: 'x' }, configuracionIA)).toEqual({ proveedor: 'gemini', modelo: 'gemini-3.5-flash-lite', configurado: true })
  })

  it('respeta IA_PROVEEDOR e IA_MODELO, y marca no configurado sin clave', () => {
    expect(conEntorno({ IA_PROVEEDOR: 'anthropic', IA_MODELO: 'claude-sonnet-5-5' }, configuracionIA)).toEqual({ proveedor: 'anthropic', modelo: 'claude-sonnet-5-5', configurado: false })
    expect(conEntorno({ IA_PROVEEDOR: 'gemini', IA_MODELO: '' }, configuracionIA)).toEqual({ proveedor: 'gemini', modelo: 'gemini-3.5-flash-lite', configurado: false })
  })

  it('sin clave de Gemini, pide GEMINI_API_KEY', async () => {
    await conEntorno({ IA_PROVEEDOR: 'gemini' }, () => expect(analizarCandidato(entrada())).rejects.toMatchObject({ status: 503, message: expect.stringMatching(/GEMINI_API_KEY/) }))
  })
})
