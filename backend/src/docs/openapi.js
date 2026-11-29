// Especificación OpenAPI 3.0 de la API de SIGMA-Aqua.
// Se sirve en /api/openapi.json y se visualiza con Swagger UI en /api/docs.
// Al agregar o cambiar un endpoint, actualiza también este archivo (la prueba de
// documentación compara las rutas de Express con las que aparecen aquí).

import { esquemaParaGemini } from '../ia.js'

const FAMILIAS = ['Profesional A', 'Profesional B C', 'Técnico A', 'Técnico B C', 'Operario Calificado', 'Supervisor B', 'Jefatura']
const ROLES = ['Administrador', 'Analista', 'Evaluador', 'Jefatura']
const ESTADOS = ['Pendiente', 'En proceso', 'Finalizada']
const ESTADOS_POSTULACION = ['Recibida', 'En revisión', 'Derivada a evaluación', 'Descartada']
const MODALIDADES = ['Presencial', 'Híbrida', 'Remota']

// ── Ayudas para escribir la especificación sin repetir ──────────────────────
const ref = (nombre) => ({ $ref: `#/components/schemas/${nombre}` })
const json = (schema, example) => ({ 'application/json': { schema, ...(example ? { example } : {}) } })
const ok = (descripcion, schema, example) => ({ description: descripcion, ...(schema ? { content: json(schema, example) } : {}) })
const lista = (nombre) => ({ type: 'array', items: ref(nombre) })
const err = (codigo, ejemplo) => ({ [codigo]: { description: DESCRIPCION_ERROR[codigo], content: json(ref('Error'), { error: ejemplo }) } })
const DESCRIPCION_ERROR = {
  400: 'Datos inválidos (validación)',
  401: 'Sin sesión o JWT inválido / vencido / cerrado',
  403: 'Sesión válida, pero el rol no tiene permiso',
  404: 'Recurso no encontrado',
  409: 'Conflicto con el estado actual del recurso',
  422: 'El modelo de IA declinó generar la respuesta',
  429: 'Demasiadas solicitudes (o límite de uso del proveedor de IA)',
  502: 'El proveedor de IA respondió con un error o un formato inesperado',
  503: 'Servicio externo no disponible o no configurado (SMTP o IA)',
}
const e401 = err(401, 'Inicia sesión para continuar')
const e403 = err(403, 'No tienes permiso para esta acción')
const idParam = (nombre = 'id', desc = 'Identificador') => ({ name: nombre, in: 'path', required: true, description: desc, schema: { type: 'integer', minimum: 1 }, example: 1 })
const query = (name, description, schema = { type: 'string' }) => ({ name, in: 'query', required: false, description, schema })
const roles = (...r) => `**Roles:** ${r.join(', ')}.`
const archivo = { type: 'string', format: 'binary' }
const descarga = (desc) => ({ description: desc, content: { 'application/octet-stream': { schema: archivo } } })
const publico = { security: [] }

