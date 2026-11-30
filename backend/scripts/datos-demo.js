// Deja la base lista para una DEMOSTRACIÓN con datos 100 % ficticios.
//
//   npm run demo -- --confirmar        (desde backend/, con el backend DETENIDO)
//
// - No borra nada: mueve la carpeta de datos actual a backend/data-respaldo-<fecha>/ (ignorada por git).
// - Crea una base nueva y la llena usando los flujos reales de la API (portal, derivación, evaluación,
//   agenda), así se generan carpetas, CV, informes Excel, historial y notificaciones como en el uso real.
// - No envía correos (desactiva SMTP) ni llama a la IA (sin costo). El análisis de IA se muestra en vivo.
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseEnv } from 'node:util'
import { generarCvPdf } from './cv-ficticio.js'

export const CLAVE_DEMO = 'Demo-AquaChile-2026'
const CUENTAS = {
  admin: 'admin@aqua.test',
  analista: 'camila@aqua.test',
  evaluadora: 'maria.victoria@aqua.test',
  jefatura: 'jefatura@aqua.test',
}

const raiz = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const carpetaDatos = process.env.AQUA_DATA_DIR ? resolve(process.env.AQUA_DATA_DIR) : join(raiz, 'data')

// ───────────── Preparación ─────────────
if (!process.argv.includes('--confirmar')) {
  console.log(`Este script reemplaza los datos locales por datos de demostración ficticios.
Los datos actuales NO se borran: se mueven a backend/data-respaldo-<fecha>/.

1. Detén el backend.
2. Ejecuta:  npm run demo -- --confirmar`)
  process.exit(1)
}

// Sin correos durante la carga, aunque el .env tenga SMTP configurado (del .env solo se lee AQUA_CARPETAS_DIR).
for (const k of Object.keys(process.env)) if (k.startsWith('SMTP_') || k === 'ADMIN_NOTIFICATION_EMAIL') delete process.env[k]

if (existsSync(carpetaDatos)) {
  const sello = new Date().toLocaleString('sv-SE').replace(/[: ]/g, '-').slice(0, 16)
  const respaldo = join(dirname(carpetaDatos), `data-respaldo-${sello}`)
  try {
    renameSync(carpetaDatos, respaldo)
    console.log(`Datos anteriores respaldados en: ${respaldo}`)
  } catch (err) {
    if (['EBUSY', 'EPERM', 'EACCES'].includes(err.code)) {
      console.error('No se pudo mover la carpeta de datos: parece que el backend está en uso. Detenlo y vuelve a ejecutar el script.')
      process.exit(1)
    }
    throw err
  }
}

// Si el .env lleva las carpetas a otra ubicación (AQUA_CARPETAS_DIR, p. ej. Google Drive), la demo
// las crea allí, igual que el backend. Las carpetas anteriores de esa ubicación también se respaldan.
if (!process.env.AQUA_CARPETAS_DIR) {
  try {
    const valor = parseEnv(readFileSync(join(raiz, '.env'), 'utf8')).AQUA_CARPETAS_DIR
    if (valor?.trim()) process.env.AQUA_CARPETAS_DIR = valor.trim()
  } catch (err) { if (err.code !== 'ENOENT') throw err }
}
if (process.env.AQUA_CARPETAS_DIR) {
  const carpetasExternas = resolve(process.env.AQUA_CARPETAS_DIR)
  const sello = new Date().toLocaleString('sv-SE').replace(/[: ]/g, '-').slice(0, 16)
  for (const sub of ['solicitudes', 'postulaciones']) {
    const origen = join(carpetasExternas, sub)
    if (!existsSync(origen)) continue
    const respaldo = join(carpetasExternas, `respaldo-${sello}`, sub)
    mkdirSync(dirname(respaldo), { recursive: true })
    renameSync(origen, respaldo)
    console.log(`Carpetas anteriores respaldadas en: ${respaldo}`)
  }
  console.log(`Las carpetas de la demo se crean en: ${carpetasExternas}`)
}

