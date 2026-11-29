import { describe, expect, test } from 'vitest'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  DATA_DIR, UPLOADS_TMP_DIR, borrarCarpeta, copiarATemporal, crearCarpetaPostulacion, crearCarpetaSolicitud,
  guardarArchivoEnCarpeta, normalizarNombre, rutaAbsoluta,
} from '../src/carpetas.js'
import { antecedentesSugeridos, competenciasDeFamilia, prellenarInformeSeguro, rutaPlantillaInforme } from '../src/informe.js'
import { borrarTemporales } from '../src/subidas.js'

const temporal = (nombre, contenido = '%PDF-1.4\n') => {
  const path = join(UPLOADS_TMP_DIR, `${Date.now()}-${Math.random().toString(36).slice(2)}-${nombre}`)
  writeFileSync(path, contenido)
  return { path, originalname: nombre }
}

describe('carpetas.js', () => {
  test('usa la carpeta de datos temporal de las pruebas', () => {
    expect(DATA_DIR).toBe(process.env.AQUA_DATA_DIR)
  })

  test('normaliza nombres de carpeta', () => {
    expect(normalizarNombre(' José Ñúñez  Peña ')).toBe('Jose_Nunez_Pena')
  })

  test('rutaAbsoluta impide salir de la carpeta de datos', () => {
    expect(rutaAbsoluta('solicitudes/0001_X/cv.pdf').startsWith(DATA_DIR)).toBe(true)
    expect(() => rutaAbsoluta('../../etc/passwd')).toThrow(/inválida/)
  })

  test('crea la carpeta de una solicitud con CV, descriptor, formulario y plantillas', () => {
    const r = crearCarpetaSolicitud({ solicitudId: 41, nombreCandidato: 'Paula Ficticia', familiaCargo: 'Jefatura', cv: temporal('cv.pdf'), descriptor: temporal('desc.docx'), formulario: { a: 1 } })
    expect(r.carpeta).toBe('solicitudes/0041_Paula_Ficticia')
    expect(r.documentos.map((d) => d.tipo).sort()).toEqual(['cv', 'descriptor', 'formulario', 'informe', 'pauta'])
    expect(JSON.parse(readFileSync(rutaAbsoluta(r.documentos.find((d) => d.tipo === 'formulario').ruta), 'utf8'))).toEqual({ a: 1 })
    expect(r.advertencias).toEqual([])
  })

  test('advierte si la familia no tiene plantillas', () => {
    const r = crearCarpetaSolicitud({ solicitudId: 42, nombreCandidato: 'Sin Plantilla', familiaCargo: 'Inventada', formulario: {} })
    expect(r.advertencias.join(' ')).toMatch(/plantillas/i)
  })

  test('guarda archivos en una carpeta existente y la borra sin salir de solicitudes/', () => {
    const r = crearCarpetaSolicitud({ solicitudId: 43, nombreCandidato: 'Para Borrar', familiaCargo: 'Técnico A', formulario: {} })
    const doc = guardarArchivoEnCarpeta({ carpeta: r.carpeta, nombreCandidato: 'Para Borrar', tipo: 'cv', file: temporal('cv.docx') })
    expect(existsSync(rutaAbsoluta(doc.ruta))).toBe(true)
    borrarCarpeta('postulaciones')
    expect(existsSync(join(DATA_DIR, 'postulaciones'))).toBe(true)
    borrarCarpeta(r.carpeta)
    expect(existsSync(r.carpetaAbs)).toBe(false)
    expect(() => borrarCarpeta(r.carpeta)).not.toThrow()
  })

  test('carpeta de postulación y copia a temporal', () => {
    const r = crearCarpetaPostulacion({ postulacionId: 9, nombre: 'Nico Ficticio', cv: temporal('cv.pdf', 'contenido') })
    expect(r.carpeta).toBe('postulaciones/0009_Nico_Ficticio')
    const copia = copiarATemporal(r.documento.ruta, 'cv.pdf')
    expect(readFileSync(copia.path, 'utf8')).toBe('contenido')
    borrarTemporales({ cv: [copia] })
    expect(existsSync(copia.path)).toBe(false)
    expect(() => borrarTemporales({ cv: [copia] })).not.toThrow()
  })
})

describe('informe.js', () => {
  test('antecedentes sugeridos a partir de la solicitud', () => {
    const texto = antecedentesSugeridos({ origen: 'Externo', ubicacion: 'Calbuco', unidad: 'Proceso', ceco: 'C1', fecha_solicitud: '2026-11-30', reclutador: 'Ana', es_referido: 'Sí', requiere_referencias: 'No', observaciones: 'Liderazgo' })
    expect(texto.split('\n')).toEqual([
      'Candidato/a externo, ubicación del cargo: Calbuco, unidad: Proceso, CECO: C1.',
      'Solicitud del 30-11-2026, realizada por Ana.',
      'Referido: Sí · Requiere referencias: No.',
      'Aspectos a indagar: Liderazgo',
    ])
    expect(antecedentesSugeridos({ reclutador: 'Ana' })).toBe('Solicitud realizada por Ana.')
    expect(antecedentesSugeridos({})).toBe('')
  })

  test('plantillas y competencias por familia (con caché)', async () => {
    expect(rutaPlantillaInforme('Inventada')).toBeNull()
    expect(await competenciasDeFamilia('Inventada')).toEqual([])
    const primera = await competenciasDeFamilia('Técnico A')
    expect(primera.length).toBeGreaterThan(0)
    expect(primera[0]).toHaveProperty('nombre')
    expect(await competenciasDeFamilia('Técnico A')).toBe(primera)
  })

  test('prellenarInformeSeguro nunca lanza', async () => {
    expect(await prellenarInformeSeguro([{ tipo: 'cv', ruta: 'x' }], {})).toBeNull()
    expect(await prellenarInformeSeguro([{ tipo: 'informe', ruta: 'no/existe.xlsx' }], { candidato: 'X' })).toMatch(/No se pudo prellenar/)
  })
})
