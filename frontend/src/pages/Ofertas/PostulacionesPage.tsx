import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { ofertasApi, postulacionesApi } from '../../apiOfertas'
import type { Oferta, Postulacion } from '../../types'
import '../Extra/extra.css'
import './ofertas.css'

const ESTADOS = ['Recibida', 'En revisión', 'Derivada a evaluación', 'Descartada']
export const tonoPostulacion = (estado: string) =>
  estado === 'Derivada a evaluación' ? 'on' : estado === 'Descartada' ? 'off' : estado === 'En revisión' ? 'mid' : ''

/** Panel: postulaciones recibidas desde el portal, filtrables por oferta, estado y texto. */
export default function PostulacionesPage() {
  const [params, setParams] = useSearchParams()
  const ofertaId = params.get('oferta') ?? ''
  const [estado, setEstado] = useState('')
  const [q, setQ] = useState('')
  const [ofertas, setOfertas] = useState<Oferta[]>([])
  const [postulaciones, setPostulaciones] = useState<Postulacion[]>([])
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => { ofertasApi.listar().then(setOfertas).catch(() => {}) }, [])

  useEffect(() => {
    let vigente = true
    const t = setTimeout(() => {
      setCargando(true)
      postulacionesApi.listar({ oferta_id: ofertaId ? Number(ofertaId) : undefined, estado, q: q.trim() })
        .then((r) => { if (vigente) { setPostulaciones(r); setError('') } })
        .catch((e) => { if (vigente) setError(e instanceof Error ? e.message : 'No se pudieron cargar las postulaciones') })
        .finally(() => { if (vigente) setCargando(false) })
    }, q ? 250 : 0)
    return () => { vigente = false; clearTimeout(t) }
  }, [ofertaId, estado, q])

  return (
    <section className="x-page">
      <header className="x-header">
        <div>
          <small>PORTAL DE EMPLEOS</small>
          <h1>Postulaciones</h1>
          <p>Revisa a los postulantes, descarga su CV y deriva a evaluación psicolaboral a quienes avancen.</p>
        </div>
      </header>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      <article className="x-card">
        <div className="of-controls">
          <select className="form-select of-filter" aria-label="Filtrar por oferta" value={ofertaId} onChange={(e) => setParams(e.target.value ? { oferta: e.target.value } : {})}>
            <option value="">Todas las ofertas</option>
            {ofertas.map((o) => <option key={o.id} value={o.id}>{o.cargo}</option>)}
          </select>
          <select className="form-select of-filter" aria-label="Filtrar por estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
            <option value="">Todos los estados</option>
            {ESTADOS.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <input className="form-control of-search" aria-label="Buscar postulaciones" placeholder="Buscar por nombre, correo o cargo" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <div className="x-table-wrap">
          <table className="table align-middle">
            <thead><tr><th>#</th><th>Postulante</th><th>Oferta</th><th>Fecha</th><th>Estado</th><th className="text-end">Detalle</th></tr></thead>
            <tbody>
              {postulaciones.map((p) => (
                <tr key={p.id}>
                  <td>#{p.id}</td>
                  <td><strong>{p.nombre}</strong><div className="of-sub">{p.correo}</div></td>
                  <td>{p.oferta_cargo}<div className="of-sub">{p.oferta_ubicacion}</div></td>
                  <td>{p.creado_en.slice(0, 10).split('-').reverse().join('-')}</td>
                  <td><span className={`of-badge ${tonoPostulacion(p.estado)}`}>{p.estado}</span></td>
                  <td className="text-end"><Link className="x-secondary" to={`/postulaciones/${p.id}`} aria-label={`Ver postulación de ${p.nombre}`}>Abrir</Link></td>
                </tr>
              ))}
              {!cargando && !postulaciones.length && <tr><td colSpan={6} className="text-center text-muted py-4">No hay postulaciones con estos filtros.</td></tr>}
              {cargando && <tr><td colSpan={6} className="text-center text-muted py-4">Cargando postulaciones…</td></tr>}
            </tbody>
          </table>
        </div>
      </article>
    </section>
  )
}
