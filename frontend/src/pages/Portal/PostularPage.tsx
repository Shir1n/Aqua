import { useEffect, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router-dom'
import { portalApi } from '../../apiOfertas'
import type { OfertaPublica } from '../../types'
import PortalLayout from './PortalLayout'

export interface DatosPostulacion {
  nombre: string
  correo: string
  telefono: string
  ciudad: string
  mensaje: string
  aceptaPrivacidad: boolean
}

const EXTENSIONES = ['.pdf', '.doc', '.docx']
const MAX_BYTES = 10 * 1024 * 1024

/** Validación del formulario (la misma regla que aplica el backend). Devuelve un error por campo. */
export function validarPostulacion(d: DatosPostulacion, cv: File | null): Partial<Record<keyof DatosPostulacion | 'cv', string>> {
  const e: Partial<Record<keyof DatosPostulacion | 'cv', string>> = {}
  if (d.nombre.trim().length < 3) e.nombre = 'Ingresa tu nombre completo'
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.correo.trim())) e.correo = 'Ingresa un correo válido'
  if (!/^[+\d\s()-]{8,20}$/.test(d.telefono.trim())) e.telefono = 'Ingresa un teléfono válido, por ejemplo +56 9 1234 5678'
  if (d.mensaje.length > 2000) e.mensaje = 'El mensaje puede tener hasta 2000 caracteres'
  if (!cv) e.cv = 'Adjunta tu CV'
  else if (!EXTENSIONES.some((ext) => cv.name.toLowerCase().endsWith(ext))) e.cv = 'El CV debe ser PDF, DOC o DOCX'
  else if (cv.size > MAX_BYTES) e.cv = 'El CV puede pesar como máximo 10 MB'
  if (!d.aceptaPrivacidad) e.aceptaPrivacidad = 'Debes aceptar el uso de tus datos para continuar'
  return e
}

const vacio: DatosPostulacion = { nombre: '', correo: '', telefono: '', ciudad: '', mensaje: '', aceptaPrivacidad: false }

/** Formulario público de postulación con CV. */
export default function PostularPage() {
  const { id } = useParams()
  const [oferta, setOferta] = useState<OfertaPublica | null>(null)
  const [datos, setDatos] = useState(vacio)
  const [cv, setCv] = useState<File | null>(null)
  const [errores, setErrores] = useState<ReturnType<typeof validarPostulacion>>({})
  const [errorEnvio, setErrorEnvio] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [confirmacion, setConfirmacion] = useState('')

  useEffect(() => {
    portalApi.obtener(Number(id)).then(setOferta).catch((e) => setErrorEnvio(e instanceof Error ? e.message : 'No se pudo cargar la oferta'))
  }, [id])

  const set = <K extends keyof DatosPostulacion>(k: K, v: DatosPostulacion[K]) => setDatos((d) => ({ ...d, [k]: v }))

  async function enviar(e: FormEvent) {
    e.preventDefault()
    const errs = validarPostulacion(datos, cv)
    setErrores(errs)
    setErrorEnvio('')
    if (Object.keys(errs).length) return
    const form = new FormData()
    form.append('nombre', datos.nombre.trim())
    form.append('correo', datos.correo.trim())
    form.append('telefono', datos.telefono.trim())
    form.append('ciudad', datos.ciudad.trim())
    form.append('mensaje', datos.mensaje.trim())
    form.append('aceptaPrivacidad', String(datos.aceptaPrivacidad))
    form.append('cv', cv as File)
    setEnviando(true)
    try {
      const r = await portalApi.postular(Number(id), form)
      setConfirmacion(r.mensaje)
    } catch (err) {
      setErrorEnvio(err instanceof Error ? err.message : 'No se pudo enviar la postulación')
    } finally {
      setEnviando(false)
    }
  }

  if (confirmacion) {
    return (
      <PortalLayout>
        <div className="pt-done" role="status">
          <div className="pt-done-mark" aria-hidden="true">✓</div>
          <h1>Postulación enviada</h1>
          <p>{confirmacion}</p>
          {oferta && <p className="pt-hint">Cargo: <strong>{oferta.cargo}</strong> · CV adjunto: <strong>{cv?.name}</strong></p>}
          <Link to="/empleos" className="pt-btn pt-btn-primary">Ver otras ofertas</Link>
        </div>
      </PortalLayout>
    )
  }

  const campo = (k: keyof DatosPostulacion | 'cv') => (errores[k] ? <span className="pt-field-error">{errores[k]}</span> : null)

  return (
    <PortalLayout>
      <Link to={oferta ? `/empleos/${oferta.id}` : '/empleos'} className="pt-back">← Volver a la oferta</Link>
      <form className="pt-form" onSubmit={enviar} noValidate>
        <span className="pt-eyebrow">POSTULACIÓN</span>
        <h1>{oferta ? oferta.cargo : 'Postular'}</h1>
        {oferta && <p className="pt-card-meta">{oferta.ubicacion} · {oferta.modalidad}</p>}

        <div className="pt-form-grid">
          <label className="pt-field">Nombre completo *
            <input value={datos.nombre} onChange={(e) => set('nombre', e.target.value)} autoComplete="name" aria-invalid={!!errores.nombre} />
            {campo('nombre')}
          </label>
          <label className="pt-field">Correo electrónico *
            <input type="email" value={datos.correo} onChange={(e) => set('correo', e.target.value)} autoComplete="email" aria-invalid={!!errores.correo} />
            {campo('correo')}
          </label>
          <label className="pt-field">Teléfono *
            <input type="tel" value={datos.telefono} onChange={(e) => set('telefono', e.target.value)} autoComplete="tel" placeholder="+56 9 1234 5678" aria-invalid={!!errores.telefono} />
            {campo('telefono')}
          </label>
          <label className="pt-field">Ciudad
            <input value={datos.ciudad} onChange={(e) => set('ciudad', e.target.value)} autoComplete="address-level2" />
          </label>
        </div>
        <label className="pt-field">¿Por qué te interesa este cargo?
          <textarea rows={4} maxLength={2000} value={datos.mensaje} onChange={(e) => set('mensaje', e.target.value)} />
          {campo('mensaje')}
        </label>
        <label className="pt-field">Currículum (PDF, DOC o DOCX, máximo 10 MB) *
          <input type="file" accept=".pdf,.doc,.docx" onChange={(e) => setCv(e.target.files?.[0] ?? null)} aria-invalid={!!errores.cv} />
          {campo('cv')}
        </label>
        <label className="pt-check">
          <input type="checkbox" checked={datos.aceptaPrivacidad} onChange={(e) => set('aceptaPrivacidad', e.target.checked)} />
          <span>Acepto que AquaChile use mis datos y mi CV solo para este proceso de selección.</span>
        </label>
        {campo('aceptaPrivacidad')}

        {errorEnvio && <div className="pt-alert" role="alert">{errorEnvio}</div>}
        <button type="submit" className="pt-btn pt-btn-primary" disabled={enviando}>{enviando ? 'Enviando…' : 'Enviar postulación'}</button>
      </form>
    </PortalLayout>
  )
}
