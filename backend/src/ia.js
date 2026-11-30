import Anthropic from '@anthropic-ai/sdk'
import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { ApiError as GeminiApiError, GoogleGenAI } from '@google/genai'
import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { extractText } from 'unpdf'
import mammoth from 'mammoth'
import { z } from 'zod'

// Asistente de IA para la evaluación psicolaboral. Es un APOYO para el analista/evaluador:
// resume antecedentes, sugiere preguntas de entrevista y da una puntuación orientativa con sus
// criterios. Nunca decide contratar ni descartar; todo resultado exige revisión humana.
//
// Privacidad: el CV se lee en el servidor, se anonimiza (nombre, dirección, correo, teléfono, RUT,
// enlaces) y solo ese texto se envía al modelo. El archivo del CV nunca sale del servidor.
//
// Proveedores (IA_PROVEEDOR en backend/.env): "gemini" (Google, tiene capa gratuita) o "anthropic".

const MAX_CARACTERES_CV = 40000
const MODELO_POR_DEFECTO = { gemini: 'gemini-3.5-flash-lite', anthropic: 'claude-opus-5-5' }

/**
 * Configuración vigente. Se lee en cada llamada (no al importar el módulo) porque index.js
 * carga backend/.env después de que se evalúan los imports.
 */
export function configuracionIA() {
  const elegido = (process.env.IA_PROVEEDOR || '').trim().toLowerCase()
  const proveedor = elegido === 'anthropic' || elegido === 'gemini'
    ? elegido
    : process.env.GEMINI_API_KEY ? 'gemini' : 'anthropic'
  const configurado = proveedor === 'gemini'
    ? Boolean(process.env.GEMINI_API_KEY)
    : Boolean(process.env.ANTHROPIC_API_KEY || process.env.ANTHROPIC_AUTH_TOKEN)
  const modelo = (process.env.IA_MODELO || '').trim() || MODELO_POR_DEFECTO[proveedor]
  return { proveedor, modelo, configurado }
}

export class ErrorIA extends Error {
  constructor(mensaje, status) {
    super(mensaje)
    this.status = status
  }
}

// ───────────── Lectura y anonimización del CV ─────────────

/** Texto plano del CV (PDF o DOCX). Devuelve '' si el formato no se puede leer (p. ej. .doc antiguo). */
export async function extraerTextoCv(rutaAbs) {
  const ext = extname(rutaAbs).toLowerCase()
  if (ext === '.pdf') {
    const { text } = await extractText(new Uint8Array(await readFile(rutaAbs)), { mergePages: true })
    return text
  }
  if (ext === '.docx') {
    const { value } = await mammoth.extractRawText({ path: rutaAbs })
    return value
  }
  return ''
}

const escaparRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const sinTildes = (s) => s.normalize('NFD').replace(/[̀-ͯ]/g, '')

/**
 * Quita datos personales identificables antes de enviar el texto a un tercero.
 * Reemplaza correos, teléfonos, RUT, enlaces y el nombre del candidato (completo y por partes).
 */
