import { useEffect, useState } from 'react'
import { iaApi, type AnalisisIA } from '../../apiIA'
import './asistente-ia.css'

interface Props {
  solicitudId: number
  /** Copia un texto revisado al formulario de evaluación (p. ej. a Antecedentes). */
  onUsar?: (campo: 'antecedentes' | 'observaciones', texto: string) => void
}

const fecha = (iso: string) => new Date(iso).toLocaleString('es-CL', { dateStyle: 'short', timeStyle: 'short' })

/**
 * Asistente de IA en el detalle de la solicitud. Es un apoyo: resume antecedentes, sugiere preguntas
 * y da una adecuación orientativa con sus criterios. Las sugerencias solo pueden usarse después de que
 * una persona marca el análisis como revisado.
 */
export default function AsistenteIA({ solicitudId, onUsar }: Props) {
  const [configurado, setConfigurado] = useState<boolean | null>(null)
  const [proveedor, setProveedor] = useState<'gemini' | 'anthropic' | null>(null)
  const [analisis, setAnalisis] = useState<AnalisisIA | null>(null)
  const [cargando, setCargando] = useState(true)
  const [generando, setGenerando] = useState(false)
  const [error, setError] = useState('')
  const [nota, setNota] = useState('')
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    let vigente = true
    void (async () => {
      try {
        const [estado, actual] = await Promise.all([iaApi.estado(), iaApi.obtener(solicitudId)])
        if (!vigente) return
        setConfigurado(estado.configurado)
        setProveedor(estado.proveedor ?? null)
        setAnalisis(actual.analisis)
      } catch (e) {
        if (vigente) setError(e instanceof Error ? e.message : 'No se pudo cargar el asistente')
      } finally {
        if (vigente) setCargando(false)
      }
    })()
    return () => { vigente = false }
  }, [solicitudId])

  async function generar() {
    setError(''); setAviso(''); setGenerando(true)
    try {
      setAnalisis(await iaApi.analizar(solicitudId))
      setNota('')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo generar el análisis')
    } finally {
      setGenerando(false)
    }
  }

  async function revisar() {
    if (!analisis) return
    setError('')
    try {
      setAnalisis(await iaApi.revisar(analisis.id, nota))
      setAviso('Análisis marcado como revisado')
    } catch (e) {
      setError(e instanceof Error ? e.message : 'No se pudo registrar la revisión')
    }
  }

  function usar(campo: 'antecedentes' | 'observaciones', texto: string, etiqueta: string) {
    onUsar?.(campo, texto)
    setAviso(`${etiqueta} copiado al formulario de evaluación. Revísalo y edítalo antes de guardar.`)
  }

  const r = analisis?.resultado
  const revisado = Boolean(analisis?.revisado_en)

  return (
    <section className="card shadow-sm ia-card" aria-labelledby="ia-titulo">
      <div className="card-header ia-header">
        <div>
          <span className="sigma-card-eyebrow">APOYO A LA EVALUACIÓN</span>
          <strong id="ia-titulo">Asistente de IA</strong>
        </div>
        {analisis && <span className={`ia-badge ${revisado ? 'ok' : 'pendiente'}`}>{revisado ? 'Revisado' : 'Pendiente de revisión humana'}</span>}
      </div>
      <div className="card-body">
        <div className="ia-aviso" role="note">
          <strong>Sugerencias orientativas.</strong> La IA no decide contratar ni descartar: resume antecedentes, propone preguntas y estima una adecuación con sus criterios. Una persona debe revisarlas antes de usarlas.
          <span className="ia-privacidad">Se envían los datos del cargo y el texto del CV <b>anonimizado</b> (sin nombre, RUT, dirección, correo, teléfono ni enlaces). El archivo del CV no sale del servidor. Usa solo datos ficticios en demostraciones.</span>
          {proveedor === 'gemini' && (
            <span className="ia-privacidad">Proveedor: <b>Google Gemini</b>. En su capa gratuita, Google puede usar lo enviado para mejorar sus productos y personas pueden revisarlo; por eso aquí solo deben usarse CV ficticios.</span>
          )}
        </div>

        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        {aviso && <div className="alert alert-success py-2">{aviso}</div>}

        {cargando ? <p className="text-muted mb-0">Cargando asistente…</p> : configurado === false ? (
          <p className="text-muted mb-0">La IA no está configurada en el servidor. Un administrador debe pegar la clave del proveedor ({proveedor === 'anthropic' ? <code>ANTHROPIC_API_KEY</code> : <code>GEMINI_API_KEY</code>}) en <code>backend/.env</code> y reiniciar el backend.</p>
        ) : (
          <>
            <div className="d-flex align-items-center gap-2 flex-wrap mb-3">
              <button type="button" className="btn btn-primary" onClick={generar} disabled={generando}>
                {generando ? 'Analizando… (puede tardar un minuto)' : analisis ? 'Generar un nuevo análisis' : 'Analizar CV y antecedentes'}
              </button>
              {analisis && <span className="text-muted small">Generado por {analisis.creado_por_nombre ?? '—'} el {fecha(analisis.creado_en)} · {analisis.modelo}</span>}
            </div>

            {r && (
              <div className="ia-resultado">
                <div className="ia-adecuacion">
                  <div className={`ia-puntaje ${r.adecuacion.nivel.toLowerCase()}`} aria-label={`Adecuación orientativa ${r.adecuacion.puntaje} de 100, nivel ${r.adecuacion.nivel}`}>
                    <strong>{r.adecuacion.puntaje}</strong><span>/100</span>
                  </div>
                  <div>
                    <h3>Adecuación orientativa: {r.adecuacion.nivel}</h3>
                    <p>{r.adecuacion.justificacion}</p>
                  </div>
                </div>

                <h3>Criterios usados</h3>
                <div className="table-responsive">
                  <table className="table table-sm ia-tabla">
                    <thead><tr><th>Criterio</th><th>Cumplimiento</th><th>Evidencia</th></tr></thead>
                    <tbody>
                      {r.adecuacion.criterios.map((c, i) => (
                        <tr key={i}><td>{c.criterio}</td><td><span className={`ia-cumple ${c.cumplimiento === 'Cumple' ? 'si' : c.cumplimiento === 'Parcial' ? 'parcial' : 'no'}`}>{c.cumplimiento}</span></td><td>{c.evidencia}</td></tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <h3>Resumen de antecedentes</h3>
                <p>{r.resumen}</p>
                {onUsar && <button type="button" className="btn btn-sm btn-outline-secondary mb-3" disabled={!revisado} title={revisado ? undefined : 'Primero marca el análisis como revisado'} onClick={() => usar('antecedentes', r.resumen, 'Resumen')}>Usar en "Antecedentes del candidato"</button>}

                <div className="row">
                  <div className="col-md-6">
                    <h3>Fortalezas observadas</h3>
                    <ul>{r.fortalezas_observadas.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </div>
                  <div className="col-md-6">
                    <h3>Aspectos a indagar</h3>
                    <ul>{r.aspectos_a_indagar.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </div>
                </div>

                <h3>Preguntas sugeridas para la entrevista</h3>
                <ol className="ia-preguntas">
                  {r.preguntas.map((p, i) => (
                    <li key={i}><span className="ia-competencia">{p.competencia}</span> {p.pregunta}<small>Qué observar: {p.que_observar}</small></li>
                  ))}
                </ol>

                {r.limitaciones.length > 0 && (
                  <>
                    <h3>Limitaciones de este análisis</h3>
                    <ul className="ia-limitaciones">{r.limitaciones.map((t, i) => <li key={i}>{t}</li>)}</ul>
                  </>
                )}
                <p className="ia-datos">Datos enviados: {analisis.datos_enviados}</p>

                <div className="ia-revision">
                  {revisado ? (
                    <p className="mb-0">✓ Revisado por <strong>{analisis.revisado_por_nombre}</strong> el {fecha(analisis.revisado_en!)}{analisis.nota_revision ? ` · Nota: ${analisis.nota_revision}` : ''}</p>
                  ) : (
                    <>
                      <label className="form-label" htmlFor="ia-nota">Revisión humana (obligatoria antes de usar las sugerencias)</label>
                      <textarea id="ia-nota" className="form-control mb-2" rows={2} maxLength={1000} placeholder="Opcional: qué validaste o qué descartas del análisis" value={nota} onChange={(e) => setNota(e.target.value)} />
                      <button type="button" className="btn btn-success" onClick={revisar}>Marcar como revisado</button>
                    </>
                  )}
                </div>
              </div>
            )}
          </>
        )}
      </div>
    </section>
  )
}
