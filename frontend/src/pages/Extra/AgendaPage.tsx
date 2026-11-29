import { useState } from 'react'
import { useAgenda } from '../../components/agenda/useAgenda'
import CalendarioMes from '../../components/agenda/CalendarioMes'
import FormAgendarCita from '../../components/agenda/FormAgendarCita'
import AvisoCitaGuardada from '../../components/agenda/AvisoCitaGuardada'
import ListaCitas from '../../components/agenda/ListaCitas'
import { isoLocal, mesLocal, nombreMes } from '../../utils/fechas'
import './extra.css'
import '../../components/agenda/agenda.css'

export default function AgendaPage() {
  const { citas, solicitudes, error, crear, eliminar, ultimaCreada, cerrarAviso } = useAgenda()
  const [mes, setMes] = useState(mesLocal())
  const [fecha, setFecha] = useState('')
  const hoy = isoLocal()
  const proximas = citas.filter(c => c.fecha >= hoy).slice(0, 8)

  function elegirDia(f: string) {
    setFecha(f)
    document.getElementById('sigma-agenda-form')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }

  return <section className="x-page">
    <header className="x-header">
      <div><small>PLANIFICACIÓN</small><h1>Calendario de evaluaciones</h1><p>Organiza las entrevistas y fechas de seguimiento.</p></div>
      <input type="month" aria-label="Mes" value={mes} onChange={e => e.target.value && setMes(e.target.value)} />
    </header>
    {error && <div className="alert alert-danger">{error}</div>}
    <div className="x-columns">
      <div className="x-card">
        <h2>{nombreMes(mes)}</h2>
        <CalendarioMes mes={mes} citas={citas} seleccionada={fecha} onSeleccionar={elegirDia} returnTo="/agenda" />
      </div>
      <aside className="x-card" id="sigma-agenda-form">
        <h2>Agendar evaluación</h2>
        {ultimaCreada && <AvisoCitaGuardada cita={ultimaCreada} onCerrar={cerrarAviso} />}
        <FormAgendarCita solicitudes={solicitudes} fecha={fecha} onFechaChange={setFecha} onGuardar={async body => { await crear(body); setFecha('') }} />
        <h2 className="x-subhead">Próximas citas</h2>
        <ListaCitas citas={proximas} solicitudes={solicitudes} mostrarFecha compacta onEliminar={id => void eliminar(id)} returnTo="/agenda" vacio="No hay citas próximas." />
      </aside>
    </div>
  </section>
}