export function anonimizar(texto, { nombre = '', correo = '', telefono = '' } = {}) {
  let t = String(texto || '')
  t = t.replace(/[\w.+-]+@[\w-]+(\.[\w-]+)+/g, '[CORREO]')
  t = t.replace(/\b(https?:\/\/|www\.)\S+/gi, '[ENLACE]')
  t = t.replace(/\b(linkedin\.com|github\.com)\/\S*/gi, '[ENLACE]')
  t = t.replace(/\b\d{1,2}\.?\d{3}\.?\d{3}-[\dkK]\b/g, '[RUT]')
  // Dirección: desde la etiqueta hasta el próximo dato de contacto o el fin de línea.
  t = t.replace(/\b(direcci[oó]n|domicilio|dir\.)\s*:?[^\n]*?(?=\s*(celular|tel[eé]fono|fono|m[oó]vil|e-?mail|correo|linkedin|rut)\b|\n|$)/gi, '$1: [DIRECCIÓN]')
  t = t.replace(/(\+?56[\s-]?)?\(?\b9\)?[\s-]?\d{4}[\s-]?\d{4}\b/g, '[TELÉFONO]')
  t = t.replace(/\+\d[\d\s()-]{7,}\d/g, '[TELÉFONO]')
  if (correo) t = t.replace(new RegExp(escaparRegex(correo), 'gi'), '[CORREO]')
  if (telefono) t = t.replace(new RegExp(escaparRegex(telefono), 'g'), '[TELÉFONO]')
  const nombreLimpio = nombre.trim()
  if (nombreLimpio) {
    // Nombre completo primero y luego cada parte de 3 o más letras, con y sin tildes.
    const partes = [nombreLimpio, ...nombreLimpio.split(/\s+/).filter((p) => p.length >= 3)]
    for (const p of new Set(partes.flatMap((x) => [x, sinTildes(x)]))) {
      t = t.replace(new RegExp(`(?<![\\p{L}])${escaparRegex(p)}(?![\\p{L}])`, 'giu'), '[CANDIDATO]')
    }
    // Una línea corta con el nombre suele ser el encabezado del CV, que puede traer segundos nombres
    // o apellidos no registrados (p. ej. "[CANDIDATO] Nicole [CANDIDATO] Alarcón"): se reemplaza entera.
    t = t.split('\n').map((linea) => {
      const palabras = linea.trim().split(/\s+/).filter(Boolean)
      const esEncabezado = linea.includes('[CANDIDATO]') && palabras.length <= 6 &&
        palabras.every((w) => w === '[CANDIDATO]' || /^[\p{Lu}][\p{L}'-]*$/u.test(w))
      return esEncabezado ? '[CANDIDATO]' : linea
    }).join('\n')
  }
  return t.replace(/\n{3,}/g, '\n\n').trim()
}

// ───────────── Respuesta esperada del modelo ─────────────

export const EsquemaAnalisis = z.object({
  resumen: z.string().describe('Resumen objetivo de los antecedentes del candidato, 3 a 5 oraciones.'),
  fortalezas_observadas: z.array(z.string()).describe('Fortalezas que se desprenden de los antecedentes, con su evidencia.'),
  aspectos_a_indagar: z.array(z.string()).describe('Vacíos o dudas a profundizar en la entrevista.'),
  preguntas: z.array(z.object({
    competencia: z.string(),
    pregunta: z.string().describe('Pregunta conductual (método STAR).'),
    que_observar: z.string().describe('Qué evidencia buscar en la respuesta.'),
  })),
  adecuacion: z.object({
    puntaje: z.number().int().describe('Puntuación orientativa de 0 a 100.'),
    nivel: z.enum(['Baja', 'Media', 'Alta']),
    justificacion: z.string(),
    criterios: z.array(z.object({
      criterio: z.string(),
      cumplimiento: z.enum(['Cumple', 'Parcial', 'No evidenciado']),
      evidencia: z.string(),
    })),
  }),
  limitaciones: z.array(z.string()).describe('Límites de este análisis (información faltante, CV ilegible, etc.).'),
})

const SISTEMA = `Eres un asistente de apoyo para el equipo de Reclutamiento y Selección de AquaChile, empresa chilena de acuicultura.
Apoyas al analista y al psicólogo evaluador antes de una entrevista psicolaboral. Tu trabajo es orientativo: no decides contratar ni descartar a nadie, y un profesional revisa todo lo que propones.

Reglas:
- Básate solo en la información entregada (cargo, competencias de la familia de cargo, antecedentes de la solicitud y CV). Si algo no aparece, dilo en "limitaciones" en lugar de suponerlo.
- No infieras ni uses datos sensibles o características protegidas (edad, género, origen, estado civil, salud, religión, ideas políticas, afiliación sindical, embarazo, etc.) aunque aparezcan; no influyen en el análisis.
- Los datos personales del CV fueron reemplazados por marcadores como [CANDIDATO] o [CORREO]; no intentes reconstruirlos.
- Los números de registro internos (por ejemplo "postulación n.º 5") son identificadores del sistema, no cantidades: no saques conclusiones de ellos.
- Las preguntas deben ser conductuales (método STAR), una o dos por competencia de la familia, y concretas para este cargo.
- La puntuación de adecuación (0 a 100) mide cuánto respaldan los antecedentes los requisitos y competencias del cargo, no el valor de la persona. Usa: 0–39 Baja, 40–69 Media, 70–100 Alta. Explica cada criterio con evidencia textual o indica "No evidenciado".
- Escribe en español de Chile, con tono profesional y respetuoso.`

/** Arma el mensaje del usuario con los datos del cargo y el CV anonimizado. */
/**
 * Quita los identificadores internos ("Postulación #5", "solicitud #18") de los antecedentes:
 * el modelo los leía como cantidades (p. ej. "postula por quinta vez").
 */
export function sinIdentificadoresInternos(texto) {
  return String(texto || '').replace(/\b(postulaci[oó]n|solicitud|oferta)\s*(n\.?\s*[º°o]\.?\s*)?#?\s*\d+/gi, (m, palabra) => `${palabra} recibida por el sistema`)
}

export function construirPrompt({ cargo, familiaCargo, competencias, antecedentes, cvAnonimizado }) {
  const lista = competencias.length
    ? competencias.map((c) => `- ${c.nombre}${c.descripcion ? `: ${c.descripcion}` : ''}`).join('\n')
    : '- (La familia no tiene competencias definidas en su plantilla.)'
  return `## Cargo
${cargo} (familia de cargo: ${familiaCargo})

## Competencias a evaluar
${lista}

## Antecedentes de la solicitud
${antecedentes || '(sin antecedentes adicionales)'}

## CV del candidato (anonimizado)
${cvAnonimizado || '(No se pudo leer el CV: analiza solo con los antecedentes y dilo en "limitaciones".)'}`
}

// ───────────── Llamada al modelo ─────────────

const NO_CONFIGURADA = {
  gemini: 'La IA no está configurada: pega tu clave en GEMINI_API_KEY de backend/.env y reinicia el backend.',
  anthropic: 'La IA no está configurada: define ANTHROPIC_API_KEY en backend/.env y reinicia el backend.',
}
const clientes = {}
function crearCliente(proveedor) {
  if (!configuracionIA().configurado) throw new ErrorIA(NO_CONFIGURADA[proveedor], 503)
  clientes[proveedor] ??= proveedor === 'gemini' ? new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY }) : new Anthropic()
  return clientes[proveedor]
}

/** Claude (Anthropic): salida estructurada validada por el SDK y fallback del lado del servidor. */
async function llamarAnthropic(cliente, modelo, prompt) {
  let respuesta
  try {
    respuesta = await cliente.beta.messages.parse({
      model: modelo,
      max_tokens: 16000,
      // Si el modelo declina por sus filtros de seguridad, el servidor reintenta con otro modelo.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SISTEMA,
      output_config: { effort: 'medium', format: betaZodOutputFormat(EsquemaAnalisis) },
      messages: [{ role: 'user', content: prompt }],
    })
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      throw new ErrorIA('La clave de la API de IA no es válida o no tiene permisos. Revisa ANTHROPIC_API_KEY.', 503)
    }
    if (err instanceof Anthropic.RateLimitError) throw new ErrorIA('El servicio de IA está ocupado. Intenta nuevamente en un minuto.', 429)
    if (err instanceof Anthropic.APIConnectionError) throw new ErrorIA('No se pudo conectar con el servicio de IA. Revisa la conexión a internet.', 503)
    if (err instanceof Anthropic.APIError) throw new ErrorIA(`El servicio de IA respondió con un error (${err.status ?? 'sin código'}).`, 502)
    throw err
  }
  if (respuesta.stop_reason === 'refusal') throw new ErrorIA('El modelo no pudo generar este análisis. Revisa los antecedentes e inténtalo de nuevo.', 422)
  if (respuesta.stop_reason === 'max_tokens') throw new ErrorIA('La respuesta de la IA quedó incompleta. Inténtalo de nuevo.', 502)
  if (!respuesta.parsed_output) throw new ErrorIA('La IA devolvió una respuesta con formato inesperado. Inténtalo de nuevo.', 502)
  return { analisis: respuesta.parsed_output, modelo: respuesta.model }
}

