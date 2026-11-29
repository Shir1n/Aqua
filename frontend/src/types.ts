export type Rol = 'Administrador' | 'Analista' | 'Evaluador' | 'Jefatura'
export type Estado = 'Pendiente' | 'En proceso' | 'Finalizada'

export interface Usuario {
  id: number
  nombre: string
  correo: string
  rol: Rol
  token?: string
}

export interface Candidato {
  id: number
  nombre: string
  correo: string
  telefono: string
  cargo: string
  familia_cargo: string
  creado_en: string
}

export interface Evaluacion {
  id: number
  solicitud_id: number
  fecha_evaluacion: string
  resultado: string
  observaciones: string
  estado: string
  creado_en: string
  competencias?: string
  recomendaciones?: string
  borrador?: number
  advertencia_informe?: string | null
  antecedentes?: string | null
  motivacion?: string | null
  fortalezas?: string | null
  oportunidades?: string | null
  evidencias?: string | null
}

export interface CompetenciaFamilia {
  nombre: string
  descripcion: string
}

export interface Solicitud {
  id: number
  candidato_id: number
  candidato_nombre: string
  cargo: string
  familia_cargo: string
  fecha_solicitud: string
  estado: Estado
  responsable_id: number | null
  responsable_nombre: string | null
  observaciones: string
  creado_en: string
  evaluacion?: Evaluacion | null
  documentos?: Documento[]
  competencias_familia?: CompetenciaFamilia[]
  antecedentes_sugeridos?: string
  carpeta?: string | null
  reclutador?: string | null
  origen?: string | null
  ubicacion?: string | null
  unidad?: string | null
  ceco?: string | null
  requiere_referencias?: string | null
  es_referido?: string | null
}

export interface Documento {
  id: number
  tipo: 'cv' | 'descriptor' | 'informe' | 'pauta' | 'formulario'
  nombre: string
  creado_en: string
}

export interface Dashboard {
  totalCandidatos: number
  totalSolicitudes: number
  pendientes: number
  enProceso: number
  finalizadas: number
}

export type Modalidad = 'Presencial' | 'Híbrida' | 'Remota'

/** Oferta tal como la ve el portal público. */
export interface OfertaPublica {
  id: number
  cargo: string
  familia_cargo: string
  ubicacion: string
  modalidad: Modalidad
  fecha_publicacion: string | null
  cupos: number
  descripcion: string
  funciones: string
  requisitos: string
  beneficios: string
  sueldo: string
}

/** Oferta en el panel de gestión. */
export interface Oferta extends OfertaPublica {
  publicada: number
  creado_por: number | null
  creado_por_nombre: string | null
  creado_en: string
  actualizado_en: string
  total_postulaciones: number
}

export type EstadoPostulacion = 'Recibida' | 'En revisión' | 'Derivada a evaluación' | 'Descartada'

export interface Postulacion {
  id: number
  oferta_id: number
  candidato_id: number | null
  nombre: string
  correo: string
  telefono: string
  ciudad: string
  mensaje: string
  estado: EstadoPostulacion
  solicitud_id: number | null
  carpeta: string | null
  creado_en: string
  oferta_cargo: string
  oferta_familia: string
  oferta_ubicacion: string
  oferta_modalidad: Modalidad
  oferta_publicada: number
  documentos?: { id: number; tipo: 'cv'; nombre: string; creado_en: string }[]
}
