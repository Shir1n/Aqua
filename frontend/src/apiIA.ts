import { request } from './api'

// Asistente de IA: análisis orientativo de una solicitud, con revisión humana obligatoria.

export interface ResultadoIA {
  resumen: string
  fortalezas_observadas: string[]
  aspectos_a_indagar: string[]
  preguntas: { competencia: string; pregunta: string; que_observar: string }[]
  adecuacion: {
    puntaje: number
    nivel: 'Baja' | 'Media' | 'Alta'
    justificacion: string
    criterios: { criterio: string; cumplimiento: 'Cumple' | 'Parcial' | 'No evidenciado'; evidencia: string }[]
  }
  limitaciones: string[]
}

export interface AnalisisIA {
  id: number
  solicitud_id: number
  resultado: ResultadoIA
  modelo: string
  datos_enviados: string
  creado_por_nombre: string | null
  creado_en: string
  revisado_por_nombre: string | null
  revisado_en: string | null
  nota_revision: string | null
}

export const iaApi = {
  estado: () => request<{ configurado: boolean; modelo: string; proveedor: 'gemini' | 'anthropic' }>('/api/ia/estado'),
  obtener: (solicitudId: number) => request<{ analisis: AnalisisIA | null; total: number }>(`/api/ia/solicitudes/${solicitudId}`),
  analizar: (solicitudId: number) => request<AnalisisIA>(`/api/ia/solicitudes/${solicitudId}/analizar`, { method: 'POST' }),
  revisar: (analisisId: number, nota: string) =>
    request<AnalisisIA>(`/api/ia/analisis/${analisisId}/revisar`, { method: 'POST', body: JSON.stringify({ nota }) }),
}
