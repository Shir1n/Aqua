import { copyFileSync, existsSync, mkdirSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, extname, join, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// Misma carpeta de datos que db.js (AQUA_DATA_DIR la reemplaza, p. ej. en las pruebas).
export const DATA_DIR = process.env.AQUA_DATA_DIR ? resolve(process.env.AQUA_DATA_DIR) : resolve(__dirname, '..', 'data')
// Carpetas de solicitudes y postulaciones (CV, informes, pautas). AQUA_CARPETAS_DIR las lleva a otra
// ubicación, p. ej. una carpeta sincronizada con Google Drive. La base SQLite y los temporales siguen
// en DATA_DIR: una base dentro de una carpeta sincronizada se puede corromper.
export const ARCHIVOS_DIR = process.env.AQUA_CARPETAS_DIR?.trim() ? resolve(process.env.AQUA_CARPETAS_DIR.trim()) : DATA_DIR
export const SOLICITUDES_DIR = join(ARCHIVOS_DIR, 'solicitudes')
export const UPLOADS_TMP_DIR = join(DATA_DIR, 'uploads', 'tmp')
export const PLANTILLAS_DIR = resolve(__dirname, '..', '..', 'plantillas')
export const POSTULACIONES_DIR = join(ARCHIVOS_DIR, 'postulaciones')

mkdirSync(SOLICITUDES_DIR, { recursive: true })
mkdirSync(UPLOADS_TMP_DIR, { recursive: true })
mkdirSync(POSTULACIONES_DIR, { recursive: true })

// Familia visible → código usado para resolver plantillas (<COD>-informe.xlsx / <COD>-pauta.docx).
export const CODIGOS_FAMILIA = {
  'Profesional A': 'PRA',
  'Profesional B C': 'PBC',
  'Técnico A': 'TEA',
  'Técnico B C': 'TBC',
  'Operario Calificado': 'OPC',
  'Supervisor B': 'SUP',
  Jefatura: 'JEF',
}

/** "Juan Pérez " → "Juan_Perez" (sin tildes ni caracteres inválidos para SharePoint). */
export function normalizarNombre(nombre) {
  return (
    nombre
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/[^A-Za-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Candidato'
  )
}

/** Ruta absoluta de un documento guardado, validando que no salga de ARCHIVOS_DIR. */
export function rutaAbsoluta(rutaRelativa) {
  const abs = resolve(ARCHIVOS_DIR, rutaRelativa)
  if (abs !== ARCHIVOS_DIR && !abs.startsWith(ARCHIVOS_DIR + sep)) {
    throw Object.assign(new Error('Ruta de documento inválida'), { status: 400 })
  }
  return abs
}

/** Mueve un archivo; si el destino está en otra unidad (p. ej. G: de Google Drive), lo copia y borra el original. */
export function moverArchivo(origen, destino) {
  try {
    renameSync(origen, destino)
  } catch (err) {
    if (err.code !== 'EXDEV') throw err
    copyFileSync(origen, destino)
    rmSync(origen, { force: true })
  }
}

/**
 * Crea la carpeta de la solicitud con CV, descriptor, formulario y plantillas.
 * Devuelve la carpeta (relativa a ARCHIVOS_DIR), los documentos creados y advertencias.
 * Si algo falla, borra la carpeta y relanza el error.
 */
export function crearCarpetaSolicitud({ solicitudId, nombreCandidato, familiaCargo, cv, descriptor, formulario }) {
  const nombre = normalizarNombre(nombreCandidato)
  const carpetaAbs = join(SOLICITUDES_DIR, `${String(solicitudId).padStart(4, '0')}_${nombre}`)
  const documentos = []
  const advertencias = []

  const registrar = (tipo, archivoAbs) => {
    documentos.push({
      tipo,
      nombre: archivoAbs.slice(carpetaAbs.length + 1),
      ruta: relative(ARCHIVOS_DIR, archivoAbs).split(sep).join('/'),
    })
  }

  mkdirSync(carpetaAbs, { recursive: false })
  try {
    if (cv) {
      const destino = join(carpetaAbs, `CV_${nombre}${extname(cv.originalname).toLowerCase()}`)
      moverArchivo(cv.path, destino)
      registrar('cv', destino)
    }
    if (descriptor) {
      const destino = join(carpetaAbs, `Descriptor_${nombre}${extname(descriptor.originalname).toLowerCase()}`)
      moverArchivo(descriptor.path, destino)
      registrar('descriptor', destino)
    }

    const formularioAbs = join(carpetaAbs, `Formulario_${nombre}.json`)
    writeFileSync(formularioAbs, JSON.stringify(formulario, null, 2), 'utf8')
    registrar('formulario', formularioAbs)

    const codigo = CODIGOS_FAMILIA[familiaCargo]
    if (!codigo) {
      advertencias.push(`Familia de cargo sin código de plantillas: ${familiaCargo}`)
    } else {
      const plantillas = [
        ['informe', join(PLANTILLAS_DIR, 'Informes', `${codigo}-informe.xlsx`), `Informe_${nombre}.xlsx`],
        ['pauta', join(PLANTILLAS_DIR, 'Pautas', `${codigo}-pauta.docx`), `PautaEntrevista_${nombre}.docx`],
      ]
      for (const [tipo, origen, destinoNombre] of plantillas) {
        if (!existsSync(origen)) {
          advertencias.push(`No existe la plantilla ${relative(PLANTILLAS_DIR, origen).split(sep).join('/')}`)
          continue
        }
        const destino = join(carpetaAbs, destinoNombre)
        copyFileSync(origen, destino)
        registrar(tipo, destino)
      }
    }
  } catch (err) {
    rmSync(carpetaAbs, { recursive: true, force: true })
    throw err
  }

  return {
    carpeta: relative(ARCHIVOS_DIR, carpetaAbs).split(sep).join('/'),
    carpetaAbs,
    documentos,
    advertencias,
  }
}

const PREFIJO_ARCHIVO = { cv: 'CV', descriptor: 'Descriptor' }

/**
 * Mueve un archivo subido (CV o descriptor) a una carpeta de solicitud que ya existe.
 * Devuelve el documento a registrar. Si ya había uno del mismo tipo con el mismo nombre,
 * se sobrescribe; el llamador borra el registro y el archivo anteriores.
 */
export function guardarArchivoEnCarpeta({ carpeta, nombreCandidato, tipo, file }) {
  const carpetaAbs = rutaAbsoluta(carpeta)
  if (!existsSync(carpetaAbs)) mkdirSync(carpetaAbs, { recursive: true })
  const nombre = `${PREFIJO_ARCHIVO[tipo]}_${normalizarNombre(nombreCandidato)}${extname(file.originalname).toLowerCase()}`
  const destino = join(carpetaAbs, nombre)
  moverArchivo(file.path, destino)
  return { tipo, nombre, ruta: relative(ARCHIVOS_DIR, destino).split(sep).join('/') }
}

/** Borra la carpeta de una solicitud (ruta relativa a ARCHIVOS_DIR). No falla si no existe. */
export function borrarCarpeta(carpeta) {
  if (!carpeta) return
  const abs = rutaAbsoluta(carpeta)
  if (!abs.startsWith(SOLICITUDES_DIR + sep)) return
  rmSync(abs, { recursive: true, force: true })
}

/**
 * Carpeta privada de una postulación del portal: data/postulaciones/<id>_<Nombre>/CV_<Nombre>.<ext>.
 * Mueve el CV subido (archivo temporal de multer) y devuelve la carpeta y el documento a registrar.
 */
export function crearCarpetaPostulacion({ postulacionId, nombre, cv }) {
  const normalizado = normalizarNombre(nombre)
  const carpetaAbs = join(POSTULACIONES_DIR, `${String(postulacionId).padStart(4, '0')}_${normalizado}`)
  mkdirSync(carpetaAbs, { recursive: false })
  try {
    const destino = join(carpetaAbs, `CV_${normalizado}${extname(cv.originalname).toLowerCase()}`)
    moverArchivo(cv.path, destino)
    return {
      carpeta: relative(ARCHIVOS_DIR, carpetaAbs).split(sep).join('/'),
      carpetaAbs,
      documento: { tipo: 'cv', nombre: destino.slice(carpetaAbs.length + 1), ruta: relative(ARCHIVOS_DIR, destino).split(sep).join('/') },
    }
  } catch (err) {
    rmSync(carpetaAbs, { recursive: true, force: true })
    throw err
  }
}

/** Copia un archivo guardado (ruta relativa a ARCHIVOS_DIR) a un temporal, con la forma de un archivo de multer. */
export function copiarATemporal(ruta, nombreOriginal) {
  const origen = rutaAbsoluta(ruta)
  const destino = join(UPLOADS_TMP_DIR, `copia-${Date.now()}-${Math.random().toString(36).slice(2)}${extname(nombreOriginal).toLowerCase()}`)
  copyFileSync(origen, destino)
  return { path: destino, originalname: nombreOriginal }
}
