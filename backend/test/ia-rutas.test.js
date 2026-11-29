import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest'
import { iniciar, tokenDe, como } from './helpers.js'

// Rutas del asistente de IA vía HTTP (JWT real). Solo se simula la llamada al modelo:
// las pruebas no usan ninguna clave ni envían datos a un proveedor.
const ia = vi.hoisted(() => ({ analizar: vi.fn() }))
vi.mock('../src/ia.js', async (original) => ({ ...(await original()), analizarCandidato: ia.analizar }))
const { ErrorIA } = await import('../src/ia.js')

const resultado = {
  resumen: 'Técnico con experiencia en terreno.',
  fortalezas_observadas: ['Registro de datos'],
  aspectos_a_indagar: ['Liderazgo'],
  preguntas: [{ competencia: 'Trabajo en equipo', pregunta: '¿Cómo…?', que_observar: 'Colaboración' }],
  adecuacion: { puntaje: 72, nivel: 'Alta', justificacion: 'Cumple', criterios: [{ criterio: 'Título', cumplimiento: 'Cumple', evidencia: 'Técnico' }] },
  limitaciones: [],
}

let app, db, analista, evaluador
beforeAll(async () => {
  ({ app, db } = iniciar())
  analista = como(app, await tokenDe(app, 'Analista'))
  evaluador = como(app, await tokenDe(app, 'Evaluador'))
})

const claves = ['IA_PROVEEDOR', 'GEMINI_API_KEY', 'ANTHROPIC_API_KEY', 'ANTHROPIC_AUTH_TOKEN', 'IA_MODELO']
let entornoPrevio
beforeEach(() => {
  entornoPrevio = Object.fromEntries(claves.map((k) => [k, process.env[k]]))
  for (const k of claves) delete process.env[k]
  ia.analizar.mockReset()
})
afterEach(() => {
  for (const k of claves) { if (entornoPrevio[k] === undefined) delete process.env[k]; else process.env[k] = entornoPrevio[k] }
})

// Solicitud del seed asignada a la evaluadora (id 3) y otra sin asignar.
const asignada = () => db.prepare('SELECT id FROM solicitudes WHERE responsable_id = 3 ORDER BY id').get().id
const ajena = () => db.prepare('SELECT id FROM solicitudes WHERE responsable_id IS NULL OR responsable_id <> 3 ORDER BY id').get().id

describe('GET /api/ia/estado', () => {
  it('exige sesión', async () => {
    const { default: request } = await import('supertest')
    expect((await request(app).get('/api/ia/estado')).status).toBe(401)
  })

  it('informa proveedor, modelo y si hay clave', async () => {
    expect((await analista.get('/api/ia/estado')).body).toEqual({ proveedor: 'anthropic', modelo: 'claude-opus-5-5', configurado: false })
    process.env.IA_PROVEEDOR = 'gemini'
    process.env.GEMINI_API_KEY = 'clave-falsa'
    expect((await analista.get('/api/ia/estado')).body).toEqual({ proveedor: 'gemini', modelo: 'gemini-3.5-flash-lite', configurado: true })
  })
})

describe('POST /api/ia/solicitudes/:id/analizar', () => {
  it('guarda el análisis como pendiente de revisión y lo devuelve', async () => {
    ia.analizar.mockResolvedValue({ analisis: structuredClone(resultado), modelo: 'gemini-3.5-flash-lite', proveedor: 'gemini', datosEnviados: 'A Google (Gemini): …' })
    const id = asignada()
    const r = await analista.post(`/api/ia/solicitudes/${id}/analizar`)
    expect(r.status).toBe(201)
    expect(r.body).toMatchObject({ solicitud_id: id, modelo: 'gemini-3.5-flash-lite', revisado_en: null, creado_por_nombre: 'Camila Muñoz' })
    expect(r.body.resultado.adecuacion.puntaje).toBe(72)

    // Al modelo se le pasan los datos del cargo y las competencias de la familia.
    const entrada = ia.analizar.mock.calls[0][0]
    expect(entrada).toMatchObject({ cargo: expect.any(String), familiaCargo: expect.any(String), candidato: { nombre: expect.any(String) } })
    expect(Array.isArray(entrada.competencias)).toBe(true)

    const ultimo = await analista.get(`/api/ia/solicitudes/${id}`)
    expect(ultimo.body.total).toBeGreaterThanOrEqual(1)
    expect(ultimo.body.analisis.id).toBe(r.body.id)
    expect(db.prepare("SELECT COUNT(*) AS n FROM auditoria WHERE accion = 'Análisis de IA generado'").get().n).toBeGreaterThanOrEqual(1)
  })

  it('devuelve el estado y el mensaje del error de IA', async () => {
    ia.analizar.mockImplementation(async () => { throw new ErrorIA('Se alcanzó el límite de uso de Gemini (por minuto o por día). Intenta más tarde.', 429) })
    const r = await analista.post(`/api/ia/solicitudes/${asignada()}/analizar`)
    expect(r.status).toBe(429)
    expect(r.body.error).toMatch(/límite de uso/)
  })

  it('el evaluador solo puede usarlo en sus solicitudes asignadas', async () => {
    ia.analizar.mockResolvedValue({ analisis: structuredClone(resultado), modelo: 'm', proveedor: 'gemini', datosEnviados: '…' })
    expect((await evaluador.post(`/api/ia/solicitudes/${ajena()}/analizar`)).status).toBe(403)
    expect((await evaluador.get(`/api/ia/solicitudes/${ajena()}`)).status).toBe(403)
    expect((await evaluador.post(`/api/ia/solicitudes/${asignada()}/analizar`)).status).toBe(201)
  })

  it('responde 404 si la solicitud no existe', async () => {
    expect((await analista.post('/api/ia/solicitudes/99999/analizar')).status).toBe(404)
    expect((await analista.get('/api/ia/solicitudes/99999')).status).toBe(404)
  })
})

describe('POST /api/ia/analisis/:id/revisar', () => {
  it('registra la revisión humana una sola vez, con nota e historial', async () => {
    ia.analizar.mockResolvedValue({ analisis: structuredClone(resultado), modelo: 'm', proveedor: 'gemini', datosEnviados: '…' })
    const id = asignada()
    const creado = (await analista.post(`/api/ia/solicitudes/${id}/analizar`)).body

    const r = await analista.post(`/api/ia/analisis/${creado.id}/revisar`).send({ nota: 'Coincide con el CV' })
    expect(r.status).toBe(200)
    expect(r.body).toMatchObject({ revisado_por_nombre: 'Camila Muñoz', nota_revision: 'Coincide con el CV' })
    expect(r.body.revisado_en).toBeTruthy()
    const historial = db.prepare("SELECT detalle FROM historial_solicitudes WHERE solicitud_id = ? AND accion = 'Análisis de IA revisado'").all(id)
    expect(historial.map((h) => h.detalle)).toContain('Coincide con el CV')

    expect((await analista.post(`/api/ia/analisis/${creado.id}/revisar`).send({})).status).toBe(409)
  })

  it('no deja revisar análisis de solicitudes ajenas ni inexistentes', async () => {
    ia.analizar.mockResolvedValue({ analisis: structuredClone(resultado), modelo: 'm', proveedor: 'gemini', datosEnviados: '…' })
    const creado = (await analista.post(`/api/ia/solicitudes/${ajena()}/analizar`)).body
    expect((await evaluador.post(`/api/ia/analisis/${creado.id}/revisar`).send({})).status).toBe(403)
    expect((await analista.post('/api/ia/analisis/99999/revisar').send({})).status).toBe(404)
  })
})
