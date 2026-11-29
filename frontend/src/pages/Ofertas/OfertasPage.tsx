import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ofertasApi } from '../../apiOfertas'
import { useAuth } from '../../AuthContext'
import type { Oferta } from '../../types'
import '../Extra/extra.css'
import './ofertas.css'

type Filtro = '' | 'publicadas' | 'borradores'

/** Panel: listado de ofertas laborales con publicación y despublicación. */
export default function OfertasPage() {
  const { user } = useAuth()
  const puedeEliminar = ['Administrador', 'Jefatura'].includes(user?.rol ?? '')
  const [ofertas, setOfertas] = useState<Oferta[]>([])
  const [filtro, setFiltro] = useState<Filtro>('')
  const [q, setQ] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')

  async function cargar() {
    try {
      setOfertas(await ofertasApi.listar())
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudieron cargar las ofertas')
    } finally {
      setCargando(false)
    }
  }
  useEffect(() => { void cargar() }, [])

  const visibles = useMemo(() => ofertas.filter((o) =>
    (filtro === '' || (filtro === 'publicadas' ? o.publicada : !o.publicada)) &&
    `${o.cargo} ${o.familia_cargo} ${o.ubicacion}`.toLocaleLowerCase('es').includes(q.trim().toLocaleLowerCase('es'))
  ), [ofertas, filtro, q])

  async function alternarPublicacion(o: Oferta) {
    setError(''); setMensaje('')
    try {
      await ofertasApi.publicar(o.id, !o.publicada)
      setMensaje(o.publicada ? `"${o.cargo}" ya no aparece en el portal` : `"${o.cargo}" está publicada en el portal`)
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo actualizar la oferta')
    }
  }

  async function eliminar(o: Oferta) {
    if (!confirm(`¿Eliminar la oferta "${o.cargo}"? Esta acción no se puede deshacer.`)) return
    setError(''); setMensaje('')
    try {
      await ofertasApi.eliminar(o.id)
      setMensaje('Oferta eliminada')
      await cargar()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo eliminar la oferta')
    }
  }

  const total = (f: Filtro) => ofertas.filter((o) => f === '' || (f === 'publicadas' ? o.publicada : !o.publicada)).length

  return (
    <section className="x-page">
      <header className="x-header">
        <div>
          <small>PORTAL DE EMPLEOS</small>
          <h1>Ofertas laborales</h1>
          <p>Crea, publica y despublica las ofertas que se muestran en el portal público.</p>
        </div>
        <div className="d-flex gap-2 flex-wrap">
          <a className="x-secondary of-link-btn" href="/empleos" target="_blank" rel="noreferrer">Ver portal ↗</a>
          <Link className="x-primary of-link-btn" to="/ofertas/nueva">+ Nueva oferta</Link>
        </div>
      </header>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {mensaje && <div className="alert alert-success">{mensaje}</div>}

      <article className="x-card">
        <div className="of-controls">
          <div className="of-tabs" role="group" aria-label="Filtrar por estado">
            {([['', 'Todas'], ['publicadas', 'Publicadas'], ['borradores', 'No publicadas']] as [Filtro, string][]).map(([v, t]) => (
              <button key={v} type="button" className={filtro === v ? 'active' : ''} aria-pressed={filtro === v} onClick={() => setFiltro(v)}>
                {t} <span>{total(v)}</span>
              </button>
            ))}
          </div>
          <input className="form-control of-search" aria-label="Buscar ofertas" placeholder="Buscar por cargo, categoría o ubicación" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="x-table-wrap">
          <table className="table align-middle">
            <thead><tr><th>Cargo</th><th>Categoría</th><th>Ubicación</th><th>Modalidad</th><th>Postulaciones</th><th>Estado</th><th className="text-end">Acciones</th></tr></thead>
            <tbody>
              {visibles.map((o) => (
                <tr key={o.id}>
                  <td><strong>{o.cargo}</strong><div className="of-sub">{o.cupos} {o.cupos === 1 ? 'cupo' : 'cupos'} · {o.sueldo}</div></td>
                  <td>{o.familia_cargo}</td>
                  <td>{o.ubicacion}</td>
                  <td>{o.modalidad}</td>
                  <td><Link to={`/postulaciones?oferta=${o.id}`}>{o.total_postulaciones}</Link></td>
                  <td><span className={`of-badge ${o.publicada ? 'on' : ''}`}>{o.publicada ? 'Publicada' : 'No publicada'}</span></td>
                  <td>
                    <div className="of-actions">
                      <Link className="x-secondary" to={`/ofertas/${o.id}/editar`}>Editar</Link>
                      <button type="button" className="x-secondary" onClick={() => alternarPublicacion(o)}>{o.publicada ? 'Despublicar' : 'Publicar'}</button>
                      {puedeEliminar && o.total_postulaciones === 0 && <button type="button" className="x-secondary of-danger" onClick={() => eliminar(o)}>Eliminar</button>}
                    </div>
                  </td>
                </tr>
              ))}
              {!cargando && !visibles.length && <tr><td colSpan={7} className="text-center text-muted py-4">No hay ofertas con estos filtros.</td></tr>}
              {cargando && <tr><td colSpan={7} className="text-center text-muted py-4">Cargando ofertas…</td></tr>}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  )
}
