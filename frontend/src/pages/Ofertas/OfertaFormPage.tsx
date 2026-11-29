import { useEffect, useState, type FormEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { MODALIDADES, ofertasApi, type OfertaInput } from '../../apiOfertas'
import { FAMILIAS } from '../../catalogs'
import '../Extra/extra.css'
import './ofertas.css'

const vacia: OfertaInput = {
  cargo: '', familiaCargo: '', ubicacion: '', modalidad: 'Presencial', cupos: 1,
  descripcion: '', funciones: '', requisitos: '', beneficios: '', sueldo: '',
}

/** Mismas reglas que el backend; devuelve el primer error o ''. */
export function validarOferta(o: OfertaInput): string {
  const largo = (v: string, min: number, max: number) => v.trim().length >= min && v.trim().length <= max
  if (!largo(o.cargo, 3, 120)) return 'El cargo debe tener entre 3 y 120 caracteres'
  if (!FAMILIAS.includes(o.familiaCargo)) return 'Selecciona la categoría (familia de cargo)'
  if (!largo(o.ubicacion, 2, 120)) return 'Indica la ubicación del cargo'
  if (!(MODALIDADES as readonly string[]).includes(o.modalidad)) return 'Selecciona la modalidad'
  if (!Number.isInteger(o.cupos) || o.cupos < 1 || o.cupos > 100) return 'Los cupos deben ser un número entero entre 1 y 100'
  if (!largo(o.descripcion, 10, 3000)) return 'La descripción debe tener al menos 10 caracteres'
  if (!largo(o.funciones, 3, 3000)) return 'Completa las funciones principales'
  if (!largo(o.requisitos, 3, 3000)) return 'Completa los requisitos'
  if (!largo(o.beneficios, 3, 3000)) return 'Completa los beneficios'
  if (!largo(o.sueldo, 2, 120)) return 'Indica el sueldo o rango salarial'
  return ''
}

/** Panel: crear o editar una oferta laboral. */
export default function OfertaFormPage() {
  const { id } = useParams()
  const editando = Boolean(id)
  const navigate = useNavigate()
  const [form, setForm] = useState<OfertaInput>(vacia)
  const [error, setError] = useState('')
  const [guardando, setGuardando] = useState(false)

  useEffect(() => {
    if (!id) return
    ofertasApi.obtener(Number(id)).then((o) => setForm({
      cargo: o.cargo, familiaCargo: o.familia_cargo, ubicacion: o.ubicacion, modalidad: o.modalidad, cupos: o.cupos,
      descripcion: o.descripcion, funciones: o.funciones, requisitos: o.requisitos, beneficios: o.beneficios, sueldo: o.sueldo,
    })).catch((e) => setError(e instanceof Error ? e.message : 'No se pudo cargar la oferta'))
  }, [id])

  const set = <K extends keyof OfertaInput>(k: K, v: OfertaInput[K]) => setForm((f) => ({ ...f, [k]: v }))

  async function guardar(e: FormEvent, publicar = false) {
    e.preventDefault()
    const msg = validarOferta(form)
    setError(msg)
    if (msg) return
    setGuardando(true)
    try {
      if (editando) await ofertasApi.actualizar(Number(id), form)
      else await ofertasApi.crear({ ...form, publicada: publicar })
      navigate('/ofertas')
    } catch (err) {
      setError(err instanceof Error ? err.message : 'No se pudo guardar la oferta')
    } finally {
      setGuardando(false)
    }
  }

  const area = (k: 'descripcion' | 'funciones' | 'requisitos' | 'beneficios', etiqueta: string, ayuda: string) => (
    <div className="mb-3">
      <label className="form-label" htmlFor={`of-${k}`}>{etiqueta} *</label>
      <textarea id={`of-${k}`} className="form-control" rows={k === 'descripcion' ? 3 : 4} value={form[k]} onChange={(e) => set(k, e.target.value)} />
      <div className="form-text">{ayuda}</div>
    </div>
  )

  return (
    <section className="x-page">
      <header className="x-header">
        <div>
          <small>PORTAL DE EMPLEOS</small>
          <h1>{editando ? 'Editar oferta' : 'Nueva oferta'}</h1>
          <p>{editando ? 'Los cambios se ven en el portal de inmediato si la oferta está publicada.' : 'Guárdala como borrador o publícala directamente en el portal.'}</p>
        </div>
      </header>
      <form className="x-card of-form" onSubmit={(e) => guardar(e, false)} noValidate>
        {error && <div className="alert alert-danger" role="alert">{error}</div>}
        <div className="row">
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="of-cargo">Cargo *</label>
            <input id="of-cargo" className="form-control" value={form.cargo} onChange={(e) => set('cargo', e.target.value)} />
          </div>
          <div className="col-md-6 mb-3">
            <label className="form-label" htmlFor="of-familia">Categoría / familia de cargo *</label>
            <select id="of-familia" className="form-select" value={form.familiaCargo} onChange={(e) => set('familiaCargo', e.target.value)}>
              <option value="">Selecciona una categoría</option>
              {FAMILIAS.map((f) => <option key={f} value={f}>{f}</option>)}
            </select>
          </div>
          <div className="col-md-4 mb-3">
            <label className="form-label" htmlFor="of-ubicacion">Ubicación *</label>
            <input id="of-ubicacion" className="form-control" value={form.ubicacion} onChange={(e) => set('ubicacion', e.target.value)} />
          </div>
          <div className="col-md-4 mb-3">
            <label className="form-label" htmlFor="of-modalidad">Modalidad *</label>
            <select id="of-modalidad" className="form-select" value={form.modalidad} onChange={(e) => set('modalidad', e.target.value)}>
              {MODALIDADES.map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </div>
          <div className="col-md-4 mb-3">
            <label className="form-label" htmlFor="of-cupos">Cupos *</label>
            <input id="of-cupos" className="form-control" type="number" min={1} max={100} value={form.cupos} onChange={(e) => set('cupos', Number(e.target.value))} />
          </div>
          <div className="col-md-12 mb-3">
            <label className="form-label" htmlFor="of-sueldo">Sueldo o rango salarial *</label>
            <input id="of-sueldo" className="form-control" placeholder="Ej. $900.000 – $1.100.000 líquidos" value={form.sueldo} onChange={(e) => set('sueldo', e.target.value)} />
          </div>
        </div>
        {area('descripcion', 'Descripción', 'Resumen del cargo que verá el postulante.')}
        {area('funciones', 'Funciones principales', 'Una función por línea.')}
        {area('requisitos', 'Requisitos', 'Un requisito por línea.')}
        {area('beneficios', 'Beneficios', 'Un beneficio por línea.')}
        <div className="d-flex gap-2 flex-wrap">
          <button type="submit" className="x-primary" disabled={guardando}>{editando ? 'Guardar cambios' : 'Guardar como borrador'}</button>
          {!editando && <button type="button" className="x-primary of-publish" disabled={guardando} onClick={(e) => guardar(e as unknown as FormEvent, true)}>Guardar y publicar</button>}
          <Link to="/ofertas" className="x-secondary of-link-btn">Cancelar</Link>
        </div>
      </form>
    </section>
  )
}