export const openapi = {
  openapi: '3.0.3',
  info: {
    title: 'SIGMA-Aqua · API de reclutamiento y evaluación psicolaboral',
    version: '1.0.0',
    description: [
      'API REST del MVP de AquaChile: candidatos, ofertas laborales, portal público de empleos, postulaciones con CV,',
      'solicitudes de evaluación psicolaboral, evaluaciones, agenda y administración.',
      '',
      '### Autenticación (JWT)',
      '1. Inicia sesión con `POST /auth/login` (correo y contraseña).',
      '2. Copia el `token` de la respuesta y presiona **Authorize** (arriba a la derecha).',
      '3. Las rutas internas exigen la cabecera `Authorization: Bearer <token>`.',
      '',
      'El JWT se firma con HS256, vence a las 12 horas y lleva el id (`sub`), el rol y un identificador de sesión (`jti`).',
      'Cerrar sesión (`POST /auth/logout`) invalida el token de inmediato. Los permisos se validan **en la API** según el rol',
      '(Administrador, Analista, Evaluador, Jefatura); ocultar un botón en la interfaz no reemplaza esta validación.',
      '',
      'Las rutas marcadas con 🔓 (`/publico/*`, `/solicitud`, login y registro) no requieren sesión.',
      '',
      'Todos los errores responden con el formato `{ "error": "mensaje" }`. Los errores 500 responden',
      '`"Error interno del servidor"` sin detalles internos (el detalle queda solo en el log del servidor).',
    ].join('\n'),
  },
  servers: [{ url: '/api', description: 'Servidor actual' }],
  security: [{ bearerAuth: [] }],
  tags: [
    { name: 'Autenticación', description: 'Login con JWT, sesión, perfil y registro de cuentas' },
    { name: 'Portal público', description: '🔓 Ofertas publicadas y postulación con CV, sin iniciar sesión' },
    { name: 'Ofertas', description: 'Administración de ofertas laborales (crear, editar, publicar)' },
    { name: 'Postulaciones', description: 'Postulaciones recibidas desde el portal y descarga del CV' },
    { name: 'Candidatos', description: 'Gestión de candidatos' },
    { name: 'Solicitudes', description: 'Solicitudes de evaluación psicolaboral, estados y evaluación' },
    { name: 'Formulario de solicitud', description: '🔓 Formulario público para pedir una evaluación' },
    { name: 'Agenda', description: 'Citas de evaluación' },
    { name: 'Dashboard', description: 'Indicadores y estadísticas' },
    { name: 'Notificaciones', description: 'Avisos del usuario conectado' },
    { name: 'Administración', description: 'Usuarios, auditoría y respaldo (solo Administrador)' },
    { name: 'Documentos', description: 'Descarga de documentos de solicitudes' },
    { name: 'Asistente de IA', description: 'Análisis orientativo del CV (anonimizado) con revisión humana obligatoria. No decide contratar ni descartar.' },
  ],
  components: {
    securitySchemes: {
      bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT', description: 'JWT obtenido en POST /auth/login' },
    },
    schemas: {
      // Mismo esquema que valida la respuesta del modelo (backend/src/ia.js), para que la documentación no se desfase.
      ResultadoIA: esquemaParaGemini(),
      AnalisisIA: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, solicitud_id: { type: 'integer' },
          resultado: ref('ResultadoIA'),
          modelo: { type: 'string', example: 'gemini-3.5-flash-lite' },
          datos_enviados: { type: 'string', description: 'Resumen de qué se envió al proveedor (sin archivo ni datos de contacto)' },
          creado_por_nombre: { type: 'string', nullable: true }, creado_en: { type: 'string', format: 'date-time' },
          revisado_por_nombre: { type: 'string', nullable: true }, revisado_en: { type: 'string', format: 'date-time', nullable: true },
          nota_revision: { type: 'string', nullable: true },
        },
      },
      Error: { type: 'object', required: ['error'], properties: { error: { type: 'string' } } },
      Mensaje: { type: 'object', properties: { mensaje: { type: 'string' } } },
      Rol: { type: 'string', enum: ROLES },
      Familia: { type: 'string', enum: FAMILIAS },
      EstadoSolicitud: { type: 'string', enum: ESTADOS },
      LoginEntrada: {
        type: 'object', required: ['correo', 'contrasena'],
        properties: { correo: { type: 'string', format: 'email', example: 'admin@aqua.test' }, contrasena: { type: 'string', format: 'password', example: 'tu-contraseña' } },
      },
      LoginRespuesta: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, nombre: { type: 'string' }, correo: { type: 'string' }, rol: ref('Rol'),
          token: { type: 'string', description: 'JWT firmado (HS256)' },
          tipo: { type: 'string', example: 'Bearer' },
          expiraEn: { type: 'integer', description: 'Segundos de validez', example: 43200 },
        },
      },
      Usuario: { type: 'object', properties: { id: { type: 'integer' }, nombre: { type: 'string' }, correo: { type: 'string' }, rol: ref('Rol'), activo: { type: 'integer', enum: [0, 1] } } },
      UsuarioAdmin: { allOf: [ref('Usuario'), { type: 'object', properties: { verificado: { type: 'integer', enum: [0, 1] } } }] },
      Candidato: {
        type: 'object',
        properties: { id: { type: 'integer' }, nombre: { type: 'string' }, correo: { type: 'string' }, telefono: { type: 'string' }, cargo: { type: 'string' }, familia_cargo: ref('Familia'), creado_en: { type: 'string', format: 'date-time' } },
      },
      CandidatoEntrada: {
        type: 'object', required: ['nombre', 'correo', 'cargo', 'familiaCargo'],
        properties: { nombre: { type: 'string', example: 'Camila Rojas' }, correo: { type: 'string', format: 'email', example: 'camila.rojas@ejemplo.cl' }, telefono: { type: 'string', example: '+56 9 1234 5678' }, cargo: { type: 'string', example: 'Operario de planta' }, familiaCargo: ref('Familia') },
      },
      CandidatoCambios: {
        type: 'object', description: 'Solo se modifican los campos enviados',
        properties: { nombre: { type: 'string' }, correo: { type: 'string', format: 'email' }, telefono: { type: 'string' }, cargo: { type: 'string' }, familiaCargo: ref('Familia') },
      },
      Oferta: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, cargo: { type: 'string' }, familia_cargo: ref('Familia'), ubicacion: { type: 'string' },
          modalidad: { type: 'string', enum: MODALIDADES }, fecha_publicacion: { type: 'string', format: 'date', nullable: true },
          cupos: { type: 'integer' }, descripcion: { type: 'string' }, funciones: { type: 'string' }, requisitos: { type: 'string' },
          beneficios: { type: 'string' }, sueldo: { type: 'string' }, publicada: { type: 'integer', enum: [0, 1] },
          creado_por_nombre: { type: 'string' }, total_postulaciones: { type: 'integer' },
          creado_en: { type: 'string', format: 'date-time' }, actualizado_en: { type: 'string', format: 'date-time' },
        },
      },
      OfertaPublica: {
        type: 'object', description: 'Oferta tal como la ve el público (sin datos internos)',
        properties: {
          id: { type: 'integer' }, cargo: { type: 'string' }, familia_cargo: ref('Familia'), ubicacion: { type: 'string' },
          modalidad: { type: 'string', enum: MODALIDADES }, fecha_publicacion: { type: 'string', format: 'date' }, cupos: { type: 'integer' },
          descripcion: { type: 'string' }, funciones: { type: 'string' }, requisitos: { type: 'string' }, beneficios: { type: 'string' }, sueldo: { type: 'string' },
        },
      },
      OfertaEntrada: {
        type: 'object', required: ['cargo', 'familiaCargo', 'ubicacion', 'modalidad', 'cupos', 'descripcion', 'funciones', 'requisitos', 'beneficios', 'sueldo'],
        properties: {
          cargo: { type: 'string', minLength: 3, maxLength: 120, example: 'Operario de producción' },
          familiaCargo: ref('Familia'),
          ubicacion: { type: 'string', minLength: 2, maxLength: 120, example: 'Puerto Montt' },
          modalidad: { type: 'string', enum: MODALIDADES, example: 'Presencial' },
          cupos: { type: 'integer', minimum: 1, maximum: 100, example: 3 },
          descripcion: { type: 'string', minLength: 10, maxLength: 3000, example: 'Buscamos operarios para la planta de procesos.' },
          funciones: { type: 'string', minLength: 3, maxLength: 3000, example: 'Faenado, control de calidad y orden del área.' },
          requisitos: { type: 'string', minLength: 3, maxLength: 3000, example: 'Enseñanza media completa.' },
          beneficios: { type: 'string', minLength: 3, maxLength: 3000, example: 'Bus de acercamiento y casino.' },
          sueldo: { type: 'string', minLength: 2, maxLength: 120, example: '$650.000 - $750.000' },
          publicada: { type: 'boolean', description: 'Solo al crear: true la publica de inmediato', default: false },
        },
      },
      Postulacion: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, oferta_id: { type: 'integer' }, candidato_id: { type: 'integer', nullable: true },
          nombre: { type: 'string' }, correo: { type: 'string' }, telefono: { type: 'string' }, ciudad: { type: 'string' }, mensaje: { type: 'string' },
          estado: { type: 'string', enum: ESTADOS_POSTULACION }, carpeta: { type: 'string', description: 'Carpeta privada donde quedó el CV' },
          solicitud_id: { type: 'integer', nullable: true }, creado_en: { type: 'string', format: 'date-time' },
          oferta_cargo: { type: 'string' }, oferta_familia: ref('Familia'), oferta_ubicacion: { type: 'string' }, oferta_modalidad: { type: 'string' }, oferta_publicada: { type: 'integer' },
        },
      },
      Documento: { type: 'object', properties: { id: { type: 'integer' }, tipo: { type: 'string', enum: ['cv', 'descriptor', 'informe', 'pauta', 'formulario'] }, nombre: { type: 'string' }, creado_en: { type: 'string', format: 'date-time' } } },
      Solicitud: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, candidato_id: { type: 'integer' }, candidato_nombre: { type: 'string' }, cargo: { type: 'string' }, familia_cargo: ref('Familia'),
          fecha_solicitud: { type: 'string', format: 'date' }, estado: ref('EstadoSolicitud'), responsable_id: { type: 'integer', nullable: true },
          responsable_nombre: { type: 'string', nullable: true }, observaciones: { type: 'string' }, carpeta: { type: 'string', nullable: true }, creado_en: { type: 'string', format: 'date-time' },
        },
      },
      SolicitudDetalle: {
        allOf: [ref('Solicitud'), {
          type: 'object',
          properties: { evaluacion: { allOf: [ref('Evaluacion')], nullable: true }, documentos: lista('Documento'), competencias_familia: { type: 'array', items: { type: 'object' } }, antecedentes_sugeridos: { type: 'string' } },
        }],
      },
      SolicitudEntrada: {
        type: 'object', required: ['candidatoId', 'cargo', 'familiaCargo'],
        properties: {
          candidatoId: { type: 'integer', example: 1 }, cargo: { type: 'string', example: 'Operario de planta' }, familiaCargo: ref('Familia'),
          fechaSolicitud: { type: 'string', format: 'date', example: '2026-11-30' },
          estado: { type: 'string', enum: ['Pendiente', 'En proceso'], description: 'No se puede crear Finalizada' },
          responsableId: { type: 'integer', nullable: true }, observaciones: { type: 'string' },
        },
      },
      SolicitudCambios: {
        type: 'object', description: 'Solo se modifican los campos enviados. `responsableId: null` desasigna.',
        properties: { estado: ref('EstadoSolicitud'), responsableId: { type: 'integer', nullable: true }, observaciones: { type: 'string' } },
      },
      Evaluacion: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, solicitud_id: { type: 'integer' }, fecha_evaluacion: { type: 'string', format: 'date', nullable: true },
          resultado: { type: 'string', nullable: true }, observaciones: { type: 'string', nullable: true }, borrador: { type: 'integer', enum: [0, 1] },
          competencias: { type: 'string', description: 'JSON con el nivel por competencia' }, recomendaciones: { type: 'string', nullable: true },
        },
      },
      EvaluacionEntrada: {
        type: 'object',
        properties: {
          fechaEvaluacion: { type: 'string', format: 'date' }, resultado: { type: 'string', example: 'Recomendable' }, observaciones: { type: 'string' },
          estado: ref('EstadoSolicitud'), competencias: { type: 'object', additionalProperties: true }, recomendaciones: { type: 'string' },
          borrador: { type: 'boolean', description: 'false = evaluación final (exige fecha y resultado)' },
          antecedentes: { type: 'string' }, motivacion: { type: 'string' }, fortalezas: { type: 'string' }, oportunidades: { type: 'string' }, evidencias: { type: 'object', additionalProperties: true },
        },
      },
      Historial: { type: 'object', properties: { id: { type: 'integer' }, solicitud_id: { type: 'integer' }, accion: { type: 'string' }, detalle: { type: 'string' }, usuario: { type: 'string' }, creado_en: { type: 'string', format: 'date-time' } } },
      Cita: {
        type: 'object',
        properties: {
          id: { type: 'integer' }, solicitud_id: { type: 'integer' }, evaluador_id: { type: 'integer', nullable: true }, fecha: { type: 'string', format: 'date' },
          hora: { type: 'string', example: '09:30' }, notas: { type: 'string' }, candidato_nombre: { type: 'string' }, cargo: { type: 'string' }, evaluador_nombre: { type: 'string', nullable: true },
        },
      },
      Notificacion: { type: 'object', properties: { id: { type: 'integer' }, titulo: { type: 'string' }, descripcion: { type: 'string' }, leida: { type: 'integer', enum: [0, 1] }, enlace: { type: 'string' }, creado_en: { type: 'string', format: 'date-time' } } },
      Auditoria: { type: 'object', properties: { id: { type: 'integer' }, accion: { type: 'string' }, detalle: { type: 'string' }, usuario_nombre: { type: 'string', nullable: true }, creado_en: { type: 'string', format: 'date-time' } } },
      Dashboard: { type: 'object', properties: { totalCandidatos: { type: 'integer' }, totalSolicitudes: { type: 'integer' }, pendientes: { type: 'integer' }, enProceso: { type: 'integer' }, finalizadas: { type: 'integer' } } },
    },
  },
  paths: {
    // ─────────────────────────── Autenticación ───────────────────────────
    '/auth/login': {
      post: {
        tags: ['Autenticación'], summary: '🔓 Iniciar sesión y obtener un JWT', ...publico,
        requestBody: { required: true, content: json(ref('LoginEntrada')) },
        responses: { 200: ok('Sesión iniciada', ref('LoginRespuesta')), ...err(401, 'Credenciales incorrectas o cuenta no verificada') },
      },
    },
    '/auth/logout': {
      post: { tags: ['Autenticación'], summary: 'Cerrar sesión (invalida el JWT actual)', responses: { 204: ok('Sesión cerrada'), ...e401 } },
    },
    '/auth/me': {
      get: { tags: ['Autenticación'], summary: 'Usuario de la sesión actual', responses: { 200: ok('Usuario conectado', ref('Usuario')), ...e401 } },
    },
    '/auth/perfil': {
      patch: {
        tags: ['Autenticación'], summary: 'Actualizar el nombre propio',
        requestBody: { required: true, content: json({ type: 'object', required: ['nombre'], properties: { nombre: { type: 'string', minLength: 2, maxLength: 100 } } }) },
        responses: { 200: ok('Nombre actualizado', { type: 'object', properties: { nombre: { type: 'string' } } }), ...err(400, 'El nombre debe tener entre 2 y 100 caracteres'), ...e401 },
      },
    },
    '/auth/cambiar-clave': {
      post: {
        tags: ['Autenticación'], summary: 'Cambiar la contraseña propia (cierra las demás sesiones)',
        requestBody: { required: true, content: json({ type: 'object', required: ['actual', 'nueva'], properties: { actual: { type: 'string', format: 'password' }, nueva: { type: 'string', format: 'password', minLength: 12, maxLength: 128 } } }) },
        responses: { 200: ok('Contraseña actualizada', ref('Mensaje')), ...err(400, 'La nueva contraseña debe tener entre 12 y 128 caracteres'), ...e401, ...err(403, 'La contraseña actual es incorrecta') },
      },
    },
    '/auth/mi-actividad': {
      get: { tags: ['Autenticación'], summary: 'Últimas 30 acciones del usuario', responses: { 200: ok('Actividad', lista('Auditoria')), ...e401 } },
    },
    '/auth/usuarios': {
      get: { tags: ['Autenticación'], summary: 'Lista de usuarios (para asignar responsables)', responses: { 200: ok('Usuarios', lista('Usuario')), ...e401 } },
    },
    '/auth/registro': {
      post: {
        tags: ['Autenticación'], summary: '🔓 Registrar una cuenta (envía un código por correo)', ...publico,
        description: 'Solo se pueden registrar los roles Analista y Evaluador; los demás los asigna un administrador.',
        requestBody: { required: true, content: json({ type: 'object', required: ['nombre', 'correo', 'contrasena'], properties: { nombre: { type: 'string' }, correo: { type: 'string', format: 'email' }, contrasena: { type: 'string', format: 'password', minLength: 12, maxLength: 128 }, rol: { type: 'string', enum: ['Analista', 'Evaluador'], default: 'Analista' } } }) },
        responses: { 201: ok('Código enviado', ref('Mensaje')), ...err(400, 'Ingresa nombre, correo válido y contraseña de entre 12 y 128 caracteres'), ...err(403, 'Este rol no está disponible para el registro público.'), ...err(409, 'Ya existe una cuenta con ese correo'), ...err(429, 'Espera un minuto antes de solicitar otro código.'), ...err(503, 'No se pudo enviar el correo de verificación.') },
      },
    },
    '/auth/verificar': {
      post: {
        tags: ['Autenticación'], summary: '🔓 Confirmar la cuenta con el código de 6 dígitos', ...publico,
        requestBody: { required: true, content: json({ type: 'object', required: ['correo', 'codigo'], properties: { correo: { type: 'string', format: 'email' }, codigo: { type: 'string', pattern: '^\\d{6}$', example: '123456' } } }) },
        responses: { 200: ok('Cuenta verificada', ref('Mensaje')), ...err(400, 'Código inválido o vencido'), ...err(409, 'El correo ya está registrado'), ...err(429, 'Espera unos segundos antes de volver a intentarlo.') },
      },
    },
    '/auth/reenviar-codigo': {
      post: {
        tags: ['Autenticación'], summary: '🔓 Reenviar el código de verificación', ...publico,
        requestBody: { required: true, content: json({ type: 'object', required: ['correo'], properties: { correo: { type: 'string', format: 'email' } } }) },
        responses: { 200: ok('Código reenviado', ref('Mensaje')), ...err(404, 'No hay un registro pendiente para ese correo'), ...err(429, 'Espera un minuto antes de solicitar otro código.'), ...err(503, 'No se pudo enviar el correo de verificación.') },
      },
    },

    // ─────────────────────────── Portal público ───────────────────────────
    '/publico/ofertas': {
      get: {
        tags: ['Portal público'], summary: '🔓 Ofertas publicadas (búsqueda y filtros)', ...publico,
        parameters: [query('q', 'Texto en cargo, descripción o ubicación'), query('familia', 'Familia de cargo', ref('Familia')), query('modalidad', 'Modalidad', { type: 'string', enum: MODALIDADES })],
        responses: { 200: ok('Ofertas publicadas', lista('OfertaPublica')) },
      },
    },
    '/publico/ofertas/{id}': {
      get: {
        tags: ['Portal público'], summary: '🔓 Detalle de una oferta publicada', ...publico, parameters: [idParam('id', 'Id de la oferta')],
        responses: { 200: ok('Oferta', ref('OfertaPublica')), ...err(404, 'La oferta no existe o ya no está publicada') },
      },
    },
    '/publico/ofertas/{id}/postulaciones': {
      post: {
        tags: ['Portal público'], summary: '🔓 Postular a una oferta adjuntando el CV', ...publico,
        description: 'Crea la postulación y una carpeta privada con el nombre del postulante y un identificador único, donde se guarda el CV. Límite: 10 postulaciones cada 10 minutos por conexión.',
        parameters: [idParam('id', 'Id de la oferta')],
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: {
            type: 'object', required: ['nombre', 'correo', 'telefono', 'aceptaPrivacidad', 'cv'],
            properties: {
              nombre: { type: 'string', minLength: 3, maxLength: 100, example: 'Camila Rojas' }, correo: { type: 'string', format: 'email' },
              telefono: { type: 'string', pattern: '^[+\\d\\s()-]{8,20}$', example: '+56 9 1234 5678' }, ciudad: { type: 'string', maxLength: 80 },
              mensaje: { type: 'string', maxLength: 2000 }, aceptaPrivacidad: { type: 'string', enum: ['true'] },
              cv: { ...archivo, description: 'PDF, DOC o DOCX, hasta 10 MB' },
            },
          } } },
        },
        responses: {
          201: ok('Postulación enviada', { type: 'object', properties: { id: { type: 'integer' }, mensaje: { type: 'string' } } }),
          ...err(400, 'Adjunta tu CV (PDF, DOC o DOCX, hasta 10 MB)'), ...err(404, 'La oferta no existe o ya no está publicada'),
          ...err(409, 'Ya existe una postulación con este correo para esta oferta'), ...err(429, 'Demasiadas postulaciones desde esta conexión.'),
        },
      },
    },

    // ─────────────────────────── Ofertas (interno) ───────────────────────────
    '/ofertas': {
      get: { tags: ['Ofertas'], summary: 'Listar todas las ofertas (publicadas y borradores)', responses: { 200: ok('Ofertas', lista('Oferta')), ...e401 } },
      post: {
        tags: ['Ofertas'], summary: 'Crear una oferta', description: roles('Administrador', 'Analista', 'Jefatura'),
        requestBody: { required: true, content: json(ref('OfertaEntrada')) },
        responses: { 201: ok('Oferta creada', ref('Oferta')), ...err(400, 'Los cupos deben ser un número entero entre 1 y 100'), ...e401, ...e403 },
      },
    },
    '/ofertas/{id}': {
      parameters: [idParam('id', 'Id de la oferta')],
      get: { tags: ['Ofertas'], summary: 'Detalle de una oferta', responses: { 200: ok('Oferta', ref('Oferta')), ...e401, ...err(404, 'Oferta no encontrada') } },
      put: {
        tags: ['Ofertas'], summary: 'Editar una oferta', description: roles('Administrador', 'Analista', 'Jefatura'),
        requestBody: { required: true, content: json(ref('OfertaEntrada')) },
        responses: { 200: ok('Oferta actualizada', ref('Oferta')), ...err(400, 'Familia de cargo no válida'), ...e401, ...e403, ...err(404, 'Oferta no encontrada') },
      },
      delete: {
        tags: ['Ofertas'], summary: 'Eliminar una oferta sin postulaciones', description: roles('Administrador', 'Jefatura'),
        responses: { 204: ok('Oferta eliminada'), ...e401, ...e403, ...err(404, 'Oferta no encontrada'), ...err(409, 'La oferta tiene postulaciones: despublícala en lugar de eliminarla') },
      },
    },
    '/ofertas/{id}/publicacion': {
      patch: {
        tags: ['Ofertas'], summary: 'Publicar o despublicar una oferta', description: roles('Administrador', 'Analista', 'Jefatura'), parameters: [idParam('id', 'Id de la oferta')],
        requestBody: { required: true, content: json({ type: 'object', required: ['publicada'], properties: { publicada: { type: 'boolean' } } }, { publicada: true }) },
        responses: { 200: ok('Oferta actualizada', ref('Oferta')), ...err(400, 'Indica publicada: true o false'), ...e401, ...e403, ...err(404, 'Oferta no encontrada') },
      },
    },

    // ─────────────────────────── Postulaciones ───────────────────────────
    '/postulaciones': {
      get: {
        tags: ['Postulaciones'], summary: 'Listar postulaciones', description: roles('Administrador', 'Analista', 'Jefatura'),
        parameters: [query('oferta_id', 'Filtrar por oferta', { type: 'integer' }), query('estado', 'Filtrar por estado', { type: 'string', enum: ESTADOS_POSTULACION }), query('q', 'Texto en nombre, correo o cargo')],
        responses: { 200: ok('Postulaciones', lista('Postulacion')), ...e401, ...e403 },
      },
    },
    '/postulaciones/{id}': {
      get: {
        tags: ['Postulaciones'], summary: 'Detalle de una postulación con sus documentos', description: roles('Administrador', 'Analista', 'Jefatura'), parameters: [idParam('id', 'Id de la postulación')],
        responses: { 200: ok('Postulación', { allOf: [ref('Postulacion'), { type: 'object', properties: { documentos: lista('Documento') } }] }), ...e401, ...e403, ...err(404, 'Postulación no encontrada') },
      },
    },
    '/postulaciones/{id}/cv': {
      get: {
        tags: ['Postulaciones'], summary: 'Descargar el CV de la postulación', description: `${roles('Administrador', 'Analista', 'Jefatura')} Queda registrado en la auditoría.`, parameters: [idParam('id', 'Id de la postulación')],
        responses: { 200: descarga('Archivo del CV'), ...e401, ...e403, ...err(404, 'La postulación no tiene CV') },
      },
    },
    '/postulaciones/{id}/estado': {
      patch: {
        tags: ['Postulaciones'], summary: 'Cambiar el estado de una postulación', description: roles('Administrador', 'Analista', 'Jefatura'), parameters: [idParam('id', 'Id de la postulación')],
        requestBody: { required: true, content: json({ type: 'object', required: ['estado'], properties: { estado: { type: 'string', enum: ['Recibida', 'En revisión', 'Descartada'] } } }) },
        responses: { 200: ok('Postulación actualizada', ref('Postulacion')), ...err(400, 'Estado no válido. Para pasar a evaluación usa "Derivar a evaluación".'), ...e401, ...e403, ...err(404, 'Postulación no encontrada'), ...err(409, 'La postulación ya fue derivada a evaluación') },
      },
    },
    '/postulaciones/{id}/derivar': {
      post: {
        tags: ['Postulaciones'], summary: 'Derivar a evaluación (crea la solicitud psicolaboral)', description: `${roles('Administrador', 'Analista', 'Jefatura')} Copia el CV a la carpeta de la nueva solicitud.`, parameters: [idParam('id', 'Id de la postulación')],
        requestBody: { required: false, content: json({ type: 'object', properties: { responsableId: { type: 'integer', nullable: true, description: 'Evaluador asignado' } } }) },
        responses: { 201: ok('Solicitud creada', { type: 'object', properties: { solicitudId: { type: 'integer' }, mensaje: { type: 'string' }, advertencia: { type: 'string', nullable: true, description: 'Presente si el archivo del CV ya no estaba en la carpeta: la solicitud se crea igual y el CV se adjunta después' } } }), ...err(400, 'El responsable no existe o está desactivado'), ...e401, ...e403, ...err(404, 'Postulación no encontrada'), ...err(409, 'La postulación está descartada') },
      },
    },

    // ─────────────────────────── Candidatos ───────────────────────────
    '/candidatos': {
      get: { tags: ['Candidatos'], summary: 'Listar candidatos', parameters: [query('q', 'Texto en nombre, correo, cargo o familia')], responses: { 200: ok('Candidatos', lista('Candidato')), ...e401 } },
      post: {
        tags: ['Candidatos'], summary: 'Crear un candidato', description: roles('Administrador', 'Analista', 'Jefatura'),
        requestBody: { required: true, content: json(ref('CandidatoEntrada')) },
        responses: { 201: ok('Candidato creado', ref('Candidato')), ...err(400, 'Nombre, correo, cargo y familia de cargo son obligatorios'), ...e401, ...e403 },
      },
    },
    '/candidatos/{id}': {
      parameters: [idParam('id', 'Id del candidato')],
      get: { tags: ['Candidatos'], summary: 'Detalle de un candidato', responses: { 200: ok('Candidato', ref('Candidato')), ...e401, ...err(404, 'Candidato no encontrado') } },
      put: {
        tags: ['Candidatos'], summary: 'Editar un candidato (solo los campos enviados)', description: roles('Administrador', 'Analista', 'Jefatura'),
        requestBody: { required: true, content: json(ref('CandidatoCambios')) },
        responses: { 200: ok('Candidato actualizado', ref('Candidato')), ...e401, ...e403, ...err(404, 'Candidato no encontrado') },
      },
      delete: {
        tags: ['Candidatos'], summary: 'Eliminar un candidato (y sus solicitudes y carpetas)', description: roles('Administrador', 'Jefatura'),
        responses: { 204: ok('Candidato eliminado'), ...e401, ...e403, ...err(404, 'Candidato no encontrado') },
      },
    },
    '/candidatos/{id}/historial': {
      get: {
        tags: ['Candidatos'], summary: 'Historial de solicitudes y movimientos del candidato', parameters: [idParam('id', 'Id del candidato')],
        responses: { 200: ok('Historial', { type: 'object', properties: { candidato: { type: 'object' }, solicitudes: lista('Solicitud'), historial: lista('Historial') } }), ...e401, ...err(404, 'Candidato no encontrado') },
      },
    },

    // ─────────────────────────── Solicitudes ───────────────────────────
    '/solicitudes': {
      get: {
        tags: ['Solicitudes'], summary: 'Listar solicitudes (filtros por estado y texto)',
        parameters: [query('estado', 'Estado', ref('EstadoSolicitud')), query('q', 'Texto en candidato, cargo o familia')],
        responses: { 200: ok('Solicitudes', lista('Solicitud')), ...e401 },
      },
      post: {
        tags: ['Solicitudes'], summary: 'Crear una solicitud de evaluación', description: roles('Administrador', 'Analista', 'Jefatura'),
        requestBody: { required: true, content: json(ref('SolicitudEntrada')) },
        responses: { 201: ok('Solicitud creada', ref('Solicitud')), ...err(400, 'Una solicitud nueva no puede crearse finalizada'), ...e401, ...e403 },
      },
    },
    '/solicitudes/{id}': {
      parameters: [idParam('id', 'Id de la solicitud')],
      get: { tags: ['Solicitudes'], summary: 'Detalle con evaluación y documentos', responses: { 200: ok('Solicitud', ref('SolicitudDetalle')), ...e401, ...err(404, 'Solicitud no encontrada') } },
      put: {
        tags: ['Solicitudes'], summary: 'Actualizar estado, responsable u observaciones',
        description: `${roles('Administrador', 'Analista', 'Jefatura', 'Evaluador')} El Evaluador solo puede modificar las solicitudes asignadas a él y no puede reasignarlas. Para cerrar (Finalizada) se exige una evaluación final.`,
        requestBody: { required: true, content: json(ref('SolicitudCambios')) },
        responses: { 200: ok('Solicitud actualizada', ref('Solicitud')), ...err(400, 'Estado inválido'), ...e401, ...err(403, 'Esta solicitud no está asignada a tu cuenta'), ...err(404, 'Solicitud no encontrada'), ...err(409, 'Finaliza primero la evaluación con resultado y fecha antes de cerrar la solicitud') },
      },
    },
    '/solicitudes/{id}/estado': {
      patch: {
        tags: ['Solicitudes'], summary: 'Cambiar el estado (Pendiente → En proceso → Finalizada)', description: roles('Administrador', 'Analista', 'Jefatura', 'Evaluador'), parameters: [idParam('id', 'Id de la solicitud')],
        requestBody: { required: true, content: json({ type: 'object', required: ['estado'], properties: { estado: ref('EstadoSolicitud') } }, { estado: 'En proceso' }) },
        responses: { 200: ok('Solicitud actualizada', ref('Solicitud')), ...err(400, 'Estado inválido'), ...e401, ...err(403, 'Solicitud no asignada a tu cuenta'), ...err(404, 'Solicitud no encontrada'), ...err(409, 'Finaliza primero la evaluación con resultado y fecha antes de cerrar la solicitud') },
      },
    },
    '/solicitudes/{id}/historial': {
      get: { tags: ['Solicitudes'], summary: 'Historial de cambios de la solicitud', parameters: [idParam('id', 'Id de la solicitud')], responses: { 200: ok('Historial', lista('Historial')), ...e401, ...err(404, 'Solicitud no encontrada') } },
    },
    '/solicitudes/{id}/documentos': {
      post: {
        tags: ['Solicitudes'], summary: 'Adjuntar o reemplazar CV y/o descriptor', description: roles('Administrador', 'Analista', 'Jefatura'), parameters: [idParam('id', 'Id de la solicitud')],
        requestBody: { required: true, content: { 'multipart/form-data': { schema: { type: 'object', properties: { cv: archivo, descriptor: archivo } } } } },
        responses: { 201: ok('Documentos de la solicitud', lista('Documento')), ...err(400, 'Formato no permitido: solo PDF, DOC o DOCX'), ...e401, ...e403, ...err(404, 'Solicitud no encontrada') },
      },
    },
    '/solicitudes/{id}/evaluacion': {
      parameters: [idParam('id', 'Id de la solicitud')],
      get: { tags: ['Solicitudes'], summary: 'Evaluación psicolaboral de la solicitud', responses: { 200: ok('Evaluación (o null si no existe)', { allOf: [ref('Evaluacion')], nullable: true }), ...e401, ...err(404, 'Solicitud no encontrada') } },
      post: {
        tags: ['Solicitudes'], summary: 'Guardar la evaluación (borrador o final)', description: `${roles('Administrador', 'Jefatura', 'Evaluador')} El Evaluador solo evalúa sus solicitudes asignadas. Completa también el informe Excel de la carpeta.`,
        requestBody: { required: true, content: json(ref('EvaluacionEntrada')) },
        responses: { 201: ok('Evaluación guardada', { allOf: [ref('Evaluacion'), { type: 'object', properties: { advertencia_informe: { type: 'string', nullable: true } } }] }), ...err(400, 'Para finalizar, registra fecha y resultado'), ...e401, ...err(403, 'Solo el evaluador asignado puede modificar esta evaluación'), ...err(404, 'Solicitud no encontrada') },
      },
    },

    '/solicitud': {
      post: {
        tags: ['Formulario de solicitud'], summary: '🔓 Enviar una solicitud de evaluación desde el formulario público', ...publico,
        description: 'Crea el candidato, la solicitud y su carpeta con el CV. Envía confirmación por correo al solicitante y aviso al administrador.',
        requestBody: {
          required: true,
          content: { 'multipart/form-data': { schema: {
            type: 'object', required: ['correoSolicitante', 'nombreCandidato', 'familiaCargo', 'nombreCargo', 'cv'],
            properties: {
              reclutador: { type: 'string' }, correoSolicitante: { type: 'string', format: 'email' }, nombreCandidato: { type: 'string' }, origen: { type: 'string', enum: ['Interno', 'Externo'] },
              familiaCargo: ref('Familia'), nombreCargo: { type: 'string' }, ubicacion: { type: 'string' }, unidad: { type: 'string' }, requiereReferencias: { type: 'string' },
              ceco: { type: 'string' }, esReferido: { type: 'string' }, aspectos: { type: 'string' }, cv: archivo, descriptor: archivo,
            },
          } } },
        },
        responses: { 201: ok('Solicitud registrada', { type: 'object', properties: { id: { type: 'integer' }, mensaje: { type: 'string' } } }), ...err(400, 'Debes adjuntar el CV del candidato (PDF, DOC o DOCX)'), ...err(429, 'Demasiadas solicitudes desde esta conexión.') },
      },
    },

    // ─────────────────────────── Agenda ───────────────────────────
    '/extra/agenda': {
      get: { tags: ['Agenda'], summary: 'Citas visibles para el usuario (Administración y Jefatura ven todas)', responses: { 200: ok('Citas ordenadas por fecha y hora', lista('Cita')), ...e401 } },
      post: {
        tags: ['Agenda'], summary: 'Agendar una cita', description: 'Solo el evaluador asignado, Jefatura o Administración.',
        requestBody: { required: true, content: json({ type: 'object', required: ['solicitudId', 'fecha', 'hora'], properties: { solicitudId: { type: 'integer' }, fecha: { type: 'string', format: 'date', example: '2026-12-02' }, hora: { type: 'string', pattern: '^\\d{2}:\\d{2}$', example: '09:30' }, notas: { type: 'string', maxLength: 1000 } } }) },
        responses: { 201: ok('Cita creada', { type: 'object', properties: { id: { type: 'integer' } } }), ...err(400, 'Indica solicitud, fecha y hora válidas'), ...e401, ...err(403, 'Solo el evaluador asignado o jefatura puede agendar'), ...err(404, 'Solicitud no encontrada') },
      },
    },
    '/extra/agenda/{id}': {
      delete: { tags: ['Agenda'], summary: 'Eliminar una cita', parameters: [idParam('id', 'Id de la cita')], responses: { 204: ok('Cita eliminada'), ...e401, ...err(403, 'Sin permiso'), ...err(404, 'Evento no encontrado') } },
    },
    '/extra/recordatorios': {
      get: { tags: ['Agenda'], summary: 'Citas de los próximos 3 días y solicitudes sin responsable', responses: { 200: ok('Recordatorios', { type: 'object', properties: { agenda: lista('Cita'), sinAsignar: lista('Solicitud') } }), ...e401 } },
    },

    // ─────────────────────────── Dashboard ───────────────────────────
    '/dashboard': {
      get: { tags: ['Dashboard'], summary: 'Totales por estado', responses: { 200: ok('Indicadores', ref('Dashboard'), { totalCandidatos: 12, totalSolicitudes: 8, pendientes: 3, enProceso: 3, finalizadas: 2 }), ...e401 } },
    },
    '/extra/estadisticas': {
      get: { tags: ['Dashboard'], summary: 'Solicitudes por mes y por evaluador', responses: { 200: ok('Estadísticas', { type: 'object', properties: { porMes: { type: 'array', items: { type: 'object' } }, porEvaluador: { type: 'array', items: { type: 'object' } }, resumen: { type: 'object' } } }), ...e401 } },
    },

    // ─────────────────────────── Notificaciones ───────────────────────────
    '/extra/notificaciones': {
      get: { tags: ['Notificaciones'], summary: 'Últimas 60 notificaciones del usuario', responses: { 200: ok('Notificaciones', lista('Notificacion')), ...e401 } },
    },
    '/extra/notificaciones/{id}/leida': {
      patch: { tags: ['Notificaciones'], summary: 'Marcar una notificación como leída', parameters: [idParam('id', 'Id de la notificación')], responses: { 204: ok('Marcada'), ...e401 } },
    },
    '/extra/notificaciones/leer-todas': {
      post: { tags: ['Notificaciones'], summary: 'Marcar todas como leídas', responses: { 204: ok('Marcadas'), ...e401 } },
    },

    // ─────────────────────────── Administración ───────────────────────────
    '/extra/usuarios': {
      get: { tags: ['Administración'], summary: 'Listar usuarios', description: roles('Administrador'), responses: { 200: ok('Usuarios', lista('UsuarioAdmin')), ...e401, ...e403 } },
      post: {
        tags: ['Administración'], summary: 'Crear un usuario interno', description: roles('Administrador'),
        requestBody: { required: true, content: json({ type: 'object', required: ['nombre', 'correo', 'rol', 'contrasena'], properties: { nombre: { type: 'string' }, correo: { type: 'string', format: 'email' }, rol: ref('Rol'), contrasena: { type: 'string', format: 'password', minLength: 12, maxLength: 128 } } }) },
        responses: { 201: ok('Usuario creado', { type: 'object', properties: { id: { type: 'integer' }, mensaje: { type: 'string' } } }), ...err(400, 'Rol inválido'), ...e401, ...e403, ...err(409, 'Ya existe una cuenta con ese correo') },
      },
    },
    '/extra/usuarios/{id}': {
      patch: {
        tags: ['Administración'], summary: 'Cambiar rol o activar/desactivar (cierra sus sesiones)', description: roles('Administrador'), parameters: [idParam('id', 'Id del usuario')],
        requestBody: { required: true, content: json({ type: 'object', properties: { rol: ref('Rol'), activo: { type: 'boolean' } } }) },
        responses: { 200: ok('Usuario actualizado', ref('Mensaje')), ...err(400, 'No puedes quitarte el acceso de administrador'), ...e401, ...e403, ...err(404, 'Usuario no encontrado') },
      },
    },
    '/extra/usuarios/{id}/clave': {
      put: {
        tags: ['Administración'], summary: 'Restablecer la contraseña de otro usuario (cierra sus sesiones)', description: roles('Administrador'), parameters: [idParam('id', 'Id del usuario')],
        requestBody: { required: true, content: json({ type: 'object', required: ['contrasena'], properties: { contrasena: { type: 'string', format: 'password', minLength: 12, maxLength: 128 } } }) },
        responses: { 200: ok('Contraseña restablecida', ref('Mensaje')), ...err(400, 'La contraseña debe tener entre 12 y 128 caracteres'), ...e401, ...e403, ...err(404, 'Usuario no encontrado') },
      },
    },
    '/extra/auditoria': {
      get: { tags: ['Administración'], summary: 'Últimas 80 acciones registradas', description: roles('Administrador'), responses: { 200: ok('Auditoría', lista('Auditoria')), ...e401, ...e403 } },
    },
    '/extra/respaldo': {
      get: { tags: ['Administración'], summary: 'Descargar un respaldo de la base de datos', description: roles('Administrador'), responses: { 200: descarga('Archivo .sqlite'), ...e401, ...e403 } },
    },

    // ─────────────────────────── Documentos ───────────────────────────
    '/documentos/{id}/descargar': {
      get: { tags: ['Documentos'], summary: 'Descargar un documento de una solicitud', parameters: [idParam('id', 'Id del documento')], responses: { 200: descarga('Archivo'), ...e401, ...err(404, 'Documento no encontrado') } },
    },

    // ─────────────────────────── Asistente de IA ───────────────────────────
    '/ia/estado': {
      get: {
        tags: ['Asistente de IA'], summary: 'Proveedor y modelo configurados, y si hay clave',
        responses: {
          200: ok('Configuración', { type: 'object', properties: { proveedor: { type: 'string', enum: ['gemini', 'anthropic'] }, modelo: { type: 'string' }, configurado: { type: 'boolean' } } }, { proveedor: 'gemini', modelo: 'gemini-3.5-flash-lite', configurado: true }),
          ...e401,
        },
      },
    },
    '/ia/solicitudes/{id}': {
      get: {
        tags: ['Asistente de IA'], summary: 'Último análisis de IA de una solicitud',
        description: 'El Evaluador solo puede consultar las solicitudes que tiene asignadas.',
        parameters: [idParam('id', 'Id de la solicitud')],
        responses: {
          200: ok('Último análisis (o null) y cuántos hay', { type: 'object', properties: { analisis: { ...ref('AnalisisIA'), nullable: true }, total: { type: 'integer' } } }),
          ...e401, ...err(403, 'Solo el evaluador asignado puede usar el asistente en esta solicitud'), ...err(404, 'Solicitud no encontrada'),
        },
      },
    },
    '/ia/solicitudes/{id}/analizar': {
      post: {
        tags: ['Asistente de IA'], summary: 'Generar un análisis orientativo del CV y los antecedentes',
        description: 'Lee el CV en el servidor, lo **anonimiza** (nombre, RUT, dirección, correo, teléfono, enlaces) y envía solo ese texto, el cargo y las competencias al proveedor configurado. El resultado queda **pendiente de revisión humana**.',
        parameters: [idParam('id', 'Id de la solicitud')],
        responses: {
          201: ok('Análisis generado', ref('AnalisisIA')),
          ...e401, ...err(403, 'Solo el evaluador asignado puede usar el asistente en esta solicitud'), ...err(404, 'Solicitud no encontrada'),
          ...err(422, 'El modelo no pudo generar este análisis.'), ...err(429, 'Se alcanzó el límite de uso de Gemini (por minuto o por día). Intenta más tarde.'),
          ...err(502, 'La IA devolvió una respuesta con formato inesperado. Inténtalo de nuevo.'),
          ...err(503, 'La IA no está configurada: pega tu clave en GEMINI_API_KEY de backend/.env y reinicia el backend.'),
        },
      },
    },
    '/ia/analisis/{id}/revisar': {
      post: {
        tags: ['Asistente de IA'], summary: 'Registrar la revisión humana de un análisis',
        description: 'Obligatoria antes de usar las sugerencias. Queda en el historial de la solicitud y en la auditoría.',
        parameters: [idParam('id', 'Id del análisis')],
        requestBody: { required: false, content: json({ type: 'object', properties: { nota: { type: 'string', maxLength: 1000 } } }, { nota: 'Coincide con el CV; descarto la pregunta 3' }) },
        responses: {
          200: ok('Análisis revisado', ref('AnalisisIA')),
          ...e401, ...err(403, 'Solo el evaluador asignado puede usar el asistente en esta solicitud'), ...err(404, 'Análisis no encontrado'), ...err(409, 'Este análisis ya fue revisado'),
        },
      },
    },
  },
}
