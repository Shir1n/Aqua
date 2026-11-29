import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import PostularPage, { validarPostulacion } from './PostularPage';

const mocks = vi.hoisted(() => ({ obtener: vi.fn(), postular: vi.fn() }));
vi.mock('../../apiOfertas', async (original) => ({
  ...(await original()),
  portalApi: { obtener: mocks.obtener, postular: mocks.postular },
}));

const oferta = { id: 7, cargo: 'Técnico/a en Acuicultura', familia_cargo: 'Técnico A', ubicacion: 'Castro', modalidad: 'Presencial', fecha_publicacion: '2026-11-20', cupos: 1, descripcion: 'x', funciones: 'a', requisitos: 'b', beneficios: 'c', sueldo: '$1.000.000' };
const pdf = () => new File(['%PDF-1.4'], 'cv_ficticio.pdf', { type: 'application/pdf' });

const renderPostular = () => render(
  <MemoryRouter initialEntries={['/empleos/7/postular']}>
    <Routes><Route path="/empleos/:id/postular" element={<PostularPage />} /></Routes>
  </MemoryRouter>
);

beforeEach(() => {
  mocks.obtener.mockReset().mockResolvedValue(oferta);
  mocks.postular.mockReset();
});

async function completar(user, { conCv = true, acepta = true } = {}) {
  await user.type(screen.getByLabelText('Nombre completo *'), 'Ana Ficticia Pérez');
  await user.type(screen.getByLabelText('Correo electrónico *'), 'ana@correo-ficticio.cl');
  await user.type(screen.getByLabelText('Teléfono *'), '+56 9 1234 5678');
  if (conCv) await user.upload(screen.getByLabelText(/Currículum/), pdf());
  if (acepta) await user.click(screen.getByRole('checkbox'));
}

describe('validarPostulacion', () => {
  const base = { nombre: 'Ana Ficticia', correo: 'ana@mail.cl', telefono: '+56 912345678', ciudad: '', mensaje: '', aceptaPrivacidad: true };

  it('acepta datos válidos con un CV PDF', () => {
    expect(validarPostulacion(base, pdf())).toEqual({});
  });

  it('marca cada campo inválido', () => {
    const errores = validarPostulacion({ ...base, nombre: 'A', correo: 'no-es-correo', telefono: '12', aceptaPrivacidad: false }, null);
    expect(Object.keys(errores).sort()).toEqual(['aceptaPrivacidad', 'correo', 'cv', 'nombre', 'telefono']);
  });

  it('rechaza formatos de CV no permitidos y archivos de más de 10 MB', () => {
    expect(validarPostulacion(base, new File(['x'], 'cv.exe')).cv).toMatch(/PDF, DOC o DOCX/);
    const grande = new File(['x'], 'cv.pdf');
    Object.defineProperty(grande, 'size', { value: 11 * 1024 * 1024 });
    expect(validarPostulacion(base, grande).cv).toMatch(/10 MB/);
  });
});

describe('PostularPage (formulario público)', () => {
  it('muestra el cargo de la oferta', async () => {
    renderPostular();
    expect(await screen.findByRole('heading', { name: 'Técnico/a en Acuicultura' })).toBeInTheDocument();
  });

  it('no envía y muestra los errores si el formulario está incompleto', async () => {
    renderPostular();
    await screen.findByRole('heading', { name: 'Técnico/a en Acuicultura' });
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Enviar postulación' }));
    expect(mocks.postular).not.toHaveBeenCalled();
    expect(screen.getByText('Ingresa tu nombre completo')).toBeInTheDocument();
    expect(screen.getByText('Adjunta tu CV')).toBeInTheDocument();
    expect(screen.getByText('Debes aceptar el uso de tus datos para continuar')).toBeInTheDocument();
  });

  it('envía los datos con el CV adjunto y confirma la postulación', async () => {
    mocks.postular.mockResolvedValue({ id: 1, mensaje: '¡Postulación enviada!' });
    renderPostular();
    await screen.findByRole('heading', { name: 'Técnico/a en Acuicultura' });
    const user = userEvent.setup();
    await completar(user);
    await user.click(screen.getByRole('button', { name: 'Enviar postulación' }));

    expect(mocks.postular).toHaveBeenCalledTimes(1);
    const [ofertaId, form] = mocks.postular.mock.calls[0];
    expect(ofertaId).toBe(7);
    expect(form.get('nombre')).toBe('Ana Ficticia Pérez');
    expect(form.get('aceptaPrivacidad')).toBe('true');
    expect(form.get('cv').name).toBe('cv_ficticio.pdf');
    expect(await screen.findByRole('heading', { name: 'Postulación enviada' })).toBeInTheDocument();
  });

  it('muestra el error del servidor (por ejemplo, postulación duplicada)', async () => {
    mocks.postular.mockRejectedValue(new Error('Ya existe una postulación con este correo para esta oferta'));
    renderPostular();
    await screen.findByRole('heading', { name: 'Técnico/a en Acuicultura' });
    const user = userEvent.setup();
    await completar(user);
    await user.click(screen.getByRole('button', { name: 'Enviar postulación' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya existe una postulación');
  });
});
