/**
 * Mudanza a la dirección propia: el aviso aparece solo donde corresponde, los datos llegan
 * completos a la app nueva (también desde la versión publicada hoy) y el sitio nuevo sale
 * con los encabezados de seguridad.
 */
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it } from 'vitest';
import * as publicada from './legado/db-publicada';
import { activarCifrado, bloquear, borrarTodo, desbloquear, exportarBackup, exportarConClaveActual, guardarConfig, guardarRegistro, importarBackup, leerConfig, leerRegistro, listarRegistros } from '../../src/lib/db';
import { DIAS_SIN_AVISO, DIRECCION_NUEVA, direccionValida, enDireccionAnterior, mostrarAvisoMudanza, mostrarTraerDatos, ofrecerInstalar } from '../../src/lib/mudanza';

const ANTERIOR = 'https://rodolfoemanuelduran-dotcom.github.io/licencias-docentes-tucuman/#/';
const NUEVA = 'https://licencias-docentes-tucuman.ejemplo.workers.dev/';
const DIA = 86_400_000;

const PERFIL = { apellido: 'Inventada', nombres: 'Laura', dni: '28999111', domicilio: 'Calle de Prueba 45', escuelas: [{ id: 'e1', nombre: 'Escuela de prueba' }], firma: 'iVBORw0KGgo=' };
const LICENCIA = {
  id: '0b3c5c1e-1111-4a4a-8888-123456789abc',
  creadaEn: '2026-10-01T12:00:00.000Z',
  actualizadaEn: '2026-10-01T12:00:00.000Z',
  estado: 'final',
  paso: 5,
  tipoId: '10a',
  docente: PERFIL,
  escuelasIds: ['e1'],
  desde: '2026-10-01',
  hasta: '2026-10-03',
  dias: 3,
  motivo: 'Motivo inventado',
  observaciones: 'Observación de prueba.',
  adjuntos: [{ id: 'adj1', nombre: 'certificado.jpg', tipo: 'imagen', mime: 'image/jpeg', datos: '/9j/4AAQSkZJRgABAQ==', categoria: 'certificado' }],
  codigoSesop: '',
  sesop: { avisoEscuela: false, concurrioPrimerDia: false, certificadoOk: false },
  copias: 1,
};

beforeEach(async () => {
  publicada.bloquear();
  bloquear();
  await borrarTodo();
});

describe('cuándo se avisa', () => {
  it('en la dirección anterior no se ofrece instalar la app vieja', () => {
    expect(ofrecerInstalar(ANTERIOR, NUEVA)).toBe(false);
    expect(ofrecerInstalar(ANTERIOR, '')).toBe(true);
    expect(ofrecerInstalar(NUEVA, NUEVA)).toBe(true);
  });

  it('sin dirección nueva cargada no se avisa nada', () => {
    expect(direccionValida(DIRECCION_NUEVA)).toBe(true);
    expect(new URL(DIRECCION_NUEVA).hostname).toBe('licencias-docentes-tucuman.rodolfoemanuelduran.workers.dev');
    expect(mostrarAvisoMudanza(ANTERIOR, '', new Date(), '')).toBe(false);
  });

  it('en la dirección anterior se avisa, y "Más tarde" lo esconde dos semanas', () => {
    const ahora = new Date('2026-12-20T12:00:00Z');
    expect(mostrarAvisoMudanza(ANTERIOR, '', ahora, NUEVA)).toBe(true);
    expect(mostrarAvisoMudanza(ANTERIOR, new Date(ahora.getTime() - 3 * DIA).toISOString(), ahora, NUEVA)).toBe(false);
    expect(mostrarAvisoMudanza(ANTERIOR, new Date(ahora.getTime() - DIAS_SIN_AVISO * DIA).toISOString(), ahora, NUEVA)).toBe(true);
    expect(mostrarAvisoMudanza(ANTERIOR, 'fecha rota', ahora, NUEVA)).toBe(true);
  });

  it('en la dirección nueva no se avisa la mudanza', () => {
    expect(mostrarAvisoMudanza(NUEVA, '', new Date(), NUEVA)).toBe(false);
    expect(mostrarAvisoMudanza('http://localhost:5173/', '', new Date(), NUEVA)).toBe(false);
  });

  it('solo acepta una dirección nueva segura y distinta de la anterior', () => {
    expect(direccionValida(NUEVA)).toBe(true);
    expect(direccionValida('http://licencias.ejemplo.dev/')).toBe(false);
    expect(direccionValida('https://rodolfoemanuelduran-dotcom.github.io/otra/')).toBe(false);
    expect(direccionValida('https://alguien:clave@licencias.ejemplo.dev/')).toBe(false);
    expect(direccionValida('javascript:alert(1)')).toBe(false);
  });

  it('"Traer mis datos" aparece en la dirección nueva solo si todavía no hay nada', () => {
    expect(enDireccionAnterior(ANTERIOR)).toBe(true);
    expect(mostrarTraerDatos(NUEVA, false)).toBe(true);
    expect(mostrarTraerDatos(NUEVA, true)).toBe(false);
    expect(mostrarTraerDatos(ANTERIOR, false)).toBe(false);
  });
});

