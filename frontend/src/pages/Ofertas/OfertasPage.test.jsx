import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest'
import { screen, within } from '@testing-library/react'
import OfertasPage from './OfertasPage'
import { apiFalsa, error, iniciarSesion, renderEn, respuesta } from '../../test/api-falsa'

const oferta = (id, cargo, publicada, extra = {}) => ({ id, cargo, familia_cargo: 'Técnico A', ubicacion: 'Puerto Montt', modalidad: 'Presencial', cupos: 1, sueldo: '$900.000', publicada, total_postulaciones: 0, ...extra })
const OFERTAS = [oferta(1, 'Técnico/a en Acuicultura', 1, { total_postulaciones: 3, cupos: 2 }), oferta(2, 'Jefe/a de Turno', 0, { ubicacion: 'Calbuco' })]
const fila = (texto) => screen.getByText(texto).closest('tr')

afterEach(() => vi.unstubAllGlobals())

describe('OfertasPage (panel de administración)', () => {
  beforeEach(() => iniciarSesion('Jefatura'))

  test('lista las ofertas con su estado, postulaciones y acciones', async () => {
    apiFalsa({ 'GET /api/ofertas': OFERTAS })
    renderEn(<OfertasPage />)
    const publicada = (await screen.findByText('Técnico/a en Acuicultura')).closest('tr')
    expect(within(publicada).getByText('Publicada')).toBeInTheDocument()
    expect(within(publicada).getByText('2 cupos · $900.000')).toBeInTheDocument()
    expect(within(publicada).getByRole('link', { name: '3' })).toHaveAttribute('href', '/postulaciones?oferta=1')
    // Con postulaciones no se puede eliminar: solo se despublica.
    expect(within(publicada).queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()
    expect(within(fila('Jefe/a de Turno')).getByRole('button', { name: 'Eliminar' })).toBeInTheDocument()
    expect(within(fila('Jefe/a de Turno')).getByRole('link', { name: 'Editar' })).toHaveAttribute('href', '/ofertas/2/editar')
  })

  test('filtra por estado y por texto', async () => {
    apiFalsa({ 'GET /api/ofertas': OFERTAS })
    const { usuario } = renderEn(<OfertasPage />)
    await screen.findByText('Jefe/a de Turno')
    await usuario.click(screen.getByRole('button', { name: /^Publicadas/ }))
    expect(screen.queryByText('Jefe/a de Turno')).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /^No publicadas/ }))
    expect(screen.queryByText('Técnico/a en Acuicultura')).not.toBeInTheDocument()
    await usuario.click(screen.getByRole('button', { name: /^Todas/ }))
    await usuario.type(screen.getByRole('textbox', { name: 'Buscar ofertas' }), 'calbuco')
    expect(screen.getByText('Jefe/a de Turno')).toBeInTheDocument()
    expect(screen.queryByText('Técnico/a en Acuicultura')).not.toBeInTheDocument()
    await usuario.type(screen.getByRole('textbox', { name: 'Buscar ofertas' }), 'zzz')
    expect(screen.getByText('No hay ofertas con estos filtros.')).toBeInTheDocument()
  })

  test('publica y despublica una oferta', async () => {
    let lista = OFERTAS.map((o) => ({ ...o }))
    const api = apiFalsa({
      'GET /api/ofertas': () => lista,
      'PATCH /api/ofertas/:id/publicacion': (l) => {
        const id = Number(l.url.split('/')[3])
        lista = lista.map((o) => (o.id === id ? { ...o, publicada: l.cuerpo.publicada ? 1 : 0 } : o))
        return lista.find((o) => o.id === id)
      },
    })
    const { usuario } = renderEn(<OfertasPage />)
    await usuario.click(within(await screen.findByText('Jefe/a de Turno').then((e) => e.closest('tr'))).getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByText('"Jefe/a de Turno" está publicada en el portal')).toBeInTheDocument()
    expect(api.a('PATCH', '/api/ofertas/2/publicacion')[0].cuerpo).toEqual({ publicada: true })
    await usuario.click(within(fila('Técnico/a en Acuicultura')).getByRole('button', { name: 'Despublicar' }))
    expect(await screen.findByText('"Técnico/a en Acuicultura" ya no aparece en el portal')).toBeInTheDocument()
  })

  test('elimina tras confirmar y muestra errores', async () => {
    const api = apiFalsa({ 'GET /api/ofertas': OFERTAS, 'DELETE /api/ofertas/:id': respuesta(204), 'PATCH /api/ofertas/:id/publicacion': error(403, 'No tienes permiso para esta acción') })
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false)
    const { usuario } = renderEn(<OfertasPage />)
    await usuario.click(within(await screen.findByText('Jefe/a de Turno').then((e) => e.closest('tr'))).getByRole('button', { name: 'Eliminar' }))
    expect(api.a('DELETE', '/api/ofertas')).toHaveLength(0)
    confirmar.mockReturnValue(true)
    await usuario.click(within(fila('Jefe/a de Turno')).getByRole('button', { name: 'Eliminar' }))
    expect(await screen.findByText('Oferta eliminada')).toBeInTheDocument()
    await usuario.click(within(fila('Jefe/a de Turno')).getByRole('button', { name: 'Publicar' }))
    expect(await screen.findByRole('alert')).toHaveTextContent('No tienes permiso para esta acción')
  })

  test('error al cargar', async () => {
    apiFalsa({ 'GET /api/ofertas': error(500, 'Error interno del servidor') })
    renderEn(<OfertasPage />)
    expect(await screen.findByRole('alert')).toHaveTextContent('Error interno del servidor')
  })
})

describe('OfertasPage para Analista', () => {
  test('no muestra el botón Eliminar (solo Administración y Jefatura)', async () => {
    iniciarSesion('Analista')
    apiFalsa({ 'GET /api/ofertas': OFERTAS })
    renderEn(<OfertasPage />)
    await screen.findByText('Jefe/a de Turno')
    expect(screen.queryByRole('button', { name: 'Eliminar' })).not.toBeInTheDocument()
  })
})
