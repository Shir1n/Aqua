import { afterEach, describe, expect, test, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import OfertaPublicaPage from './OfertaPublicaPage'
import { apiFalsa, error, renderEn } from '../../test/api-falsa'

const OFERTA = {
  id: 2, cargo: 'Técnico/a en Acuicultura', familia_cargo: 'Técnico A', ubicacion: 'Castro, Chiloé', modalidad: 'Presencial', fecha_publicacion: '2026-11-20', cupos: 1,
  descripcion: 'Apoyo técnico en centros de cultivo.', funciones: 'Registrar parámetros.\nElaborar reportes.', requisitos: 'Título técnico.', beneficios: 'Seguro de salud.', sueldo: '$1.000.000 brutos',
}
afterEach(() => vi.unstubAllGlobals())

describe('OfertaPublicaPage (portal sin sesión)', () => {
  test('muestra todos los antecedentes y el botón para postular', async () => {
    const api = apiFalsa({ 'GET /api/publico/ofertas/2': OFERTA })
    renderEn(<OfertaPublicaPage />, { url: '/empleos/2', patron: '/empleos/:id' })
    expect(await screen.findByRole('heading', { name: 'Técnico/a en Acuicultura' })).toBeInTheDocument()
    expect(screen.getByText('Registrar parámetros.')).toBeInTheDocument()
    expect(screen.getByText('Elaborar reportes.')).toBeInTheDocument()
    const resumen = screen.getByRole('complementary', { name: 'Resumen de la oferta' })
    for (const dato of ['$1.000.000 brutos', 'Castro, Chiloé', 'Presencial']) expect(within(resumen).getByText(dato)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Postular a esta oferta' })).toHaveAttribute('href', '/empleos/2/postular')
    // Es pública: no envía token.
    expect(api.a('GET', '/api/publico/ofertas/2')[0].headers.authorization).toBeUndefined()
  })

  test('si la oferta no está publicada muestra el aviso y el enlace a las vigentes', async () => {
    apiFalsa({ 'GET /api/publico/ofertas/9': error(404, 'La oferta no existe o ya no está publicada') })
    renderEn(<OfertaPublicaPage />, { url: '/empleos/9', patron: '/empleos/:id' })
    expect(await screen.findByText('La oferta no existe o ya no está publicada')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver ofertas vigentes' })).toHaveAttribute('href', '/empleos')
  })
})
