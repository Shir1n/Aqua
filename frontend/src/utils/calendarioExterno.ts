// Exportación de citas a calendarios externos (Google Calendar y archivo .ics).
// Opción simple: no requiere OAuth ni guardar tokens; el usuario confirma el evento en su calendario.

export const ZONA_HORARIA = 'America/Santiago'
export const DURACION_MIN = 60

export interface CitaExportable {
  id: number
  solicitud_id: number
  fecha: string // AAAA-MM-DD
  hora: string // HH:MM
  candidato_nombre: string
  cargo?: string | null
  notas?: string | null
  evaluador_nombre?: string | null
}

const pad = (n: number) => String(n).padStart(2, '0')

/** Suma minutos a fecha+hora "de pared" (sin conversión de zona) y devuelve AAAAMMDDTHHMMSS. */
function sello(fecha: string, hora: string, sumarMin = 0): string {
  const [y, m, d] = fecha.split('-').map(Number)
  const [h, min] = hora.split(':').map(Number)
  // Se usa UTC solo como "reloj" para sumar minutos sin que afecten horarios de verano locales.
  const t = new Date(Date.UTC(y, m - 1, d, h || 0, (min || 0) + sumarMin))
  return `${t.getUTCFullYear()}${pad(t.getUTCMonth() + 1)}${pad(t.getUTCDate())}T${pad(t.getUTCHours())}${pad(t.getUTCMinutes())}00`
}

export function tituloCita(c: CitaExportable): string {
  return `Evaluación psicolaboral · ${c.candidato_nombre}`
}

export function enlaceSolicitud(c: CitaExportable, origen = window.location.origin): string {
  return `${origen}/solicitudes/${c.solicitud_id}`
}

export function descripcionCita(c: CitaExportable, origen?: string): string {
  return [
    c.cargo ? `Cargo: ${c.cargo}` : '',
    c.evaluador_nombre ? `Evaluador/a: ${c.evaluador_nombre}` : '',
    c.notas ? `Notas: ${c.notas}` : '',
    `Solicitud #${c.solicitud_id} en SIGMA-Aqua: ${enlaceSolicitud(c, origen)}`,
  ].filter(Boolean).join('\n')
}

/** URL que abre Google Calendar con el evento ya completado. */
export function urlGoogleCalendar(c: CitaExportable, opciones: { duracionMin?: number; origen?: string } = {}): string {
  const duracion = opciones.duracionMin ?? DURACION_MIN
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: tituloCita(c),
    dates: `${sello(c.fecha, c.hora)}/${sello(c.fecha, c.hora, duracion)}`,
    ctz: ZONA_HORARIA,
    details: descripcionCita(c, opciones.origen),
  })
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

// ---------- Archivo .ics (RFC 5545) para Outlook, Apple Calendar, etc. ----------

/** Escapa texto según RFC 5545: \\, ; , y saltos de línea. */
export function escaparIcs(texto: string): string {
  return texto.replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n')
}

/** Pliega líneas de más de 75 octetos (UTF-8), continuando con un espacio. */
export function plegarLinea(linea: string): string {
  const enc = new TextEncoder()
  if (enc.encode(linea).length <= 75) return linea
  const partes: string[] = []
  let actual = ''
  for (const ch of linea) {
    const limite = partes.length === 0 ? 75 : 74 // las continuaciones llevan un espacio inicial
    if (enc.encode(actual + ch).length > limite) {
      partes.push(actual)
      actual = ch
    } else {
      actual += ch
    }
  }
  partes.push(actual)
  return partes.join('\r\n ')
}

export function contenidoIcs(c: CitaExportable, opciones: { duracionMin?: number; origen?: string; ahora?: Date } = {}): string {
  const duracion = opciones.duracionMin ?? DURACION_MIN
  const ahora = opciones.ahora ?? new Date()
  const stamp = `${ahora.getUTCFullYear()}${pad(ahora.getUTCMonth() + 1)}${pad(ahora.getUTCDate())}T${pad(ahora.getUTCHours())}${pad(ahora.getUTCMinutes())}${pad(ahora.getUTCSeconds())}Z`
  const lineas = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//SIGMA-Aqua//Agenda//ES',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    'BEGIN:VEVENT',
    `UID:sigma-cita-${c.id}@sigma-aqua`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=${ZONA_HORARIA}:${sello(c.fecha, c.hora)}`,
    `DTEND;TZID=${ZONA_HORARIA}:${sello(c.fecha, c.hora, duracion)}`,
    `SUMMARY:${escaparIcs(tituloCita(c))}`,
    `DESCRIPTION:${escaparIcs(descripcionCita(c, opciones.origen))}`,
    `URL:${enlaceSolicitud(c, opciones.origen)}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:Recordatorio de evaluación',
    'TRIGGER:-PT30M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ]
  return lineas.map(plegarLinea).join('\r\n') + '\r\n'
}

export function nombreArchivoIcs(c: CitaExportable): string {
  const base = c.candidato_nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-zA-Z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase()
  return `cita-${c.fecha}-${base || c.id}.ics`
}

/** Descarga el archivo .ics de la cita en el navegador. */
export function descargarIcs(c: CitaExportable): void {
  const blob = new Blob([contenidoIcs(c)], { type: 'text/calendar;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = nombreArchivoIcs(c)
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
