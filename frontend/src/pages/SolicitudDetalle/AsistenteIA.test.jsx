import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import AsistenteIA from './AsistenteIA';

const mocks = vi.hoisted(() => ({ estado: vi.fn(), obtener: vi.fn(), analizar: vi.fn(), revisar: vi.fn() }));
vi.mock('../../apiIA', () => ({ iaApi: mocks }));

const analisis = (extra = {}) => ({
  id: 5, solicitud_id: 1, modelo: 'claude-opus-5-5', datos_enviados: 'CV anonimizado (1.200 caracteres)',
  creado_por_nombre: 'Camila Muñoz', creado_en: '2026-11-29T20:00:00Z', revisado_por_nombre: null, revisado_en: null, nota_revision: null,
  resultado: {
    resumen: 'Técnico con 5 años en centros de cultivo.',
    fortalezas_observadas: ['Experiencia en terreno'],
    aspectos_a_indagar: ['Liderazgo de equipos'],
    preguntas: [{ competencia: 'Trabajo en equipo', pregunta: 'Cuéntame de un conflicto en tu turno.', que_observar: 'Cómo lo resolvió' }],
    adecuacion: { puntaje: 78, nivel: 'Alta', justificacion: 'Cumple los requisitos principales.', criterios: [{ criterio: 'Título técnico', cumplimiento: 'Cumple', evidencia: 'Técnico en acuicultura' }] },
    limitaciones: ['No se indica la licencia de navegación.'],
  },
  ...extra,
});

beforeEach(() => {
  for (const m of Object.values(mocks)) m.mockReset();
  mocks.estado.mockResolvedValue({ configurado: true, modelo: 'gemini-3.5-flash-lite', proveedor: 'gemini' });
  mocks.obtener.mockResolvedValue({ analisis: null, total: 0 });
});

describe('AsistenteIA', () => {
  it('explica que es un apoyo con revisión humana y qué datos se envían', async () => {
    render(<AsistenteIA solicitudId={1} />);
    expect(await screen.findByRole('button', { name: 'Analizar CV y antecedentes' })).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent('La IA no decide contratar ni descartar');
    expect(screen.getByRole('note')).toHaveTextContent('anonimizado');
    expect(screen.getByRole('note')).toHaveTextContent('Google puede usar lo enviado');
  });

  it('avisa cuando la IA no está configurada en el servidor', async () => {
    mocks.estado.mockResolvedValue({ configurado: false, modelo: 'claude-opus-5-5' });
    render(<AsistenteIA solicitudId={1} />);
    expect(await screen.findByText(/La IA no está configurada/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Analizar/ })).not.toBeInTheDocument();
  });

  it('genera el análisis y muestra puntaje, criterios, preguntas y limitaciones', async () => {
    mocks.analizar.mockResolvedValue(analisis());
    render(<AsistenteIA solicitudId={1} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Analizar CV y antecedentes' }));

    expect(mocks.analizar).toHaveBeenCalledWith(1);
    expect(await screen.findByLabelText('Adecuación orientativa 78 de 100, nivel Alta')).toBeInTheDocument();
    expect(screen.getByText('Título técnico')).toBeInTheDocument();
    expect(screen.getByText('Cuéntame de un conflicto en tu turno.')).toBeInTheDocument();
    expect(screen.getByText('No se indica la licencia de navegación.')).toBeInTheDocument();
    expect(screen.getByText('Pendiente de revisión humana')).toBeInTheDocument();
  });

  it('no permite usar las sugerencias hasta que una persona revisa el análisis', async () => {
    mocks.obtener.mockResolvedValue({ analisis: analisis(), total: 1 });
    mocks.revisar.mockResolvedValue(analisis({ revisado_por_nombre: 'Camila Muñoz', revisado_en: '2026-11-29T20:05:00Z', nota_revision: 'Coincide con el CV' }));
    const onUsar = vi.fn();
    render(<AsistenteIA solicitudId={1} onUsar={onUsar} />);
    const user = userEvent.setup();

    const usar = await screen.findByRole('button', { name: 'Usar en "Antecedentes del candidato"' });
    expect(usar).toBeDisabled();

    await user.type(screen.getByLabelText(/Revisión humana/), 'Coincide con el CV');
    await user.click(screen.getByRole('button', { name: 'Marcar como revisado' }));
    expect(mocks.revisar).toHaveBeenCalledWith(5, 'Coincide con el CV');
    expect(await screen.findByText(/Revisado por/)).toHaveTextContent('Camila Muñoz');

    await user.click(screen.getByRole('button', { name: 'Usar en "Antecedentes del candidato"' }));
    expect(onUsar).toHaveBeenCalledWith('antecedentes', 'Técnico con 5 años en centros de cultivo.');
  });

  it('muestra el error del servidor si el análisis falla', async () => {
    mocks.analizar.mockRejectedValue(new Error('El servicio de IA está ocupado. Intenta nuevamente en un minuto.'));
    render(<AsistenteIA solicitudId={1} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: 'Analizar CV y antecedentes' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('está ocupado');
  });
});
