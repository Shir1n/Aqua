import { descargarArchivo, request } from './api'
import type { Oferta, OfertaPublica, Postulacion } from './types'

// API de ofertas laborales: portal público (sin sesión) y gestión interna (con sesión).

export const MODALIDADES = ['Presencial', 'Híbrida', 'Remota'] as const

export interface OfertaInput {
  cargo: string
  familiaCargo: string
  ubicacion: string
  modalidad: string
  cupos: number
  descripcion: string
  funciones: string
  requisitos: string
  beneficios: string
  sueldo: string
  publicada?: boolean
}

export interface FiltrosPortal {
  q?: string
  familia?: string
  modalidad?: string
}

const query = (params: Record<string, string | number | undefined>) => {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(params)) if (v !== undefined && v !== '') qs.set(k, String(v))
  const s = qs.toString()
  return s ? `?${s}` : ''
}

/** Envía la postulación (multipart: el navegador fija el Content-Type con el boundary). */
async function postular(ofertaId: number, datos: FormData): Promise<{ id: number; mensaje: string }> {
  const res = await fetch(`/api/publico/ofertas/${ofertaId}/postulaciones`, { method: 'POST', body: datos })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || `Error ${res.status}`)
  return body
}

export const portalApi = {
  listar: (filtros: FiltrosPortal = {}) => request<OfertaPublica[]>(`/api/publico/ofertas${query({ ...filtros })}`),
  obtener: (id: number) => request<OfertaPublica>(`/api/publico/ofertas/${id}`),
  postular,
}

export const ofertasApi = {
  listar: () => request<Oferta[]>('/api/ofertas'),
  obtener: (id: number) => request<Oferta>(`/api/ofertas/${id}`),
  crear: (body: OfertaInput) => request<Oferta>('/api/ofertas', { method: 'POST', body: JSON.stringify(body) }),
  actualizar: (id: number, body: OfertaInput) => request<Oferta>(`/api/ofertas/${id}`, { method: 'PUT', body: JSON.stringify(body) }),
  publicar: (id: number, publicada: boolean) =>
    request<Oferta>(`/api/ofertas/${id}/publicacion`, { method: 'PATCH', body: JSON.stringify({ publicada }) }),
  eliminar: (id: number) => request<void>(`/api/ofertas/${id}`, { method: 'DELETE' }),
}

export const postulacionesApi = {
  listar: (filtros: { oferta_id?: number; estado?: string; q?: string } = {}) =>
    request<Postulacion[]>(`/api/postulaciones${query(filtros)}`),
  obtener: (id: number) => request<Postulacion>(`/api/postulaciones/${id}`),
  cambiarEstado: (id: number, estado: string) =>
    request<Postulacion>(`/api/postulaciones/${id}/estado`, { method: 'PATCH', body: JSON.stringify({ estado }) }),
  derivar: (id: number, responsableId: number | null) =>
    request<{ solicitudId: number; mensaje: string }>(`/api/postulaciones/${id}/derivar`, { method: 'POST', body: JSON.stringify({ responsableId }) }),
  descargarCv: (id: number, nombre: string) => descargarArchivo(`/api/postulaciones/${id}/cv`, nombre),
}
