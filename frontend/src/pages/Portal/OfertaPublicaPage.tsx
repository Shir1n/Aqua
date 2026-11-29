import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { portalApi } from '../../apiOfertas'
import type { OfertaPublica } from '../../types'
import PortalLayout, { fechaCorta, lineas } from './PortalLayout'

/** Detalle público de una oferta, con el botón para postular. */
export default function OfertaPublicaPage() {
  const { id } = useParams()
  const [oferta, setOferta] = useState<OfertaPublica | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    portalApi.obtener(Number(id)).then(setOferta).catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar la oferta'))
  }, [id])

  if (error) {
    return (
      <PortalLayout>
        <div className="pt-empty"><strong>{error}</strong><Link to="/empleos" className="pt-btn pt-btn-ghost">Ver ofertas vigentes</Link></div>
      </PortalLayout>
    )
  }
  if (!oferta) return <PortalLayout><p className="pt-count">Cargando oferta…</p></PortalLayout>

  const secciones: [string, string][] = [['Funciones principales', oferta.funciones], ['Requisitos', oferta.requisitos], ['Beneficios', oferta.beneficios]]

  return (
    <PortalLayout>
      <Link to="/empleos" className="pt-back">← Volver a las ofertas</Link>
      <div className="pt-detail">
        <article className="pt-detail-main">
          <div className="pt-card-tags">
            <span className="pt-tag">{oferta.familia_cargo}</span>
            <span className="pt-tag pt-tag-soft">{oferta.modalidad}</span>
          </div>
          <h1>{oferta.cargo}</h1>
          <p className="pt-lead">{oferta.descripcion}</p>
          {secciones.map(([titulo, texto]) => (
            <section key={titulo} className="pt-section">
              <h2>{titulo}</h2>
              <ul>{lineas(texto).map((l) => <li key={l}>{l}</li>)}</ul>
            </section>
          ))}
        </article>
        <aside className="pt-summary" aria-label="Resumen de la oferta">
          <dl>
            <div><dt>Sueldo</dt><dd>{oferta.sueldo}</dd></div>
            <div><dt>Ubicación</dt><dd>{oferta.ubicacion}</dd></div>
            <div><dt>Modalidad</dt><dd>{oferta.modalidad}</dd></div>
            <div><dt>Cupos</dt><dd>{oferta.cupos}</dd></div>
            <div><dt>Publicada</dt><dd>{fechaCorta(oferta.fecha_publicacion)}</dd></div>
          </dl>
          <Link to={`/empleos/${oferta.id}/postular`} className="pt-btn pt-btn-primary pt-btn-block">Postular a esta oferta</Link>
          <p className="pt-hint">Necesitarás tu CV en PDF, DOC o DOCX (máximo 10 MB).</p>
        </aside>
      </div>
    </PortalLayout>
  )
}
