import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import OfertaFormPage, { validarOferta } from './OfertaFormPage';

const mocks = vi.hoisted(() => ({ crear: vi.fn(), actualizar: vi.fn(), obtener: vi.fn() }));
vi.mock('../../apiOfertas', async (original) => ({
  ...(await original()),
  ofertasApi: { crear: mocks.crear, actualizar: mocks.actualizar, obtener: mocks.obtener },
}));

const valida = {
  cargo: 'Asistente de Bodega', familiaCargo: 'Operario Calificado', ubicacion: 'Quellón', modalidad: 'Presencial', cupos: 2,
  descripcion: 'Apoyo en la bodega de insumos.', funciones: 'Recepción', requisitos: 'Enseñanza media', beneficios: 'Casino', sueldo: '$650.000',
};

const renderForm = (ruta = '/ofertas/nueva') => render(
  <MemoryRouter initialEntries={[ruta]}>
    <Routes>
      <Route path="/ofertas/nueva" element={<OfertaFormPage />} />
      <Route path="/ofertas/:id/editar" element={<OfertaFormPage />} />
      <Route path="/ofertas" element={<p>Listado de ofertas</p>} />
    </Routes>
  </MemoryRouter>
);

beforeEach(() => { mocks.crear.mockReset(); mocks.actualizar.mockReset(); mocks.obtener.mockReset(); });

async function completar(user) {
  await user.type(screen.getByLabelText('Cargo *'), valida.cargo);
  await user.selectOptions(screen.getByLabelText('Categoría / familia de cargo *'), valida.familiaCargo);
  await user.type(screen.getByLabelText('Ubicación *'), valida.ubicacion);
  await user.type(screen.getByLabelText('Sueldo o rango salarial *'), valida.sueldo);
  await user.type(screen.getByLabelText('Descripción *'), valida.descripcion);
  await user.type(screen.getByLabelText('Funciones principales *'), valida.funciones);
  await user.type(screen.getByLabelText('Requisitos *'), valida.requisitos);
  await user.type(screen.getByLabelText('Beneficios *'), valida.beneficios);
}

describe('validarOferta', () => {
  it('acepta una oferta completa', () => expect(validarOferta(valida)).toBe(''));
  it('exige cargo, categoría, cupos válidos y sueldo', () => {
    expect(validarOferta({ ...valida, cargo: 'X' })).toMatch(/cargo/);
    expect(validarOferta({ ...valida, familiaCargo: 'Inventada' })).toMatch(/categoría/);
    expect(validarOferta({ ...valida, cupos: 0 })).toMatch(/cupos/);
    expect(validarOferta({ ...valida, sueldo: '' })).toMatch(/sueldo/);
  });
});

describe('OfertaFormPage (panel de administración)', () => {
  it('no guarda una oferta incompleta', async () => {
    renderForm();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Guardar como borrador' }));
    expect(mocks.crear).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent('El cargo debe tener entre 3 y 120 caracteres');
  });

  it('crea y publica una oferta en un paso', async () => {
    mocks.crear.mockResolvedValue({ id: 9 });
    renderForm();
    const user = userEvent.setup();
    await completar(user);
    await user.clear(screen.getByLabelText('Cupos *'));
    await user.type(screen.getByLabelText('Cupos *'), '2');
    await user.click(screen.getByRole('button', { name: 'Guardar y publicar' }));
    expect(mocks.crear).toHaveBeenCalledWith({ ...valida, publicada: true });
    expect(await screen.findByText('Listado de ofertas')).toBeInTheDocument();
  });

  it('edita una oferta existente', async () => {
    mocks.obtener.mockResolvedValue({ id: 3, cargo: 'Analista', familia_cargo: 'Profesional B C', ubicacion: 'Puerto Montt', modalidad: 'Híbrida', cupos: 1, descripcion: 'Indicadores de producción', funciones: 'a b', requisitos: 'c d', beneficios: 'e f', sueldo: '$1.600.000' });
    mocks.actualizar.mockResolvedValue({});
    renderForm('/ofertas/3/editar');
    const user = userEvent.setup();
    const cargo = await screen.findByDisplayValue('Analista');
    await user.type(cargo, ' de Datos');
    await user.click(screen.getByRole('button', { name: 'Guardar cambios' }));
    expect(mocks.actualizar).toHaveBeenCalledWith(3, expect.objectContaining({ cargo: 'Analista de Datos', modalidad: 'Híbrida' }));
  });
});
