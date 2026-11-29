import { useCallback, useEffect, useState } from 'react'
import { api, type EventoAgenda } from '../../api'
import type { Solicitud } from '../../types'
import { ordenarCitas } from '../../utils/fechas'

/** Carga citas y solicitudes, y expone acciones para crear/eliminar citas. */
export function useAgenda() {
  const [citas, setCitas] = useState<EventoAgenda[]>([])
  const [solicitudes, setSolicitudes] = useState<Solicitud[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [ultimaCreadaId, setUltimaCreadaId] = useState<number | null>(null)

  const recargar = useCallback(async () => {
    try {
      const [a, s] = await Promise.all([api.getAgenda(), api.listSolicitudes()])
      setCitas(ordenarCitas(a))
      setSolicitudes(s)
      setError('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo cargar la agenda')
    } finally {
      setCargando(false)
    }
  }, [])

  useEffect(() => { void recargar() }, [recargar])

  async function crear(body: { solicitudId: number; fecha: string; hora: string; notas: string }) {
    const { id } = await api.crearEvento(body)
    await recargar()
    setUltimaCreadaId(id)
  }

  async function eliminar(id: number) {
    if (!confirm('¿Eliminar esta cita?')) return
    try {
      await api.eliminarEvento(id)
      if (id === ultimaCreadaId) setUltimaCreadaId(null)
      await recargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar la cita')
    }
  }

  /** Cita recién creada (para ofrecer agregarla al calendario); null si no hay o se cerró el aviso. */
  const ultimaCreada = citas.find(c => c.id === ultimaCreadaId) ?? null
  const cerrarAviso = () => setUltimaCreadaId(null)

  return { citas, solicitudes, cargando, error, setError, recargar, crear, eliminar, ultimaCreada, cerrarAviso }
}