// Los módulos de la app se importan DESPUÉS de mover la carpeta (db.js la crea al importarse).
const { db, initDb, CREDENCIALES_PATH } = await import('../src/db.js')
const { passwordHash } = await import('../src/security.js')
const { createApp } = await import('../src/app.js')

// El seed imprime contraseñas aleatorias que se reemplazan a continuación: se silencia para no confundir.
const logOriginal = console.log
console.log = () => {}
try { initDb() } finally { console.log = logOriginal }
db.prepare('UPDATE usuarios SET password_hash = ?, verificado = 1, activo = 1').run(passwordHash(CLAVE_DEMO))
rmSync(CREDENCIALES_PATH, { force: true }) // las contraseñas aleatorias del seed ya no aplican

const servidor = createApp().listen(0)
await new Promise((r) => servidor.once('listening', r))
const BASE = `http://127.0.0.1:${servidor.address().port}/api`

// ───────────── Ayudas para llamar a la API ─────────────
async function llamar(metodo, ruta, { token, json, form } = {}) {
  const res = await fetch(BASE + ruta, {
    method: metodo,
    headers: { ...(token ? { Authorization: `Bearer ${token}` } : {}), ...(json ? { 'Content-Type': 'application/json' } : {}) },
    body: json ? JSON.stringify(json) : form,
  })
  const cuerpo = res.status === 204 ? null : await res.json().catch(() => null)
  if (!res.ok) throw new Error(`${metodo} ${ruta} → ${res.status} ${cuerpo?.error ?? ''}`)
  return cuerpo
}
const entrar = async (correo) => (await llamar('POST', '/auth/login', { json: { correo, contrasena: CLAVE_DEMO } })).token
const fecha = (dias) => { const d = new Date(); d.setDate(d.getDate() + dias); return d.toLocaleDateString('sv-SE') }
const cvForm = (campos, cv, archivo) => {
  const f = new FormData()
  for (const [k, v] of Object.entries(campos)) f.append(k, v)
  f.append('cv', new Blob([generarCvPdf(cv)], { type: 'application/pdf' }), archivo)
  return f
}

// ───────────── Personas y CV ficticios ─────────────
const persona = (nombre, correo, telefono, rut, direccion, titulo, perfil, experiencia, formacion, habilidades) =>
  ({ nombre, correo, telefono, cv: { nombre, correo, telefono, rut, direccion, titulo, perfil, experiencia, formacion, habilidades } })