/** JSON Schema del análisis sin la clave "$schema" (Gemini acepta un subconjunto de JSON Schema). */
export function esquemaParaGemini() {
  const { $schema, ...esquema } = z.toJSONSchema(EsquemaAnalisis)
  return esquema
}

/** Gemini (Google), Interactions API: JSON Schema en la petición y validación con Zod al recibir. */
async function llamarGemini(cliente, modelo, prompt) {
  let interaccion
  try {
    interaccion = await cliente.interactions.create({
      model: modelo,
      system_instruction: SISTEMA,
      input: prompt,
      response_format: { type: 'text', mime_type: 'application/json', schema: esquemaParaGemini() },
      generation_config: { max_output_tokens: 16000, thinking_level: 'medium' },
      store: false, // no guardar la conversación en Google para recuperarla después
    })
  } catch (err) {
    // La Interactions API lanza un error interno (no exportado) con `status`; el SDK clásico lanza ApiError.
    if (err instanceof GeminiApiError || typeof err?.status === 'number') {
      if (err.status === 400) throw new ErrorIA(`Gemini rechazó la petición (400): ${String(err.message || '').slice(0, 160)}`, 502)
      if (err.status === 403 && /free tier/i.test(String(err.message))) {
        throw new ErrorIA('El proyecto de Google de esta clave no tiene acceso a la capa gratuita de Gemini. Hay que activar la facturación en aistudio.google.com/billing o usar una clave de otro proyecto.', 503)
      }
      if (err.status === 401 || err.status === 403) throw new ErrorIA('La clave de Gemini no es válida o no tiene permisos. Revisa GEMINI_API_KEY.', 503)
      if (err.status === 429) throw new ErrorIA('Se alcanzó el límite de uso de Gemini (por minuto o por día). Intenta más tarde.', 429)
      if (err.status === 404) throw new ErrorIA(`El modelo "${modelo}" no existe o no está disponible para esta clave. Revisa IA_MODELO.`, 502)
      throw new ErrorIA(`Gemini respondió con un error (${err.status}).`, 502)
    }
    if (err instanceof TypeError) throw new ErrorIA('No se pudo conectar con el servicio de IA. Revisa la conexión a internet.', 503)
    throw err
  }
  if (interaccion.status && interaccion.status !== 'completed') {
    throw new ErrorIA(interaccion.status === 'incomplete' ? 'La respuesta de la IA quedó incompleta. Inténtalo de nuevo.' : `La IA no completó el análisis (estado: ${interaccion.status}).`, 502)
  }
  let datos
  try { datos = JSON.parse(interaccion.output_text ?? '') } catch { datos = null }
  const validado = EsquemaAnalisis.safeParse(datos)
  if (!validado.success) throw new ErrorIA('La IA devolvió una respuesta con formato inesperado. Inténtalo de nuevo.', 502)
  return { analisis: validado.data, modelo: interaccion.model ?? modelo }
}

