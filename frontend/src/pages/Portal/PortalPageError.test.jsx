import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, it, expect, vi } from 'vitest';
import PortalPage from './PortalPage';

// Sin mockear la API: se simula el servidor con fetch, así se prueba también request().
afterEach(() => vi.unstubAllGlobals());

describe('PortalPage con el servidor caído', () => {
  it('muestra el mensaje de error que devuelve la API', async () => {
    const fetchSimulado = vi.fn(async () => new Response(JSON.stringify({ error: 'Servidor no disponible' }), { status: 500, headers: { 'Content-Type': 'application/json' } }));
    vi.stubGlobal('fetch', fetchSimulado);
    render(<MemoryRouter><PortalPage /></MemoryRouter>);
    expect(await screen.findByRole('alert')).toHaveTextContent('Servidor no disponible');
    expect(fetchSimulado.mock.calls[0][0]).toBe('/api/publico/ofertas');
  });
});
