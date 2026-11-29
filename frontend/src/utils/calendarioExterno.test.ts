import { describe, expect, test } from 'vitest'
import { contenidoIcs, escaparIcs, nombreArchivoIcs, plegarLinea, urlGoogleCalendar } from './calendarioExterno'

const cita = {
  id: 12,
  solicitud_id: 34,
  fecha: '2026-11-30',
  hora: '09:30',
  candidato_nombre: 'María José Pérez',
  cargo: 'Operario',
  notas: 'Traer cédula; llegar 10 min antes',
  evaluador_nombre: 'Ana Soto',
}
const origen = 'http://localhost:5173'

describe('urlGoogleCalendar', () => {
  test('arma el evento con fechas, zona horaria y descripción', () => {
    const url = new URL(urlGoogleCalendar(cita, { origen }))
    expect(url.origin + url.pathname).toBe('https://calendar.google.com/calendar/render')
    expect(url.searchParams.get('action')).toBe('TEMPLATE')
    expect(url.searchParams.get('text')).toBe('Evaluación psicolaboral · María José Pérez')
    expect(url.searchParams.get('dates')).toBe('20261130T093000/20261130T103000')
    expect(url.searchParams.get('ctz')).toBe('America/Santiago')
    const details = url.searchParams.get('details')
    expect(details).toContain('Cargo: Operario')
    expect(details).toContain('http://localhost:5173/solicitudes/34')
  })

  test('cruza la medianoche correctamente', () => {
    const url = new URL(urlGoogleCalendar({ ...cita, fecha: '2026-12-31', hora: '23:30' }, { origen, duracionMin: 90 }))
    expect(url.searchParams.get('dates')).toBe('20261231T233000/20270101T010000')
  })
})

describe('archivo .ics', () => {
  test('escapa caracteres especiales', () => {
    expect(escaparIcs('a;b,c\\d\ne')).toBe('a\\;b\\,c\\\\d\\ne')
  })

  test('pliega líneas largas sin superar 75 octetos', () => {
    const plegada = plegarLinea('DESCRIPTION:' + 'ñ'.repeat(80))
    const enc = new TextEncoder()
    for (const l of plegada.split('\r\n')) expect(enc.encode(l).length).toBeLessThanOrEqual(75)
    expect(plegada.split('\r\n').slice(1).every(l => l.startsWith(' '))).toBe(true)
  })

  test('genera un VEVENT válido con zona horaria y recordatorio', () => {
    const ics = contenidoIcs(cita, { origen, ahora: new Date(Date.UTC(2026, 10, 29, 12, 0, 0)) })
    const desplegado = ics.replace(/\r\n /g, '')
    expect(ics.endsWith('\r\n')).toBe(true)
    expect(desplegado).toContain('UID:sigma-cita-12@sigma-aqua')
    expect(desplegado).toContain('DTSTAMP:20261129T120000Z')
    expect(desplegado).toContain('DTSTART;TZID=America/Santiago:20261130T093000')
    expect(desplegado).toContain('DTEND;TZID=America/Santiago:20261130T103000')
    expect(desplegado).toContain('Notas: Traer cédula\\; llegar 10 min antes')
    expect(desplegado).toContain('TRIGGER:-PT30M')
  })

  test('nombre de archivo sin tildes ni espacios', () => {
    expect(nombreArchivoIcs(cita)).toBe('cita-2026-11-30-maria-jose-perez.ics')
  })
})
