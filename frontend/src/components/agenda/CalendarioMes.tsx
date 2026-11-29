import { Link } from 'react-router-dom'
import type { EventoAgenda } from '../../api'
import { celdasMes, fechaLarga, isoLocal } from '../../utils/fechas'

interface Props {
  mes: string
  citas: EventoAgenda[]
  seleccionada?: string
  onSeleccionar: (fecha: string) => void
  /** Versión compacta: muestra puntos en vez del detalle de cada cita. */
  compacto?: boolean
  returnTo?: string
}

const DIAS = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom']
const DIAS_CORTOS = ['L', 'M', 'M', 'J', 'V', 'S', 'D']

export default function CalendarioMes({ mes, citas, seleccionada, onSeleccionar, compacto = false, returnTo = '/agenda' }: Props) {
  const hoy = isoLocal()
  const porDia = new Map<string, EventoAgenda[]>()
  for (const c of citas) porDia.set(c.fecha, [...(porDia.get(c.fecha) ?? []), c])

  return (
    <div className={`x-calendar${compacto ? ' ag-mini' : ''}`}>
      {(compacto ? DIAS_CORTOS : DIAS).map((d, i) => <strong key={i}>{d}</strong>)}
      {celdasMes(mes).map((fecha, i) => {
        if (!fecha) return <div key={i} className="x-day x-day-empty" />
        const delDia = porDia.get(fecha) ?? []
        const clases = ['x-day', 'x-day-interactive']
        if (fecha === seleccionada) clases.push('x-day-selected')
        if (fecha === hoy) clases.push('ag-today')
        const dia = Number(fecha.slice(8))
        return (
          <div key={fecha} className={clases.join(' ')} onClick={() => onSeleccionar(fecha)}>
            <button
              type="button"
              className="x-day-number"
              aria-label={`${fechaLarga(fecha)}${delDia.length ? `, ${delDia.length} ${delDia.length === 1 ? 'cita' : 'citas'}` : ''}`}
              aria-pressed={fecha === seleccionada}
              onClick={e => { e.stopPropagation(); onSeleccionar(fecha) }}
            >{dia}</button>
            {compacto
              ? delDia.length > 0 && <span className="ag-dots" aria-hidden="true">{delDia.slice(0, 3).map(c => <i key={c.id} />)}</span>
              : delDia.map(c => (
                <Link key={c.id} title={`${c.candidato_nombre} · ${c.hora}`} to={`/solicitudes/${c.solicitud_id}`} state={{ returnTo }} onClick={e => e.stopPropagation()}>
                  {c.hora} {c.candidato_nombre}
                </Link>
              ))}
          </div>
        )
      })}
    </div>
  )
}