const P = {
  valentina: persona('Valentina Ficticia Rojas', 'valentina.ficticia@correo-prueba.cl', '+56 9 1111 2222', '11.111.111-1', 'Calle Inventada 123, Castro', 'Técnica en Acuicultura',
    ['Técnica en acuicultura con 4 años en centros de cultivo de salmón en Chiloé.', 'Orientada a la seguridad, el registro riguroso de datos y el trabajo en equipo en turnos.'],
    ['2023 - 2026  Asistente técnica, Centro de Cultivo Ficticio Sur (Quellón)', '- Registro diario de oxígeno, temperatura y salinidad; reportes semanales en Excel.', '- Apoyo en alimentación y conteo de mortalidad; capacitó a 2 operarios nuevos.', '2022 - 2023  Práctica profesional, Piscicultura Ejemplo Ltda. (Puerto Montt)'],
    ['Técnico de nivel superior en Acuicultura, Instituto Profesional Ficticio (2022).', 'Curso de primeros auxilios (2024). Licencia de navegación: en trámite.'],
    ['Excel intermedio, registro de datos en terreno, trabajo bajo presión, buena comunicación.']),
  tomas: persona('Tomás Inventado Vera', 'tomas.inventado@correo-prueba.cl', '+56 9 3333 4444', '12.222.333-4', 'Pasaje Ejemplo 45, Puerto Montt', 'Operador de planta',
    ['Operador con 6 años en plantas de proceso de alimentos, turnos rotativos.'],
    ['2020 - 2026  Operador de línea, Procesadora Ficticia del Sur', '- Operación de fileteadoras y control de calidad visual.', '2018 - 2020  Ayudante de bodega, Frigorífico Ejemplo'],
    ['Enseñanza media técnico-profesional, Liceo Ficticio de Puerto Montt.', 'Curso de manipulación de alimentos (2021).'],
    ['Trabajo en equipo, cumplimiento de normas de higiene y seguridad.']),
  josefa: persona('Josefa Ejemplo Muñoz', 'josefa.ejemplo@correo-prueba.cl', '+56 9 5555 6666', '13.444.555-6', 'Av. Imaginaria 900, Puerto Varas', 'Ingeniera Civil Industrial',
    ['Ingeniera con 3 años en análisis de datos de operaciones y tableros de gestión.'],
    ['2023 - 2026  Analista de operaciones, Logística Ficticia S.A.', '- Tableros en Power BI y automatización de reportes con Python.', '2022 - 2023  Practicante de control de gestión, Retail Ejemplo'],
    ['Ingeniería Civil Industrial, Universidad Ficticia del Sur (2022).', 'Diplomado en Ciencia de Datos (2024).'],
    ['SQL, Python, Power BI, Excel avanzado.']),
  matias: persona('Matías Prueba Soto', 'matias.prueba@correo-prueba.cl', '+56 9 7777 8888', '14.666.777-8', 'Calle Supuesta 12, Calbuco', 'Operario de planta',
    ['Operario con 2 años en planta de proceso y experiencia en bodega.'],
    ['2024 - 2026  Operario, Planta Ficticia Calbuco', '2022 - 2024  Reponedor, Supermercado Ejemplo'],
    ['Enseñanza media completa.'],
    ['Disponibilidad para turnos, responsabilidad.']),
  daniela: persona('Daniela Demo Fuentes', 'daniela.demo@correo-prueba.cl', '+56 9 2468 1357', '15.888.999-0', 'Los Inventados 77, Puerto Montt', 'Supervisora de bodega',
    ['Supervisora con 5 años a cargo de equipos de bodega y control de inventario.'],
    ['2021 - 2026  Supervisora de bodega, Distribuidora Ficticia', '- Lideró un equipo de 8 personas y redujo las mermas de inventario.'],
    ['Técnico en Logística, Instituto Ficticio (2020).'],
    ['Liderazgo de equipos, control de inventario, SAP básico.']),
  ignacio: persona('Ignacio Ficción Lagos', 'ignacio.ficcion@correo-prueba.cl', '+56 9 1357 2468', '16.111.222-3', 'Camino Irreal km 3, Ancud', 'Técnico en Mantención',
    ['Técnico en mantención mecánica de equipos industriales.'],
    ['2022 - 2026  Técnico de mantención, Maestranza Ejemplo'],
    ['Técnico en Mecánica Industrial, CFT Ficticio (2021).'],
    ['Soldadura, mantención preventiva.']),
  rodrigo: persona('Rodrigo Muestra Paredes', 'rodrigo.muestra@correo-prueba.cl', '+56 9 8642 9753', '17.333.444-5', 'Pasaje Modelo 5, Quellón', 'Supervisor de producción',
    ['Supervisor con 7 años en centros de cultivo, a cargo de turnos de alimentación.'],
    ['2019 - 2026  Supervisor de turno, Salmones Ficticios Ltda.', '- Coordinación de 12 operarios y reportes de producción.'],
    ['Técnico en Acuicultura, Instituto Ficticio (2018).'],
    ['Liderazgo, planificación de turnos, seguridad operacional.']),
}