describe('los datos llegan completos', () => {
  it('una copia de la versión publicada hoy abre en la app nueva', async () => {
    await publicada.guardarConfig({ consentimiento: true });
    await publicada.guardarRegistro('docente', 'perfil', PERFIL);
    await publicada.guardarRegistro('licencia', LICENCIA.id, LICENCIA);
    const archivo = await publicada.exportarBackup('Mudanza-de-prueba-7');

    await borrarTodo(); // la dirección nueva empieza vacía
    await guardarConfig({ consentimiento: true });
    expect(await importarBackup(archivo, 'Mudanza-de-prueba-7')).toBe(2);
    expect(await leerRegistro('docente', 'perfil')).toEqual(PERFIL);
    expect((await listarRegistros('licencia'))[0]).toEqual(LICENCIA);
  });

  it('con contraseña y huella: llegan los datos, no la huella ni el cifrado del otro lado', async () => {
    await guardarConfig({ consentimiento: true });
    await guardarRegistro('docente', 'perfil', PERFIL);
    await guardarRegistro('licencia', LICENCIA.id, LICENCIA);
    await activarCifrado('Clave-de-siempre-9');
    await guardarConfig({ huella: { id: 'aaaa', sal: 'bbbb', envuelta: { iv: 'cc', data: 'dd' } } as never });
    const archivo = await exportarBackup('Clave-de-siempre-9');
    expect(archivo).not.toContain('28999111');

    bloquear();
    await borrarTodo();
    await guardarConfig({ consentimiento: true });
    expect(await importarBackup(archivo, 'Clave-de-siempre-9')).toBe(2);
    const c = await leerConfig();
    expect(c.huella).toBeNull();
    expect(c.cifrado).toBe(false);
    expect((await listarRegistros('licencia'))[0]).toEqual(LICENCIA);
  });

  it('quien entra con contraseña descarga en un toque y abre allá con su contraseña de siempre', async () => {
    // Datos guardados con la versión publicada hoy y una contraseña corta de las de antes.
    await publicada.guardarConfig({ consentimiento: true });
    await publicada.guardarRegistro('docente', 'perfil', PERFIL);
    await publicada.guardarRegistro('licencia', LICENCIA.id, LICENCIA);
    await publicada.activarCifrado('laura1');
    publicada.bloquear();

    await desbloquear('laura1'); // la versión nueva abre igual
    const archivo = await exportarConClaveActual();
    expect(archivo).not.toContain('28999111');

    bloquear();
    await borrarTodo();
    await guardarConfig({ consentimiento: true });
    await expect(importarBackup(archivo, 'otra')).rejects.toThrow('Contraseña incorrecta');
    expect(await importarBackup(archivo, 'laura1')).toBe(2);
    expect(await leerRegistro('docente', 'perfil')).toEqual(PERFIL);
    expect((await listarRegistros('licencia'))[0]).toEqual(LICENCIA);
  });

  it('sin entrar no se puede descargar con la clave actual', async () => {
    await guardarRegistro('docente', 'perfil', PERFIL);
    await expect(exportarConClaveActual()).rejects.toThrow('Entrá con tu contraseña');
  });

  it('con la contraseña equivocada no se guarda nada', async () => {
    await guardarRegistro('docente', 'perfil', PERFIL);
    const archivo = await exportarBackup('Mudanza-de-prueba-7');
    await borrarTodo();
    await expect(importarBackup(archivo, 'otra-cosa-123')).rejects.toThrow('Contraseña incorrecta');
    expect(await listarRegistros('docente')).toEqual([]);
  });
});

describe('sitio nuevo', () => {
  const leer = (f: string) => readFileSync(new URL('../../' + f, import.meta.url), 'utf8');

  it('los encabezados repiten la CSP de la página y suman lo que solo un encabezado puede hacer', () => {
    const meta = /http-equiv="Content-Security-Policy" content="([^"]+)"/.exec(leer('index.html'))![1];
    const h = leer('public/_headers');
    const csp = /Content-Security-Policy: (.+)/.exec(h)![1].trim();
    expect(csp).toBe(`${meta}; frame-ancestors 'none'`);
    // El service worker baja la app con fetch: con connect-src 'none' no podría guardarla para usar sin internet.
    expect(csp).toContain("connect-src 'self'");
    for (const e of ['X-Frame-Options: DENY', 'X-Content-Type-Options: nosniff', 'Referrer-Policy: no-referrer', 'Strict-Transport-Security:', 'publickey-credentials-get=(self)'])
      expect(h).toContain(e);
    expect(h).toMatch(/\/sw\.js\s+Cache-Control: no-cache/);
  });

  it('Cloudflare publica la carpeta que arma Vite y con un Node que Vite acepta', () => {
    const w = JSON.parse(leer('wrangler.jsonc').replace(/^\s*\/\/.*$/gm, ''));
    expect(w.assets.directory).toBe('./dist');
    expect(w.main).toBeUndefined(); // solo archivos, sin código en el servidor
    expect(Number(leer('.node-version').trim())).toBeGreaterThanOrEqual(22);
  });
});