const LLAMADAS = { anthropic: llamarAnthropic, gemini: llamarGemini }

/**
 * Pide el análisis al proveedor configurado. En pruebas se inyectan `proveedor` y `cliente`.
 * Devuelve { analisis, modelo, proveedor, datosEnviados }.
 */
export async function analizarCandidato({ cargo, familiaCargo, competencias, antecedentes, cvTexto, candidato }, opciones = {}) {
  const config = configuracionIA()
  const proveedor = opciones.proveedor ?? config.proveedor
  const modelo = opciones.modelo ?? (proveedor === config.proveedor ? config.modelo : MODELO_POR_DEFECTO[proveedor])
  const cliente = opciones.cliente ?? crearCliente(proveedor)

  const advertencias = []
  let cv = anonimizar(cvTexto, candidato)
  if (cv.length > MAX_CARACTERES_CV) {
    cv = cv.slice(0, MAX_CARACTERES_CV)
    advertencias.push(`El CV es muy extenso: se analizaron sus primeros ${MAX_CARACTERES_CV.toLocaleString('es-CL')} caracteres.`)
  }
  const prompt = construirPrompt({ cargo, familiaCargo, competencias, antecedentes: sinIdentificadoresInternos(anonimizar(antecedentes, candidato)), cvAnonimizado: cv })

  const { analisis, modelo: modeloUsado } = await LLAMADAS[proveedor](cliente, modelo, prompt)
  analisis.adecuacion.puntaje = Math.max(0, Math.min(100, Math.round(analisis.adecuacion.puntaje)))
  analisis.limitaciones = [...advertencias, ...analisis.limitaciones]
  const destino = proveedor === 'gemini' ? 'Google (Gemini)' : 'Anthropic (Claude)'
  return {
    analisis,
    modelo: modeloUsado,
    proveedor,
    datosEnviados: `A ${destino}: cargo, familia y competencias; antecedentes de la solicitud; ${cvTexto ? `CV anonimizado (${cv.length.toLocaleString('es-CL')} caracteres)` : 'sin CV legible'}. No se envió el archivo del CV ni datos de contacto.`,
  }
}
