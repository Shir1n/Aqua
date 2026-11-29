import { useEffect, useMemo, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { api } from '../../api'
import { useAuth } from '../../AuthContext'
import type { Dashboard as DashboardData } from '../../types'
import { useAgenda } from '../../components/agenda/useAgenda'
import CalendarioMes from '../../components/agenda/CalendarioMes'
import ListaCitas from '../../components/agenda/ListaCitas'
import FormAgendarCita from '../../components/agenda/FormAgendarCita'
import AvisoCitaGuardada from '../../components/agenda/AvisoCitaGuardada'
import { desdeIso, diasSemana, fechaLarga, isoLocal, mesLocal, minutosHasta, nombreMes, sumarDias, sumarMeses } from '../../utils/fechas'
import './dashboard.css'
import './dashboard-atmosphere.css'
import './dashboard-reference.css'
import './inicio.css'
import '../../styles/sigma-v3.css'
import '../Extra/extra.css'
import '../../components/agenda/agenda.css'

type Vista = 'dia' | 'semana' | 'mes'

function saludo(h = new Date().getHours()) {
  return h < 12 ? 'Buenos días' : h < 20 ? 'Buenas tardes' : 'Buenas noches'
}
const capitalizar = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

export default function Dashboard() {
  const { user } = useAuth()
  const { citas, solicitudes, cargando, error, crear, eliminar, ultimaCreada, cerrarAviso } = useAgenda()
  const quitarCita = (id: number) => void eliminar(id)
  const [resumen, setResumen] = useState<DashboardData | null>(null)
  const [vista, setVista] = useState<Vista>('dia')
  const hoy = isoLocal()
  const [fecha, setFecha] = useState(hoy)
  const [mesMini, setMesMini] = useState(mesLocal())
  const [soloMias, setSoloMias] = useState(false)
  const [mostrarForm, setMostrarForm] = useState(false)
  const [fechaForm, setFechaForm] = useState(hoy)

  useEffect(() => { api.getDashboard().then(setResumen).catch(() => setResumen(null)) }, [])

  // Al abrir el formulario, llevarlo a la vista (en pantallas angostas queda al final de la página).
  const formRef = useRef<HTMLElement>(null)
  const [aperturasForm, setAperturasForm] = useState(0)
  useEffect(() => {
    if (!aperturasForm || !formRef.current) return
    formRef.current.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
    formRef.current.querySelector('select')?.focus({ preventScroll: true })
  }, [aperturasForm])

  // Administración y jefatura ven todas las citas; pueden filtrar las propias.
  const veTodo = user?.rol === 'Administrador' || user?.rol === 'Jefatura'
  const visibles = useMemo(
    () => (veTodo && soloMias ? citas.filter(c => c.evaluador_id === user?.id) : citas),
    [citas, veTodo, soloMias, user?.id],
  )
  const citasHoy = visibles.filter(c => c.fecha === hoy)
  const citasDia = visibles.filter(c => c.fecha === fecha)
  const siguientes = visibles.filter(c => c.fecha > fecha).slice(0, 3)
  const proxima = fecha === hoy ? citasDia.find(c => minutosHasta(c.fecha, c.hora) >= -15) : undefined

  const solicitudesConCita = new Set(citas.filter(c => c.fecha >= hoy).map(c => c.solicitud_id))
  const mias = user?.rol === 'Evaluador' ? solicitudes.filter(s => s.responsable_id === user.id) : solicitudes
  const sinCita = mias.filter(s => s.estado !== 'Finalizada' && s.responsable_id && !solicitudesConCita.has(s.id))
  const sinAsignar = user?.rol === 'Evaluador' ? [] : solicitudes.filter(s => s.estado !== 'Finalizada' && !s.responsable_id)

  function irADia(f: string) {
    setFecha(f)
    setMesMini(f.slice(0, 7))
    setVista('dia')
  }
  function abrirFormulario(f = fecha) {
    setFechaForm(f < hoy ? hoy : f)
    setMostrarForm(true)
    setAperturasForm(n => n + 1)
  }
  function moverFecha(paso: number) {
    const nueva = vista === 'mes'
      ? `${sumarMeses(fecha.slice(0, 7), paso)}-01`
      : sumarDias(fecha, vista === 'semana' ? paso * 7 : paso)
    setFecha(nueva)
    setMesMini(nueva.slice(0, 7))
  }

  if (cargando) return <div className="v3-loading">Cargando tu agenda…</div>

  const tituloPeriodo = vista === 'dia'
    ? (fecha === hoy ? 'Hoy' : capitalizar(fechaLarga(fecha)))
    : vista === 'semana'
      ? `Semana del ${desdeIso(diasSemana(fecha)[0]).toLocaleDateString('es-CL', { day: 'numeric', month: 'long' })}`
      : nombreMes(fecha.slice(0, 7))

  return <section className="v3 v3-dashboard v44-reference in-page">
    <div className="v3-page-head">
      <div>
        <div className="v3-overline"><span className="v3-live-dot" /> MI AGENDA</div>
        <h1>{saludo()}{user?.nombre ? `, ${user.nombre.split(' ')[0]}` : ''}</h1>
        <p>{capitalizar(fechaLarga(hoy))} · {citasHoy.length
          ? <>Hoy tienes <strong>{citasHoy.length} {citasHoy.length === 1 ? 'cita' : 'citas'}</strong></>
          : 'Hoy no tienes citas agendadas'}</p>
      </div>
      <div className="v3-head-actions">
        <button type="button" className="v3-btn v3-btn-ghost" onClick={() => abrirFormulario()}>+ Agendar cita</button>
        <Link className="v3-btn v3-btn-primary" to="/solicitudes/nueva">+ Nueva solicitud</Link>
      </div>
    </div>

    {error && <div className="alert alert-danger">{error}</div>}
    {ultimaCreada && <AvisoCitaGuardada cita={ultimaCreada} onCerrar={cerrarAviso} />}

    <div className="in-layout">
      <div className="in-col">
      <article className="v44-card in-main">
        <header className="in-main-head">
          <div className="in-period">
            <button type="button" aria-label="Anterior" onClick={() => moverFecha(-1)}>‹</button>
            <h2>{tituloPeriodo}</h2>
            <button type="button" aria-label="Siguiente" onClick={() => moverFecha(1)}>›</button>
            {fecha !== hoy && <button type="button" className="in-today" onClick={() => irADia(hoy)}>Hoy</button>}
          </div>
          <div className="in-tabs" role="tablist" aria-label="Vista de la agenda">
            {([['dia', 'Día'], ['semana', 'Semana'], ['mes', 'Mes']] as const).map(([v, label]) =>
              <button key={v} type="button" role="tab" aria-selected={vista === v} className={vista === v ? 'active' : ''} onClick={() => setVista(v)}>{label}</button>)}
          </div>
        </header>
        {veTodo && <label className="in-filter"><input type="checkbox" checked={soloMias} onChange={e => setSoloMias(e.target.checked)} /> Solo mis citas</label>}

        {vista === 'dia' && <ListaCitas
          onEliminar={quitarCita}
          citas={citasDia}
          solicitudes={solicitudes}
          destacada={proxima?.id}
          vacio={<>No hay citas {fecha === hoy ? 'para hoy' : 'este día'}. <button type="button" className="in-link" onClick={() => abrirFormulario()}>Agendar una →</button></>}
        />}
        {vista === 'dia' && siguientes.length > 0 && <section className="in-upcoming">
          <h3>Próximas citas</h3>
          <ListaCitas citas={siguientes} solicitudes={solicitudes} mostrarFecha onEliminar={quitarCita} />
          <button type="button" className="in-link" onClick={() => setVista('semana')}>Ver la semana →</button>
        </section>}

        {vista === 'semana' && <div className="in-week">
          {diasSemana(fecha).map(d => {
            const delDia = visibles.filter(c => c.fecha === d)
            return <section key={d} className={d === hoy ? 'in-week-today' : ''}>
              <h3><button type="button" className="in-link" onClick={() => irADia(d)}>{capitalizar(fechaLarga(d))}</button>{d === hoy && <span>Hoy</span>}</h3>
              {delDia.length ? <ListaCitas citas={delDia} solicitudes={solicitudes} onEliminar={quitarCita} /> : <p className="in-week-empty">Sin citas</p>}
            </section>
          })}
        </div>}

        {vista === 'mes' && <CalendarioMes mes={fecha.slice(0, 7)} citas={visibles} seleccionada={fecha} onSeleccionar={irADia} returnTo="/" />}
      </article>

      <div className="in-bottom">
        <article className="v44-card">
          <h2 className="in-card-title">Necesita tu atención</h2>
          {sinAsignar.length > 0 && <div className="in-attention">
            <p><strong>{sinAsignar.length}</strong> {sinAsignar.length === 1 ? 'solicitud sin responsable' : 'solicitudes sin responsable'}</p>
            {sinAsignar.slice(0, 3).map(s => <Link key={s.id} to={`/solicitudes/${s.id}`} state={{ returnTo: '/' }}>#{s.id} · {s.candidato_nombre}<span>→</span></Link>)}
          </div>}
          <div className="in-attention">
            <p><strong>{sinCita.length}</strong> {sinCita.length === 1 ? 'solicitud activa sin cita agendada' : 'solicitudes activas sin cita agendada'}</p>
            {sinCita.slice(0, 4).map(s => <Link key={s.id} to={`/solicitudes/${s.id}`} state={{ returnTo: '/' }}>#{s.id} · {s.candidato_nombre}<span>→</span></Link>)}
          </div>
          {!sinAsignar.length && !sinCita.length && <div className="v3-all-clear">✓ Todo al día.</div>}
        </article>

        {resumen && <article className="v44-card">
          <h2 className="in-card-title">Resumen de solicitudes</h2>
          <div className="in-counters">
            <Link to="/solicitudes" className="in-pending"><b>{resumen.pendientes}</b><span>Pendientes</span></Link>
            <Link to="/solicitudes" className="in-progress"><b>{resumen.enProceso}</b><span>En proceso</span></Link>
            <Link to="/solicitudes" className="in-done"><b>{resumen.finalizadas}</b><span>Finalizadas</span></Link>
          </div>
          <Link to="/estadisticas" className="in-more">Ver estadísticas →</Link>
        </article>}
      </div>
      </div>

      <aside className={`in-aside${mostrarForm ? "" : " in-aside-sticky"}`}>
        {mostrarForm && <article className="v44-card in-form-card" ref={formRef}>
          <h2 className="in-card-title">Agendar cita</h2>
          <FormAgendarCita
            solicitudes={solicitudes}
            fecha={fechaForm}
            onFechaChange={setFechaForm}
            onGuardar={async body => { await crear(body); setMostrarForm(false); irADia(body.fecha) }}
            onCancelar={() => setMostrarForm(false)}
          />
        </article>}

        <article className="v44-card">
          <div className="ag-month-nav">
            <button type="button" aria-label="Mes anterior" onClick={() => setMesMini(sumarMeses(mesMini, -1))}>‹</button>
            <strong>{nombreMes(mesMini)}</strong>
            <button type="button" aria-label="Mes siguiente" onClick={() => setMesMini(sumarMeses(mesMini, 1))}>›</button>
          </div>
          <CalendarioMes compacto mes={mesMini} citas={visibles} seleccionada={fecha} onSeleccionar={irADia} />
          <button type="button" className="in-more in-link" onClick={() => { setFecha(fecha.startsWith(mesMini) ? fecha : `${mesMini}-01`); setVista('mes') }}>Ver mes completo →</button>
        </article>

      </aside>
    </div>
  </section>
}
