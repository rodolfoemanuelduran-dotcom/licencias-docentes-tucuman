import { describe, expect, it, vi } from 'vitest';

vi.mock('virtual:pwa-register', () => ({ registerSW: () => undefined }));
vi.stubGlobal('__VERSION__', 'prueba');

describe('actualizar la app a mano', () => {
  it('borra solo la copia de esta app, no la del simulador ni la de otras apps del mismo sitio', async () => {
    const { borrarCopiaDeLaApp } = await import('../../src/lib/actualizacion');
    const sitio = 'https://ejemplo.github.io/';
    const propio = { scope: sitio + 'licencias-docentes-tucuman/', unregister: vi.fn() };
    const ajeno = { scope: sitio + 'simulador-circuitos/', unregister: vi.fn() };
    const borrados: string[] = [];
    vi.stubGlobal('navigator', { serviceWorker: { getRegistrations: async () => [propio, ajeno] } });
    vi.stubGlobal('caches', {
      keys: async () => [`workbox-precache-v2-${sitio}licencias-docentes-tucuman/`, `workbox-precache-v2-${sitio}simulador-circuitos/`, 'sim-cache-v3'],
      delete: async (k: string) => borrados.push(k),
    });
    await borrarCopiaDeLaApp(sitio + 'licencias-docentes-tucuman/');
    expect(propio.unregister).toHaveBeenCalled();
    expect(ajeno.unregister).not.toHaveBeenCalled();
    expect(borrados).toEqual([`workbox-precache-v2-${sitio}licencias-docentes-tucuman/`]);
  });
});
