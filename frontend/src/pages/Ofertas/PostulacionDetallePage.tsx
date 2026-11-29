import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { api } from '../../api'
import { postulacionesApi } from '../../apiOfertas'
import type { Postulacion, Usuario } from '../../types'
import { tonoPostulacion } from './PostulacionesPage'
import '../Extra/extra.css'
import './ofertas.css'

/** Panel: detalle de una postulación, descarga del CV, cambio de estado y derivación a evaluación. */
export default function PostulacionDetallePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [p, setP] = useState<Postulacion | null>(null)
  const [evaluadores, setEvaluadores] = useState<Usuario[]>([])
  const [responsable, setResponsable] = useState('')
  const [error, setError] = useState('')
  const [mensaje, setMensaje] = useState('')
  const [trabajando, setTrabajando] = useState(false)

  async function cargar() {
    try { setP(await postulacionesApi.obtener(Number(id))) } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo cargar la postulación') }
  }
  useEffect(() => { void cargar() }, [id])
  useEffect(() => { api.getUsuarios().then((us) => setEvaluadores(us.filter((u) => u.rol === 'Evaluador'))).catch(() => {}) }, [])

  async function accion(fn: () => Promise<unknown>, ok: string) {
    setError(''); setMensaje(''); setTrabajando(true)
    try { await fn(); setMensaje(ok); await cargar() } catch (e) { setError(e instanceof Error ? e.message : 'No se pudo completar la acción') } finally { setTrabajando(false) }
  }

  async function derivar() {
    if (!p) return
    setError(''); setMensaje(''); setTrabajando(true)
    try {
      const r = await postulacionesApi.derivar(p.id, responsable ? Number(responsable) : null)
      navigate(`/solicitudes/${r.solicitudId}`)
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo derivar la postulación')
      setTrabajando(false)
    }
  }

  if (!p) return <section className="x-page">{error ? <div className="alert alert-danger">{error}</div> : <p className="text-muted">Cargando postulación…</p>}</section>
  const cv = p.documentos?.find((d) => d.tipo === 'cv')
  const cerrada = p.estado === 'Derivada a evaluación' || p.estado === 'Descartada'

  return (
    <section className="x-page">
      <header className="x-header">
        <div>
          <small>POSTULACIÓN #{p.id}</small>
          <h1>{p.nombre} <span className={`of-badge ${tonoPostulacion(p.estado)}`}>{p.estado}</span></h1>
          <p>Postula a <strong>{p.oferta_cargo}</strong> · {p.oferta_ubicacion} · {p.oferta_modalidad}</p>
        </div>
        <Link to="/postulaciones" className="x-secondary of-link-btn">Volver</Link>
      </header>
      {error && <div className="alert alert-danger" role="alert">{error}</div>}
      {mensaje && <div className="alert alert-success">{mensaje}</div>}

      <div className="x-columns">
        <article className="x-card">
          <h2>Datos del postulante</h2>
          <dl className="of-dl">
            <dt>Correo</dt><dd>{p.correo}</dd>
            <dt>Teléfono</dt><dd>{p.telefono || '—'}</dd>
            <dt>Ciudad</dt><dd>{p.ciudad || '—'}</dd>
            <dt>Fecha</dt><dd>{new Date(p.creado_en).toLocaleString('es-CL')}</dd>
            <dt>Carpeta</dt><dd className="of-mono">{p.carpeta || '—'}</dd>
          </dl>
          <h2 className="x-subhead">Mensaje</h2>
          <p className="of-mensaje">{p.mensaje || 'El postulante no dejó un mensaje.'}</p>
          <h2 className="x-subhead">Currículum</h2>
          {cv ? (
            <button type="button" className="x-primary" onClick={() => accion(() => postulacionesApi.descargarCv(p.id, cv.nombre), 'CV descargado')}>Descargar {cv.nombre}</button>
          ) : <p className="text-muted">Sin CV adjunto.</p>}
        </article>

        <article className="x-card">
          <h2>Gestión</h2>
          {p.solicitud_id ? (
            <p>Derivada a evaluación: <Link to={`/solicitudes/${p.solicitud_id}`}>ver solicitud #{p.solicitud_id}</Link></p>
          ) : (
            <>
              <div className="d-flex gap-2 flex-wrap mb-3">
                {p.estado !== 'En revisión' && !cerrada && <button type="button" className="x-secondary" disabled={trabajando} onClick={() => accion(() => postulacionesApi.cambiarEstado(p.id, 'En revisión'), 'Postulación en revisión')}>Marcar en revisión</button>}
                {p.estado !== 'Descartada' && <button type="button" className="x-secondary of-danger" disabled={trabajando} onClick={() => accion(() => postulacionesApi.cambiarEstado(p.id, 'Descartada'), 'Postulación descartada')}>Descartar</button>}
                {p.estado === 'Descartada' && <button type="button" className="x-secondary" disabled={trabajando} onClick={() => accion(() => postulacionesApi.cambiarEstado(p.id, 'Recibida'), 'Postulación reabierta')}>Reabrir</button>}
              </div>
              {p.estado !== 'Descartada' && (
                <div className="of-derivar">
                  <h3>Derivar a evaluación psicolaboral</h3>
                  <p>Crea la solicitud con su carpeta, el CV y las plantillas de informe y pauta de la familia del cargo.</p>
                  <label className="form-label" htmlFor="of-responsable">Evaluador responsable</label>
                  <select id="of-responsable" className="form-select mb-2" value={responsable} onChange={(e) => setResponsable(e.target.value)}>
                    <option value="">Asignar más tarde</option>
                    {evaluadores.map((u) => <option key={u.id} value={u.id}>{u.nombre}</option>)}
                  </select>
                  <button type="button" className="x-primary" disabled={trabajando} onClick={derivar}>Derivar a evaluación</button>
                </div>
              )}
            </>
          )}
        </article>
      </div>
    </section>
  )
}
