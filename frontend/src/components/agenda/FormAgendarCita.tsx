import { useState, type FormEvent } from 'react'
import type { Solicitud } from '../../types'
import { fechaLarga } from '../../utils/fechas'

interface Props {
  solicitudes: Solicitud[]
  fecha: string
  onFechaChange: (fecha: string) => void
  onGuardar: (body: { solicitudId: number; fecha: string; hora: string; notas: string }) => Promise<void>
  onCancelar?: () => void
}

export default function FormAgendarCita({ solicitudes, fecha, onFechaChange, onGuardar, onCancelar }: Props) {
  const [solicitudId, setSolicitudId] = useState('')
  const [hora, setHora] = useState('09:00')
  const [notas, setNotas] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [error, setError] = useState('')
  const activas = solicitudes.filter(s => s.estado !== 'Finalizada')

  async function submit(e: FormEvent) {
    e.preventDefault()
    setGuardando(true)
    setError('')
    try {
      await onGuardar({ solicitudId: Number(solicitudId), fecha, hora, notas })
      setSolicitudId('')
      setHora('09:00')
      setNotas('')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la cita')
    } finally {
      setGuardando(false)
    }
  }

  return (
    <form className="x-form" onSubmit={submit}>
      {fecha && <p className="x-selected-date">Fecha seleccionada: <strong>{fechaLarga(fecha)}</strong></p>}
      {error && <div className="alert alert-danger py-2 mb-0">{error}</div>}
      <label>Solicitud
        <select required value={solicitudId} onChange={e => setSolicitudId(e.target.value)}>
          <option value="">Selecciona una solicitud</option>
          {activas.map(s => <option key={s.id} value={s.id}>#{s.id} · {s.candidato_nombre} · {s.cargo}</option>)}
        </select>
      </label>
      <label>Fecha<input type="date" required value={fecha} onChange={e => onFechaChange(e.target.value)} /></label>
      <label>Hora<input type="time" required value={hora} onChange={e => setHora(e.target.value)} /></label>
      <label>Notas<textarea rows={3} value={notas} onChange={e => setNotas(e.target.value)} /></label>
      <div className="ag-form-actions">
        <button className="x-primary" disabled={guardando}>{guardando ? 'Guardando…' : 'Guardar cita'}</button>
        {onCancelar && <button type="button" className="x-secondary" onClick={onCancelar}>Cancelar</button>}
      </div>
    </form>
  )
}
