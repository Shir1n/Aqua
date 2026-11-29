import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import type { EventoAgenda } from '../../api'
import type { Solicitud } from '../../types'
import { minutosHasta, textoRelativo } from '../../utils/fechas'
import { urlGoogleCalendar } from '../../utils/calendarioExterno'

/** Ícono de calendario con "+" (agregar al calendario). */
export function IconoAgregarCalendario() {
  return <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="3" y="5" width="18" height="16" rx="2" /><path d="M8 3v4M16 3v4M3 10h18M12 13v5M9.5 15.5h5" />
  </svg>
}

interface Props {
  citas: EventoAgenda[]
  solicitudes?: Solicitud[]
  /** Id de la cita a destacar (la próxima). */
  destacada?: number
  mostrarFecha?: boolean
  /** Para columnas angostas: las acciones bajan a una segunda fila. */
  compacta?: boolean
  onEliminar?: (id: number) => void
  vacio?: ReactNode
  returnTo?: string
}

function tono(estado?: string) {
  return estado === 'Finalizada' ? 'done' : estado === 'En proceso' ? 'progress' : 'pending'
}

export default function ListaCitas({ citas, solicitudes = [], destacada, mostrarFecha = false, compacta = false, onEliminar, vacio, returnTo = '/' }: Props) {
  if (!citas.length) return <div className="ag-empty">{vacio ?? 'No hay citas.'}</div>
  const porId = new Map(solicitudes.map(s => [s.id, s]))
  return (
    <ul className={`ag-list${compacta ? ' ag-compact' : ''}`}>
      {citas.map(c => {
        const sol = porId.get(c.solicitud_id)
        const esDestacada = c.id === destacada
        const min = minutosHasta(c.fecha, c.hora)
        const pasada = min < -60
        return (
          <li key={c.id} className={`ag-item${esDestacada ? ' ag-next' : ''}${pasada ? ' ag-past' : ''}`}>
            <div className="ag-time">
              <strong>{c.hora}</strong>
              {mostrarFecha && <small>{c.fecha.slice(8)}/{c.fecha.slice(5, 7)}</small>}
              {esDestacada && <span className="ag-badge">{textoRelativo(min)}</span>}
            </div>
            <div className="ag-info">
              <Link to={`/solicitudes/${c.solicitud_id}`} state={{ returnTo }}><strong>{c.candidato_nombre}</strong></Link>
              <small>{c.cargo}{c.evaluador_nombre ? ` · ${c.evaluador_nombre}` : ''}</small>
              {c.notas && <p>{c.notas}</p>}
            </div>
            <div className="ag-actions">
              {sol && <span className={`v3-status ${tono(sol.estado)}`}>{sol.estado}</span>}
              {!pasada && <a
                className="ag-gcal"
                href={urlGoogleCalendar(c)}
                target="_blank"
                rel="noopener noreferrer"
                title="Agregar a Google Calendar"
                aria-label={`Agregar cita con ${c.candidato_nombre} a Google Calendar`}
              ><IconoAgregarCalendario /></a>}
              <Link className="ag-open" to={`/solicitudes/${c.solicitud_id}`} state={{ returnTo }}>Abrir →</Link>
              {onEliminar && <button type="button" className="ag-delete" title="Eliminar cita" aria-label={`Eliminar cita con ${c.candidato_nombre}`} onClick={() => onEliminar(c.id)}>×</button>}
            </div>
          </li>
        )
      })}
    </ul>
  )
}
