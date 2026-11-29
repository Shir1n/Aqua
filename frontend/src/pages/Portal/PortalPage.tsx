import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { MODALIDADES, portalApi } from '../../apiOfertas'
import { FAMILIAS } from '../../catalogs'
import type { OfertaPublica } from '../../types'
import PortalLayout, { fechaCorta } from './PortalLayout'

/** Portal público: ofertas publicadas con búsqueda y filtros por familia y modalidad. */
export default function PortalPage() {
  const [ofertas, setOfertas] = useState<OfertaPublica[]>([])
  const [q, setQ] = useState('')
  const [familia, setFamilia] = useState('')
  const [modalidad, setModalidad] = useState('')
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    // Pequeña espera al escribir para no consultar en cada tecla.
    const t = setTimeout(async () => {
      setCargando(true)
      try {
        const r = await portalApi.listar({ q: q.trim(), familia, modalidad })
        if (vigente) { setOfertas(r); setError('') }
      } catch (e) {
        if (vigente) setError(e instanceof Error ? e.message : 'No se pudieron cargar las ofertas')
      } finally {
        if (vigente) setCargando(false)
      }
    }, q ? 250 : 0)
    return () => { vigente = false; clearTimeout(t) }
  }, [q, familia, modalidad])

  const hayFiltros = q || familia || modalidad

  return (
    <PortalLayout>
      <section className="pt-hero">
        <span className="pt-eyebrow">OPORTUNIDADES LABORALES</span>
        <h1>Trabaja en AquaChile</h1>
        <p>Conoce nuestras ofertas vigentes y postula en minutos. Solo necesitas tus datos de contacto y tu CV.</p>
      </section>

      <section className="pt-filters" aria-label="Buscar y filtrar ofertas">
        <label className="pt-search">
          <span aria-hidden="true">⌕</span>
          <input type="search" aria-label="Buscar ofertas" placeholder="Busca por cargo, ciudad o palabra clave" value={q} onChange={(e) => setQ(e.target.value)} />
        </label>
        <select aria-label="Filtrar por categoría" value={familia} onChange={(e) => setFamilia(e.target.value)}>
          <option value="">Todas las categorías</option>
          {FAMILIAS.map((f) => <option key={f} value={f}>{f}</option>)}
        </select>
        <select aria-label="Filtrar por modalidad" value={modalidad} onChange={(e) => setModalidad(e.target.value)}>
          <option value="">Todas las modalidades</option>
          {MODALIDADES.map((m) => <option key={m} value={m}>{m}</option>)}
        </select>
      </section>

      {error && <div className="pt-alert" role="alert">{error}</div>}

      <p className="pt-count" aria-live="polite">
        {cargando ? 'Buscando ofertas…' : `${ofertas.length} ${ofertas.length === 1 ? 'oferta disponible' : 'ofertas disponibles'}`}
      </p>

      <section className="pt-grid">
        {ofertas.map((o) => (
          <article key={o.id} className="pt-card">
            <div className="pt-card-tags">
              <span className="pt-tag">{o.familia_cargo}</span>
              <span className="pt-tag pt-tag-soft">{o.modalidad}</span>
            </div>
            <h2>{o.cargo}</h2>
            <p className="pt-card-meta">{o.ubicacion} · {o.cupos} {o.cupos === 1 ? 'cupo' : 'cupos'}</p>
            <p className="pt-card-desc">{o.descripcion}</p>
            <div className="pt-card-foot">
              <span>Publicada el {fechaCorta(o.fecha_publicacion)}</span>
              <Link to={`/empleos/${o.id}`} className="pt-btn pt-btn-ghost" aria-label={`Ver detalle de ${o.cargo}`}>Ver detalle</Link>
            </div>
          </article>
        ))}
      </section>

      {!cargando && !error && !ofertas.length && (
        <div className="pt-empty">
          <strong>No encontramos ofertas con esos filtros</strong>
          {hayFiltros && <button type="button" className="pt-btn pt-btn-ghost" onClick={() => { setQ(''); setFamilia(''); setModalidad('') }}>Ver todas las ofertas</button>}
        </div>
      )}
    </PortalLayout>
  )
}
