import { Link } from 'react-router-dom'
import type { EventoAgenda } from '../../api'
import { celdasMes, fechaLarga, isoLocal } from '../../utils/fechas'

interface Props {
  mes: string
  citas: EventoAgenda[]
  seleccionada?: string
  onSeleccionar: (fecha: string) => void
  returnTo?: string
}

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
/** Citas visibles por día; el resto se resume en "+N más" (al tocar el día se ven todas). */
const MAX_POR_DIA = 2

export default function CalendarioMes({ mes, citas, seleccionada, onSeleccionar, returnTo = '/' }: Props) {
  const hoy = isoLocal()
  const porDia = new Map<string, EventoAgenda[]>()
  for (const c of citas) porDia.set(c.fecha, [...(porDia.get(c.fecha) ?? []), c])

  return (
    <div className="x-calendar">
      {DIAS.map(d => <strong key={d}>{d}</strong>)}
      {celdasMes(mes).map((fecha, i) => {
        if (!fecha) return <div key={i} className="x-day x-day-empty" />
        const delDia = porDia.get(fecha) ?? []
        const clases = ['x-day', 'x-day-interactive']
        if (fecha === seleccionada) clases.push('x-day-selected')
        if (fecha === hoy) clases.push('ag-today')
        if (delDia.length) clases.push('ag-has')
        const dia = Number(fecha.slice(8))
        const resto = delDia.length - MAX_POR_DIA
        return (
          <div key={fecha} className={clases.join(' ')} onClick={() => onSeleccionar(fecha)}>
            <button
              type="button"
              className="x-day-number"
              aria-label={`${fechaLarga(fecha)}${delDia.length ? `, ${delDia.length} ${delDia.length === 1 ? 'cita' : 'citas'}` : ''}`}
              aria-pressed={fecha === seleccionada}
              onClick={e => { e.stopPropagation(); onSeleccionar(fecha) }}
            >{dia}</button>
            {delDia.slice(0, MAX_POR_DIA).map(c => (
              <Link key={c.id} title={`${c.hora} · ${c.candidato_nombre}`} to={`/solicitudes/${c.solicitud_id}`} state={{ returnTo }} onClick={e => e.stopPropagation()}>
                <b>{c.hora}</b> {c.candidato_nombre}
              </Link>
            ))}
            {resto > 0 && <span className="ag-more">+{resto} más</span>}
          </div>
        )
      })}
    </div>
  )
}
