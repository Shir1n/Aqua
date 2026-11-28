// Utilidades de fecha en hora LOCAL. Evitamos toISOString(), que convierte a UTC:
// en Chile (UTC-3/-4) después de las ~21:00 devolvería el día siguiente.

const pad = (n: number) => String(n).padStart(2, '0')

/** Fecha local en formato AAAA-MM-DD. */
export function isoLocal(d: Date = new Date()): string {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** Mes local en formato AAAA-MM. */
export function mesLocal(d: Date = new Date()): string {
  return isoLocal(d).slice(0, 7)
}

/** Convierte AAAA-MM-DD a Date (a mediodía, para que ningún huso horario cambie el día). */
export function desdeIso(fecha: string): Date {
  return new Date(`${fecha.slice(0, 10)}T12:00:00`)
}

/** Suma días a una fecha AAAA-MM-DD. */
export function sumarDias(fecha: string, dias: number): string {
  const d = desdeIso(fecha)
  d.setDate(d.getDate() + dias)
  return isoLocal(d)
}

/** Suma meses a un mes AAAA-MM. */
export function sumarMeses(mes: string, meses: number): string {
  const [y, m] = mes.split('-').map(Number)
  return mesLocal(new Date(y, m - 1 + meses, 1))
}

/** Lunes de la semana a la que pertenece la fecha. */
export function inicioSemana(fecha: string): string {
  const d = desdeIso(fecha)
  return sumarDias(fecha, -((d.getDay() + 6) % 7))
}

/** Los 7 días (lunes a domingo) de la semana de la fecha. */
export function diasSemana(fecha: string): string[] {
  const lunes = inicioSemana(fecha)
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i))
}

/** Celdas de un mes para una grilla lunes–domingo (null = celda vacía). */
export function celdasMes(mes: string): (string | null)[] {
  const [y, m] = mes.split('-').map(Number)
  const primero = new Date(y, m - 1, 1)
  const total = new Date(y, m, 0).getDate()
  const vacias = (primero.getDay() + 6) % 7
  return [
    ...Array<null>(vacias).fill(null),
    ...Array.from({ length: total }, (_, i) => `${mes}-${pad(i + 1)}`),
  ]
}

/** Minutos que faltan para fecha+hora (negativo si ya pasó). */
export function minutosHasta(fecha: string, hora: string, ahora: Date = new Date()): number {
  const [h, min] = hora.split(':').map(Number)
  const d = desdeIso(fecha)
  d.setHours(h || 0, min || 0, 0, 0)
  return Math.round((d.getTime() - ahora.getTime()) / 60000)
}

export function fechaLarga(fecha: string): string {
  return desdeIso(fecha).toLocaleDateString('es-CL', { weekday: 'long', day: 'numeric', month: 'long' })
}

/** "Noviembre de 2026" (solo la primera letra en mayúscula). */
export function nombreMes(mes: string): string {
  const t = desdeIso(`${mes}-02`).toLocaleDateString('es-CL', { month: 'long', year: 'numeric' })
  return t.charAt(0).toUpperCase() + t.slice(1)
}

/** Texto corto relativo: "Ahora", "En 25 min", "En 2 h", "Hace 10 min". */
export function textoRelativo(minutos: number): string {
  if (minutos > -15 && minutos <= 0) return 'Ahora'
  if (minutos < 0) return minutos > -60 ? `Hace ${-minutos} min` : `Hace ${Math.round(-minutos / 60)} h`
  if (minutos < 60) return `En ${minutos} min`
  return `En ${Math.round(minutos / 60)} h`
}

export function ordenarCitas<T extends { fecha: string; hora: string }>(citas: T[]): T[] {
  return [...citas].sort((a, b) => a.fecha.localeCompare(b.fecha) || a.hora.localeCompare(b.hora))
}
