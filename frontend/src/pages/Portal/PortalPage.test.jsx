import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PortalPage from './PortalPage';

const mocks = vi.hoisted(() => ({ listar: vi.fn() }));
vi.mock('../../apiOfertas', () => ({
  MODALIDADES: ['Presencial', 'Híbrida', 'Remota'],
  portalApi: { listar: mocks.listar },
}));

const ofertas = [
  { id: 1, cargo: 'Operador/a de Planta', familia_cargo: 'Operario Calificado', ubicacion: 'Puerto Montt', modalidad: 'Presencial', fecha_publicacion: '2026-11-20', cupos: 2, descripcion: 'Línea de proceso', funciones: 'a', requisitos: 'b', beneficios: 'c', sueldo: '$800.000' },
  { id: 2, cargo: 'Analista de Datos', familia_cargo: 'Profesional B C', ubicacion: 'Puerto Montt', modalidad: 'Híbrida', fecha_publicacion: '2026-11-21', cupos: 1, descripcion: 'Indicadores', funciones: 'a', requisitos: 'b', beneficios: 'c', sueldo: '$1.600.000' },
];

const renderPortal = () => render(<MemoryRouter><PortalPage /></MemoryRouter>);

beforeEach(() => mocks.listar.mockReset().mockResolvedValue(ofertas));

describe('PortalPage (portal público de empleos)', () => {
  it('muestra las ofertas publicadas con un enlace a su detalle', async () => {
    renderPortal();
    expect(await screen.findByRole('heading', { name: 'Operador/a de Planta' })).toBeInTheDocument();
    expect(screen.getByText('2 ofertas disponibles')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Ver detalle de Analista de Datos' })).toHaveAttribute('href', '/empleos/2');
  });

  it('filtra por categoría y modalidad consultando a la API', async () => {
    renderPortal();
    await screen.findByText('2 ofertas disponibles');
    const user = userEvent.setup();
    mocks.listar.mockResolvedValue([ofertas[1]]);
    await user.selectOptions(screen.getByLabelText('Filtrar por categoría'), 'Profesional B C');
    await user.selectOptions(screen.getByLabelText('Filtrar por modalidad'), 'Híbrida');
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith({ q: '', familia: 'Profesional B C', modalidad: 'Híbrida' }));
    expect(await screen.findByText('1 oferta disponible')).toBeInTheDocument();
  });

  it('busca por texto', async () => {
    renderPortal();
    await screen.findByText('2 ofertas disponibles');
    const user = userEvent.setup();
    await user.type(screen.getByLabelText('Buscar ofertas'), 'datos');
    await waitFor(() => expect(mocks.listar).toHaveBeenLastCalledWith({ q: 'datos', familia: '', modalidad: '' }));
  });

  it('avisa cuando no hay resultados y permite limpiar los filtros', async () => {
    renderPortal();
    await screen.findByText('2 ofertas disponibles');
    const user = userEvent.setup();
    mocks.listar.mockResolvedValue([]);
    await user.selectOptions(screen.getByLabelText('Filtrar por modalidad'), 'Remota');
    expect(await screen.findByText('No encontramos ofertas con esos filtros')).toBeInTheDocument();
    mocks.listar.mockResolvedValue(ofertas);
    await user.click(screen.getByRole('button', { name: 'Ver todas las ofertas' }));
    expect(await screen.findByText('2 ofertas disponibles')).toBeInTheDocument();
  });
});
