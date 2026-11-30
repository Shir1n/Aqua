// AQUA_CARPETAS_DIR: las carpetas de solicitudes y postulaciones van a otra ubicación (p. ej. Google Drive),
// mientras la base SQLite y los temporales siguen en la carpeta de datos.
import { afterAll, describe, expect, test, vi } from 'vitest'
import { existsSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, sep } from 'node:path'

// renameSync falla con EXDEV cuando el origen se llama "otra-unidad", como al mover entre C: y G:.
vi.mock('node:fs', async (original) => {
  const fs = await original()
  const renameSync = (origen, destino) => {
    if (String(origen).includes('otra-unidad')) throw Object.assign(new Error('cross-device link'), { code: 'EXDEV' })
    return fs.renameSync(origen, destino)
  }
  return { ...fs, renameSync, default: { ...fs, renameSync } }
})

const externa = mkdtempSync(join(tmpdir(), 'sigma-aqua-drive-'))
process.env.AQUA_CARPETAS_DIR = `  ${externa}  `
const carpetas = await import('../src/carpetas.js')
afterAll(() => rmSync(externa, { recursive: true, force: true }))

const temporal = (nombre) => {
  const path = join(carpetas.UPLOADS_TMP_DIR, `${Date.now()}-${nombre}`)
  writeFileSync(path, '%PDF-1.4\n')
  return { path, originalname: nombre }
}

describe('AQUA_CARPETAS_DIR', () => {
  test('solo las carpetas de candidatos cambian de ubicación', () => {
    expect(carpetas.ARCHIVOS_DIR).toBe(externa)
    expect(carpetas.SOLICITUDES_DIR).toBe(join(externa, 'solicitudes'))
    expect(carpetas.POSTULACIONES_DIR).toBe(join(externa, 'postulaciones'))
    expect(carpetas.DATA_DIR).toBe(process.env.AQUA_DATA_DIR)
    expect(carpetas.UPLOADS_TMP_DIR.startsWith(carpetas.DATA_DIR + sep)).toBe(true)
  })

  test('la carpeta de la solicitud se crea en la ubicación externa con rutas relativas a ella', () => {
    const r = carpetas.crearCarpetaSolicitud({
      solicitudId: 7, nombreCandidato: 'Ana Pérez', familiaCargo: 'Técnico A', cv: temporal('cv.pdf'), formulario: { a: 1 },
    })
    expect(r.carpeta).toBe('solicitudes/0007_Ana_Perez')
    expect(r.carpetaAbs.startsWith(externa + sep)).toBe(true)
    for (const doc of r.documentos) expect(existsSync(carpetas.rutaAbsoluta(doc.ruta))).toBe(true)
    expect(() => carpetas.rutaAbsoluta('../fuera.pdf')).toThrow(/inválida/)
  })

  test('la postulación del portal también se guarda en la ubicación externa', () => {
    const r = carpetas.crearCarpetaPostulacion({ postulacionId: 3, nombre: 'Luis Soto', cv: temporal('cv.pdf') })
    expect(r.documento.ruta).toBe('postulaciones/0003_Luis_Soto/CV_Luis_Soto.pdf')
    expect(existsSync(join(externa, 'postulaciones', '0003_Luis_Soto', 'CV_Luis_Soto.pdf'))).toBe(true)
  })

  test('mover a otra unidad copia el archivo y borra el original', () => {
    const origen = temporal('otra-unidad.pdf').path
    const destino = join(externa, 'movido.pdf')
    carpetas.moverArchivo(origen, destino)
    expect(existsSync(destino)).toBe(true)
    expect(existsSync(origen)).toBe(false)
  })

  test('otros errores al mover se informan', () => {
    expect(() => carpetas.moverArchivo(join(externa, 'no-existe.pdf'), join(externa, 'x.pdf'))).toThrow()
  })
})
