import { afterEach, describe, expect, test, vi } from 'vitest'
import { abrirInformeSolicitud, generarInformeSolicitud } from './informeSolicitud'
import type { Candidato, Solicitud, Usuario } from '../types'

const solicitud = {
  id: 12, candidato_id: 1, candidato_nombre: 'Juan <b>Pérez</b>', cargo: 'Operador', familia_cargo: 'Operario Calificado',
  fecha_solicitud: '2026-11-30', estado: 'Finalizada', responsable_id: 3, responsable_nombre: 'María Victoria', observaciones: '',
  evaluacion: { fecha_evaluacion: '2026-12-02', resultado: 'Recomendable', estado: 'Finalizada', borrador: 0, competencias: '{"Liderazgo":4}', motivacion: 'Crecer', recomendaciones: 'Ninguna' },
} as unknown as Solicitud
const candidato = { id: 1, nombre: 'Juan Pérez', correo: 'juan@ejemplo.cl', telefono: '+56 9', cargo: 'Operador', familia_cargo: 'Operario Calificado' } as Candidato
const usuario = { id: 1, nombre: 'Ana', correo: 'ana@aqua.test', rol: 'Analista' } as Usuario

afterEach(() => vi.restoreAllMocks())

describe('informe de solicitud imprimible', () => {
  test('incluye folio, estado, evaluación, competencias y datos de emisión', () => {
    const html = generarInformeSolicitud(solicitud, candidato, usuario)
    expect(html).toContain('#12')
    expect(html).toContain('class="estado finalizada"')
    expect(html).toContain('Recomendable')
    expect(html).toContain('Liderazgo')
    expect(html).toContain('juan@ejemplo.cl')
    expect(html).toContain('Ana')
    expect(html).toContain('Sin observaciones registradas')
    expect(html).not.toContain('BORRADOR:')
  })

  test('escapa el HTML de los datos y marca los borradores', () => {
    const borrador = { ...solicitud, estado: 'En proceso', evaluacion: { ...solicitud.evaluacion, borrador: 1, competencias: 'no-json' } } as unknown as Solicitud
    const html = generarInformeSolicitud(borrador, null, null)
    expect(html).toContain('Juan &lt;b&gt;Pérez&lt;/b&gt;')
    expect(html).not.toContain('<b>Pérez</b>')
    expect(html).toContain('BORRADOR:')
    expect(html).toContain('class="estado proceso"')
    expect(html).toContain('No disponible')
  })

  test('sin evaluación muestra pendientes', () => {
    const html = generarInformeSolicitud({ ...solicitud, estado: 'Pendiente', evaluacion: null, fecha_solicitud: 'fecha-rara' } as unknown as Solicitud, candidato, usuario)
    expect(html).toContain('Sin evaluación registrada')
    expect(html).toContain('class="estado pendiente"')
    expect(html).toContain('fecha-rara')
  })

  test('abre el informe en una ventana nueva; avisa si el navegador la bloquea', () => {
    const doc = { open: vi.fn(), write: vi.fn(), close: vi.fn() }
    vi.spyOn(window, 'open').mockReturnValueOnce({ document: doc } as unknown as Window).mockReturnValueOnce(null)
    expect(abrirInformeSolicitud(solicitud, candidato, usuario)).toBe(true)
    expect(doc.write).toHaveBeenCalledWith(expect.stringContaining('Informe de evaluación psicolaboral'))
    expect(abrirInformeSolicitud(solicitud, candidato, usuario)).toBe(false)
  })
})
