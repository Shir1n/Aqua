import type { EventoAgenda } from '../../api'
import { descargarIcs, urlGoogleCalendar } from '../../utils/calendarioExterno'
import { fechaLarga } from '../../utils/fechas'
import { IconoAgregarCalendario } from './ListaCitas'

interface Props {
  cita: EventoAgenda
  onCerrar: () => void
}

/** Aviso que aparece tras guardar una cita, con el acceso para pasarla al calendario personal. */
export default function AvisoCitaGuardada({ cita, onCerrar }: Props) {
  return (
    <div className="ag-saved" role="status">
      <div className="ag-saved-text">
        <strong>✓ Cita guardada</strong>
        <span>{cita.candidato_nombre} · {fechaLarga(cita.fecha)}, {cita.hora}</span>
      </div>
      <div className="ag-saved-actions">
        <a className="ag-saved-gcal" href={urlGoogleCalendar(cita)} target="_blank" rel="noopener noreferrer">
          <IconoAgregarCalendario /> Agregar a Google Calendar
        </a>
        <button type="button" className="ag-saved-ics" title="Archivo para Outlook, Apple Calendar u otros" onClick={() => descargarIcs(cita)}>
          Descargar .ics
        </button>
        <button type="button" className="ag-saved-close" aria-label="Cerrar aviso" onClick={onCerrar}>×</button>
      </div>
    </div>
  )
}
