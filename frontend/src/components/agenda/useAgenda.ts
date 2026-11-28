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
    await api.crearEvento(body)
    await recargar()
  }

  async function eliminar(id: number) {
    if (!confirm('¿Eliminar esta cita?')) return
    try {
      await api.eliminarEvento(id)
      await recargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar la cita')
    }
  }

  return { citas, solicitudes, cargando, error, setError, recargar, crear, eliminar }
}
