import { describe, expect, test } from 'vitest'
import { celdasMes, diasSemana, isoLocal, minutosHasta, ordenarCitas, sumarDias, sumarMeses, textoRelativo } from './fechas'

describe('fechas', () => {
  test('isoLocal usa la fecha local, no UTC', () => {
    // 23:30 local: con toISOString() en Chile esto sería el día siguiente.
    expect(isoLocal(new Date(2026, 10, 23, 23, 30))).toBe('2026-11-23')
  })
  test('suma días y meses cruzando límites', () => {
    expect(sumarDias('2026-11-30', 1)).toBe('2026-12-01')
    expect(sumarMeses('2026-12', 1)).toBe('2027-01')
    expect(sumarMeses('2026-01', -1)).toBe('2025-12')
  })
  test('la semana va de lunes a domingo', () => {
    const semana = diasSemana('2026-11-25') // miércoles
    expect(semana[0]).toBe('2026-11-23')
    expect(semana[6]).toBe('2026-11-29')
  })
  test('celdasMes rellena hasta el lunes', () => {
    const celdas = celdasMes('2026-11') // 1 de noviembre 2026 es domingo
    expect(celdas.slice(0, 7)).toEqual([null, null, null, null, null, null, '2026-11-01'])
    expect(celdas.filter(Boolean)).toHaveLength(30)
  })
  test('minutos y texto relativo', () => {
    const ahora = new Date(2026, 10, 23, 9, 35)
    expect(minutosHasta('2026-11-23', '10:00', ahora)).toBe(25)
    expect(textoRelativo(25)).toBe('En 25 min')
    expect(textoRelativo(-5)).toBe('Ahora')
    expect(textoRelativo(130)).toBe('En 2 h')
  })
  test('ordena por fecha y hora', () => {
    const r = ordenarCitas([{ fecha: '2026-11-24', hora: '09:00' }, { fecha: '2026-11-23', hora: '15:00' }, { fecha: '2026-11-23', hora: '08:30' }])
    expect(r.map(c => `${c.fecha} ${c.hora}`)).toEqual(['2026-11-23 08:30', '2026-11-23 15:00', '2026-11-24 09:00'])
  })
})