// ───────────── Carga de la demo ─────────────
try {
  const tAdmin = await entrar(CUENTAS.admin)
  const tAnalista = await entrar(CUENTAS.analista)
  const tEvaluadora = await entrar(CUENTAS.evaluadora)
  const evaluadoraId = db.prepare('SELECT id FROM usuarios WHERE correo = ?').get(CUENTAS.evaluadora).id

  // Ofertas: el seed trae 4 (3 publicadas); se agregan 2 publicadas para mostrar más filtros.
  const ofertasSeed = await llamar('GET', '/ofertas', { token: tAnalista })
  const oferta = (texto) => ofertasSeed.find((o) => o.cargo.includes(texto)).id
  const nueva = (datos) => llamar('POST', '/ofertas', { token: tAnalista, json: { ...datos, publicada: true } })
  const supervisor = await nueva({
    cargo: 'Supervisor/a de Bodega', familiaCargo: 'Supervisor B', ubicacion: 'Puerto Montt', modalidad: 'Presencial', cupos: 1,
    descripcion: 'Liderar el equipo de bodega de insumos y asegurar el control de inventario.',
    funciones: 'Coordinar al equipo de bodega.\nControlar inventario y mermas.\nVelar por la seguridad del personal.',
    requisitos: 'Título técnico en logística o afín.\n3 años supervisando equipos.', beneficios: 'Seguro complementario.\nBono anual.', sueldo: '$1.300.000 – $1.500.000 brutos',
  })
  await nueva({
    cargo: 'Analista de Personas', familiaCargo: 'Profesional A', ubicacion: 'Puerto Montt (remoto)', modalidad: 'Remota', cupos: 1,
    descripcion: 'Apoyar los procesos de reclutamiento, selección y clima laboral.',
    funciones: 'Publicar ofertas y revisar postulaciones.\nCoordinar entrevistas.\nAnalizar indicadores de rotación.',
    requisitos: 'Psicología, Ingeniería Comercial o afín.\nManejo de Excel.', beneficios: 'Trabajo 100 % remoto.\nCapacitación.', sueldo: '$1.400.000 – $1.700.000 brutos',
  })

  // Postulaciones desde el portal público (con CV ficticio en PDF).
  const postular = (p, ofertaId, mensaje) => llamar('POST', `/publico/ofertas/${ofertaId}/postulaciones`, {
    form: cvForm({ nombre: p.nombre, correo: p.correo, telefono: p.telefono, ciudad: p.cv.direccion.split(', ').pop(), mensaje, aceptaPrivacidad: 'true' }, p.cv, `CV ${p.nombre}.pdf`),
  })
  const pValentina = await postular(P.valentina, oferta('Acuicultura'), 'Trabajé 4 años en centros de cultivo en Chiloé y quiero seguir creciendo en el área técnica.')
  const pTomas = await postular(P.tomas, oferta('Operador'), 'Tengo experiencia en plantas de proceso y disponibilidad para turnos.')
  const pJosefa = await postular(P.josefa, oferta('Datos'), 'Me motiva aplicar análisis de datos a la producción acuícola.')
  const pMatias = await postular(P.matias, oferta('Operador'), '')
  await postular(P.daniela, supervisor.id, 'Busco un desafío liderando equipos en la industria acuícola.')
  const pIgnacio = await postular(P.ignacio, oferta('Acuicultura'), '')

  // La analista revisa y deriva.
  await llamar('PATCH', `/postulaciones/${pMatias.id}/estado`, { token: tAnalista, json: { estado: 'En revisión' } })
  await llamar('PATCH', `/postulaciones/${pIgnacio.id}/estado`, { token: tAnalista, json: { estado: 'Descartada' } })
  const sValentina = (await llamar('POST', `/postulaciones/${pValentina.id}/derivar`, { token: tAnalista, json: { responsableId: evaluadoraId } })).solicitudId
  const sTomas = (await llamar('POST', `/postulaciones/${pTomas.id}/derivar`, { token: tAnalista, json: { responsableId: evaluadoraId } })).solicitudId
  await llamar('POST', `/postulaciones/${pJosefa.id}/derivar`, { token: tAnalista, json: {} }) // queda sin responsable

  // Solicitud desde el formulario público de reclutadores (otro canal de entrada).
  await llamar('POST', '/solicitud', {
    form: cvForm({
      reclutador: 'Camila Muñoz', correoSolicitante: 'camila@aqua.test', nombreCandidato: P.rodrigo.nombre, origen: 'Interno', familiaCargo: 'Supervisor B', nombreCargo: 'Supervisor de Turno',
      ubicacion: 'Quellón', unidad: 'Engorda', ceco: 'A170010301', requiereReferencias: 'Sí', esReferido: 'No', aspectos: 'Liderazgo en turnos nocturnos y manejo de conflictos.',
    }, P.rodrigo.cv, `CV ${P.rodrigo.nombre}.pdf`),
  })

  // La evaluadora: evaluación FINAL de Valentina (con las competencias de su familia) y BORRADOR de Tomás.
  const detalle = await llamar('GET', `/solicitudes/${sValentina}`, { token: tEvaluadora })
  const comps = detalle.competencias_familia.map((c) => c.nombre)
  const niveles = [5, 4, 4, 3, 4]
  await llamar('POST', `/solicitudes/${sValentina}/evaluacion`, {
    token: tEvaluadora,
    json: {
      fechaEvaluacion: fecha(-1), resultado: 'Recomendado', estado: 'Finalizada', borrador: false,
      antecedentes: 'Técnica en acuicultura titulada en 2022, con 4 años en centros de cultivo de salmón en Chiloé.',
      motivacion: 'Busca crecer en el área técnica y estabilidad en la zona.',
      fortalezas: 'Rigurosidad en el registro de parámetros y foco en la seguridad.',
      oportunidades: 'Obtener la licencia de navegación y ganar autonomía en decisiones de terreno.',
      observaciones: 'Entrevista fluida y coherente con sus antecedentes. Ejemplos concretos de trabajo en equipo.',
      recomendaciones: 'Acompañamiento inicial en procedimientos de emergencia.',
      competencias: Object.fromEntries(comps.map((c, i) => [c, niveles[i] ?? 4])),
      evidencias: comps[0] ? { [comps[0]]: 'Describió el registro diario de oxígeno y temperatura y cómo reportó una desviación.' } : {},
    },
  })
  await llamar('PATCH', `/solicitudes/${sTomas}/estado`, { token: tEvaluadora, json: { estado: 'En proceso' } })
  await llamar('POST', `/solicitudes/${sTomas}/evaluacion`, {
    token: tEvaluadora,
    json: { fechaEvaluacion: '', resultado: '', estado: 'En proceso', borrador: true, motivacion: 'Quiere estabilidad laboral cerca de su hogar.', observaciones: 'Pendiente completar la entrevista.' },
  })

  // Agenda: entrevistas próximas para la evaluadora.
  await llamar('POST', '/extra/agenda', { token: tEvaluadora, json: { solicitudId: sTomas, fecha: fecha(1), hora: '10:00', notas: 'Entrevista por competencias (sala 2)' } })
  await llamar('POST', '/extra/agenda', { token: tAdmin, json: { solicitudId: sTomas, fecha: fecha(3), hora: '15:30', notas: 'Devolución de resultados' } })

  const n = (sql) => db.prepare(sql).get().n
  console.log(`
Demo lista (datos ficticios):
  Ofertas: ${n('SELECT COUNT(*) AS n FROM ofertas')} (${n('SELECT COUNT(*) AS n FROM ofertas WHERE publicada = 1')} publicadas)
  Postulaciones: ${n('SELECT COUNT(*) AS n FROM postulaciones')} · Solicitudes: ${n('SELECT COUNT(*) AS n FROM solicitudes')} · Citas en agenda: ${n('SELECT COUNT(*) AS n FROM agenda')}

Cuentas de prueba (contraseña: ${CLAVE_DEMO})
  Administrador  ${CUENTAS.admin}
  Analista       ${CUENTAS.analista}
  Evaluadora     ${CUENTAS.evaluadora}
  Jefatura       ${CUENTAS.jefatura}

Inicia el backend y el frontend como siempre. Ideas para la demo:
  · Portal público: /empleos (5 ofertas publicadas; "Jefe/a de Turno" queda como borrador en el panel)
  · Postulaciones: 6 en distintos estados; "Daniela Demo Fuentes" está lista para derivar
  · Solicitud de Valentina: evaluación final con informe Excel completo
  · Solicitud de Tomás: evaluación en borrador y entrevista agendada para mañana
  · Asistente de IA: pruébalo en vivo en la solicitud de Josefa o de Rodrigo (requiere clave en .env)`)
} finally {
  servidor.close()
}
