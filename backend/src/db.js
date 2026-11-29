import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { dirname, join, resolve } from 'node:path'
import { mkdirSync, appendFileSync } from 'node:fs'
import { randomBytes, scryptSync } from 'node:crypto'

const __dirname = dirname(fileURLToPath(import.meta.url))
// AQUA_DATA_DIR permite usar otra carpeta de datos (p. ej. una temporal en las pruebas).
const dataDir = process.env.AQUA_DATA_DIR ? resolve(process.env.AQUA_DATA_DIR) : join(__dirname, '..', 'data')
mkdirSync(dataDir, { recursive: true })

export const DB_PATH = join(dataDir, 'aqua.db')
export const db = new DatabaseSync(DB_PATH)

export const ESTADOS = ['Pendiente', 'En proceso', 'Finalizada']
export const ROLES = ['Administrador', 'Analista', 'Evaluador', 'Jefatura']
export const MODALIDADES = ['Presencial', 'Híbrida', 'Remota']
export const ESTADOS_POSTULACION = ['Recibida', 'En revisión', 'Derivada a evaluación', 'Descartada']

export function initDb() {
  db.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS usuarios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      correo TEXT NOT NULL UNIQUE,
      rol TEXT NOT NULL CHECK (rol IN ('Administrador','Analista','Evaluador','Jefatura')),
      password_hash TEXT,
      verificado INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS codigos_verificacion (correo TEXT PRIMARY KEY, codigo TEXT NOT NULL, vence_en TEXT NOT NULL, nombre TEXT NOT NULL, password_hash TEXT NOT NULL, rol TEXT NOT NULL);

    CREATE TABLE IF NOT EXISTS candidatos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      nombre TEXT NOT NULL,
      correo TEXT NOT NULL,
      telefono TEXT,
      cargo TEXT NOT NULL,
      familia_cargo TEXT NOT NULL,
      creado_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS solicitudes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      candidato_id INTEGER NOT NULL REFERENCES candidatos(id) ON DELETE CASCADE,
      cargo TEXT NOT NULL,
      familia_cargo TEXT NOT NULL,
      fecha_solicitud TEXT NOT NULL,
      estado TEXT NOT NULL CHECK (estado IN ('Pendiente','En proceso','Finalizada')),
      responsable_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      observaciones TEXT,
      creado_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS historial_solicitudes (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      solicitud_id INTEGER NOT NULL REFERENCES solicitudes(id) ON DELETE CASCADE,
      accion TEXT NOT NULL,
      detalle TEXT NOT NULL DEFAULT '',
      usuario TEXT NOT NULL DEFAULT 'Sistema',
      creado_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS documentos (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      solicitud_id INTEGER NOT NULL REFERENCES solicitudes(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL CHECK (tipo IN ('cv','descriptor','informe','pauta','formulario')),
      nombre TEXT NOT NULL,
      ruta TEXT NOT NULL,
      creado_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS evaluaciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      solicitud_id INTEGER NOT NULL UNIQUE REFERENCES solicitudes(id) ON DELETE CASCADE,
      fecha_evaluacion TEXT,
      resultado TEXT,
      observaciones TEXT,
      estado TEXT NOT NULL CHECK (estado IN ('Pendiente','En proceso','Finalizada')),
      creado_en TEXT NOT NULL
    );
  `)

  for (const [col, ddl] of [['password_hash','ALTER TABLE usuarios ADD COLUMN password_hash TEXT'], ['verificado','ALTER TABLE usuarios ADD COLUMN verificado INTEGER NOT NULL DEFAULT 1']]) { try { db.exec(ddl) } catch {} }
  try { db.exec('ALTER TABLE usuarios ADD COLUMN activo INTEGER NOT NULL DEFAULT 1') } catch {}
  db.exec(`
    CREATE TABLE IF NOT EXISTS sesiones(token_hash TEXT PRIMARY KEY, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, vence_en TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS auditoria(id INTEGER PRIMARY KEY AUTOINCREMENT, usuario_id INTEGER, accion TEXT NOT NULL, detalle TEXT, creado_en TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS notificaciones(id INTEGER PRIMARY KEY AUTOINCREMENT, usuario_id INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE, titulo TEXT NOT NULL, descripcion TEXT NOT NULL, leida INTEGER NOT NULL DEFAULT 0, enlace TEXT, creado_en TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS agenda(id INTEGER PRIMARY KEY AUTOINCREMENT, solicitud_id INTEGER NOT NULL REFERENCES solicitudes(id) ON DELETE CASCADE, evaluador_id INTEGER REFERENCES usuarios(id) ON DELETE SET NULL, fecha TEXT NOT NULL, hora TEXT NOT NULL, notas TEXT NOT NULL DEFAULT '', creado_en TEXT NOT NULL);
  `)
  for (const [col, ddl] of [['competencias','ALTER TABLE evaluaciones ADD COLUMN competencias TEXT'], ['recomendaciones','ALTER TABLE evaluaciones ADD COLUMN recomendaciones TEXT'], ['borrador','ALTER TABLE evaluaciones ADD COLUMN borrador INTEGER NOT NULL DEFAULT 1']]) { try { db.exec(ddl) } catch {} }
  // Secciones del informe que se completan en el panel (antecedentes, motivos, fortalezas, oportunidades y evidencia por competencia).
  const columnasEvaluacion = new Set(db.prepare('PRAGMA table_info(evaluaciones)').all().map((c) => c.name))
  for (const col of ['antecedentes', 'motivacion', 'fortalezas', 'oportunidades', 'evidencias']) {
    if (!columnasEvaluacion.has(col)) db.exec(`ALTER TABLE evaluaciones ADD COLUMN ${col} TEXT`)
  }
  migrarSolicitudes()
  crearTablasOfertas()
  crearTablaIA()
  seed()
  sembrarOfertas()
  asignarClavesIniciales()
}

// Análisis del asistente de IA por solicitud: resultado, qué se envió al modelo y la revisión humana.
function crearTablaIA() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ia_analisis (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      solicitud_id INTEGER NOT NULL REFERENCES solicitudes(id) ON DELETE CASCADE,
      resultado TEXT NOT NULL,
      modelo TEXT NOT NULL,
      datos_enviados TEXT NOT NULL,
      creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      creado_en TEXT NOT NULL,
      revisado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      revisado_en TEXT,
      nota_revision TEXT
    );
  `)
}

// Datos del formulario de solicitud guardados en columnas propias (antes iban como texto en observaciones).
const COLUMNAS_SOLICITUD = ['carpeta', 'reclutador', 'origen', 'ubicacion', 'unidad', 'ceco', 'requiere_referencias', 'es_referido']

function migrarSolicitudes() {
  const existentes = new Set(db.prepare('PRAGMA table_info(solicitudes)').all().map((c) => c.name))
  for (const col of COLUMNAS_SOLICITUD) {
    if (!existentes.has(col)) db.exec(`ALTER TABLE solicitudes ADD COLUMN ${col} TEXT`)
  }
}

// Ofertas laborales publicadas en el portal y postulaciones recibidas desde él.
function crearTablasOfertas() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ofertas (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      cargo TEXT NOT NULL,
      familia_cargo TEXT NOT NULL,
      ubicacion TEXT NOT NULL,
      modalidad TEXT NOT NULL CHECK (modalidad IN ('Presencial','Híbrida','Remota')),
      fecha_publicacion TEXT,
      cupos INTEGER NOT NULL DEFAULT 1 CHECK (cupos >= 1),
      descripcion TEXT NOT NULL,
      funciones TEXT NOT NULL,
      requisitos TEXT NOT NULL,
      beneficios TEXT NOT NULL,
      sueldo TEXT NOT NULL,
      publicada INTEGER NOT NULL DEFAULT 0,
      creado_por INTEGER REFERENCES usuarios(id) ON DELETE SET NULL,
      creado_en TEXT NOT NULL,
      actualizado_en TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS postulaciones (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      oferta_id INTEGER NOT NULL REFERENCES ofertas(id) ON DELETE RESTRICT,
      candidato_id INTEGER REFERENCES candidatos(id) ON DELETE SET NULL,
      nombre TEXT NOT NULL,
      correo TEXT NOT NULL,
      telefono TEXT NOT NULL DEFAULT '',
      ciudad TEXT NOT NULL DEFAULT '',
      mensaje TEXT NOT NULL DEFAULT '',
      estado TEXT NOT NULL DEFAULT 'Recibida' CHECK (estado IN ('Recibida','En revisión','Derivada a evaluación','Descartada')),
      solicitud_id INTEGER REFERENCES solicitudes(id) ON DELETE SET NULL,
      carpeta TEXT,
      creado_en TEXT NOT NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS postulacion_unica ON postulaciones(oferta_id, correo);

    CREATE TABLE IF NOT EXISTS documentos_postulacion (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      postulacion_id INTEGER NOT NULL REFERENCES postulaciones(id) ON DELETE CASCADE,
      tipo TEXT NOT NULL CHECK (tipo IN ('cv')),
      nombre TEXT NOT NULL,
      ruta TEXT NOT NULL,
      creado_en TEXT NOT NULL
    );
  `)
}

// Ofertas ficticias de ejemplo para una base nueva (datos de demostración, no reales).
function sembrarOfertas() {
  if (db.prepare('SELECT COUNT(*) AS n FROM ofertas').get().n > 0) return
  const ahora = new Date().toISOString()
  const hoy = ahora.slice(0, 10)
  const insertar = db.prepare(`INSERT INTO ofertas (cargo, familia_cargo, ubicacion, modalidad, fecha_publicacion, cupos, descripcion, funciones, requisitos, beneficios, sueldo, publicada, creado_en, actualizado_en)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`)
  const ofertas = [
    ['Operador/a de Planta de Proceso', 'Operario Calificado', 'Puerto Montt', 'Presencial', 2,
      'Buscamos operadores para la línea de procesamiento de salmón, en turnos rotativos.',
      'Operar equipos de la línea de proceso.\nControlar la calidad del producto en cada etapa.\nCumplir las normas de higiene y seguridad.',
      'Enseñanza media completa.\nDeseable experiencia en plantas de alimentos.\nDisponibilidad para turnos.',
      'Transporte de acercamiento.\nCasino.\nBono por turno de noche.', '$750.000 – $850.000 líquidos', 1],
    ['Técnico/a en Acuicultura', 'Técnico A', 'Castro, Chiloé', 'Presencial', 1,
      'Apoyo técnico en centros de cultivo: monitoreo ambiental y bienestar de los peces.',
      'Registrar parámetros ambientales.\nApoyar la alimentación y el control sanitario.\nElaborar reportes diarios.',
      'Título técnico en acuicultura o afín.\nLicencia de navegación deseable.',
      'Seguro complementario de salud.\nAlojamiento en centro.', '$1.000.000 – $1.200.000 brutos', 1],
    ['Analista de Datos de Producción', 'Profesional B C', 'Puerto Montt', 'Híbrida', 1,
      'Analizar los indicadores de producción para apoyar la toma de decisiones del área.',
      'Construir tableros de indicadores.\nAutomatizar reportes.\nApoyar proyectos de mejora continua.',
      'Título en ingeniería o carrera afín.\nManejo de SQL y Excel avanzado.\nDeseable Power BI o Python.',
      'Modalidad híbrida (3 días presencial).\nCapacitación continua.', '$1.600.000 – $1.900.000 brutos', 1],
    ['Jefe/a de Turno de Planta', 'Jefatura', 'Calbuco', 'Presencial', 1,
      'Liderar el turno de planta asegurando metas de producción, calidad y seguridad.',
      'Coordinar al equipo de turno.\nControlar indicadores de producción.\nGestionar la seguridad del personal.',
      'Título profesional afín.\n3 años liderando equipos en producción.',
      'Bono por cumplimiento de metas.\nSeguro de vida.', '$2.200.000 – $2.600.000 brutos', 0],
  ]
  // [cargo, familia, ubicación, modalidad, cupos, descripción, funciones, requisitos, beneficios, sueldo, publicada]
  for (const o of ofertas) insertar.run(o[0], o[1], o[2], o[3], o[10] ? hoy : null, o[4], o[5], o[6], o[7], o[8], o[9], o[10], ahora, ahora)
}

export const CREDENCIALES_PATH = join(dataDir, 'credenciales-iniciales.txt')

// Las cuentas sin contraseña (p. ej. las del seed) no pueden iniciar sesión.
// Se les asigna una contraseña aleatoria, que se muestra una sola vez en consola
// y se guarda en backend/data/credenciales-iniciales.txt (carpeta ignorada por git).
function asignarClavesIniciales() {
  const sinClave = db.prepare("SELECT id, correo, rol FROM usuarios WHERE password_hash IS NULL OR password_hash = ''").all()
  if (!sinClave.length) return
  const update = db.prepare('UPDATE usuarios SET password_hash = ?, verificado = 1 WHERE id = ?')
  const lineas = []
  for (const u of sinClave) {
    const clave = randomBytes(9).toString('base64url')
    const salt = randomBytes(16).toString('hex')
    update.run(`scrypt:${salt}:${scryptSync(clave, salt, 64).toString('hex')}`, u.id)
    lineas.push(`${u.correo.padEnd(28)} ${u.rol.padEnd(14)} ${clave}`)
  }
  const bloque = `# ${new Date().toISOString()} — contraseñas iniciales (cámbialas tras el primer ingreso)\n${lineas.join('\n')}\n\n`
  appendFileSync(CREDENCIALES_PATH, bloque, { encoding: 'utf8', mode: 0o600 })
  console.log(`[SIGMA-Aqua] Se asignaron contraseñas iniciales a ${sinClave.length} cuenta(s):\n${lineas.map(l => '  ' + l).join('\n')}\n  (copia guardada en ${CREDENCIALES_PATH})`)
}

function seed() {
  const usuarios = db.prepare('SELECT COUNT(*) AS n FROM usuarios').get()
  if (usuarios.n > 0) return

  const now = new Date().toISOString()

  const insertUsuario = db.prepare(
    'INSERT INTO usuarios (nombre, correo, rol) VALUES (?, ?, ?)'
  )
  const insertCandidato = db.prepare(
    'INSERT INTO candidatos (nombre, correo, telefono, cargo, familia_cargo, creado_en) VALUES (?, ?, ?, ?, ?, ?)'
  )
  const insertSolicitud = db.prepare(
    'INSERT INTO solicitudes (candidato_id, cargo, familia_cargo, fecha_solicitud, estado, responsable_id, observaciones, creado_en) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
  )
  const insertEvaluacion = db.prepare(
    'INSERT INTO evaluaciones (solicitud_id, fecha_evaluacion, resultado, observaciones, estado, creado_en) VALUES (?, ?, ?, ?, ?, ?)'
  )

  insertUsuario.run('Sistema Admin', 'admin@aqua.test', 'Administrador')
  insertUsuario.run('Camila Muñoz', 'camila@aqua.test', 'Analista')
  insertUsuario.run('María Victoria', 'maria.victoria@aqua.test', 'Evaluador')
  insertUsuario.run('Jefatura RRHH', 'jefatura@aqua.test', 'Jefatura')

  const cands = [
    ['Juan Pérez', 'juan.perez@mail.com', '+56 9 1111 2222', 'Operador de Máquina', 'Operario Calificado'],
    ['María González', 'maria.gonzalez@mail.com', '+56 9 2222 3333', 'Analista de Sistemas', 'Profesional B C'],
    ['Pedro Soto', 'pedro.soto@mail.com', '+56 9 3333 4444', 'Gruero', 'Operario Calificado'],
    ['Ana Torres', 'ana.torres@mail.com', '+56 9 4444 5555', 'Jefa de SSO', 'Jefatura'],
    ['Luis Rojas', 'luis.rojas@mail.com', '+56 9 5555 6666', 'Supervisor de Planta', 'Supervisor B'],
  ]
  for (const c of cands) {
    insertCandidato.run(c[0], c[1], c[2], c[3], c[4], now)
  }

  const sols = [
    [1, 'Operador de Máquina', 'Operario Calificado', '2026-09-15', 'Finalizada', 3, 'Evaluación completada', now],
    [2, 'Analista de Sistemas', 'Profesional B C', '2026-09-18', 'En proceso', 3, '', now],
    [3, 'Gruero', 'Operario Calificado', '2026-09-20', 'Pendiente', null, '', now],
    [4, 'Jefa de SSO', 'Jefatura', '2026-09-22', 'Pendiente', 3, 'Requiere referencias', now],
    [5, 'Supervisor de Planta', 'Supervisor B', '2026-09-24', 'En proceso', 3, '', now],
  ]
  for (const s of sols) {
    insertSolicitud.run(s[0], s[1], s[2], s[3], s[4], s[5], s[6], s[7])
  }

  insertEvaluacion.run(1, '2026-09-17', 'Recomendado', 'Candidato con buen desempeño conductual', 'Finalizada', now)
  insertEvaluacion.run(2, '2026-09-20', '', 'Entrevista agendada', 'En proceso', now)
}
