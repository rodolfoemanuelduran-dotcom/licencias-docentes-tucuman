/**
 * Los docentes que ya usan la app no pueden perder el acceso al actualizar:
 * los datos y la contraseña guardados con la versión publicada tienen que abrir igual con la nueva.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import * as publicada from './legado/db-publicada';
import { bloquear, borrarTodo, contraseñaDebil, desbloquear, estaBloqueada, guardarRegistro, importarBackup, leerConfig, leerRegistro, listarRegistros } from '../../src/lib/db';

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
  observaciones: 'Observación larga de prueba. '.repeat(100),
  adjuntos: [{ id: 'adj1', nombre: 'certificado.jpg', tipo: 'imagen', mime: 'image/jpeg', datos: '/9j/4AAQSkZJRgABAQ==' }],
  codigoSesop: '',
  sesop: { avisoEscuela: false, concurrioPrimerDia: false, certificadoOk: false },
  copias: 1,
};

async function guardarConVersionPublicada() {
  await publicada.guardarConfig({ consentimiento: true });
  await publicada.guardarRegistro('docente', 'perfil', PERFIL);
  await publicada.guardarRegistro('docente', 'usos', { '51f': 2 });
  await publicada.guardarRegistro('licencia', LICENCIA.id, LICENCIA);
}

beforeEach(async () => {
  publicada.bloquear();
  bloquear();
  await borrarTodo();
});

describe('actualizar desde la versión publicada', () => {
  it('sin contraseña: todo se lee igual', async () => {
    await guardarConVersionPublicada();
    expect(await estaBloqueada()).toBe(false);
    expect((await leerConfig()).consentimiento).toBe(true);
    expect(await leerRegistro('docente', 'perfil')).toEqual(PERFIL);
    expect(await listarRegistros('licencia')).toEqual([LICENCIA]);
  });

  it('con una contraseña débil de antes: entra igual, sin cambiarla, y solo se le avisa', async () => {
    await guardarConVersionPublicada();
    await publicada.activarCifrado('12345678');
    expect(await estaBloqueada()).toBe(true);
    await desbloquear('12345678');
    expect(await estaBloqueada()).toBe(false);
    expect(contraseñaDebil()).toBe(true);
    expect(await leerRegistro('docente', 'perfil')).toEqual(PERFIL);
    expect(await listarRegistros('licencia')).toEqual([LICENCIA]);
    await guardarRegistro('docente', 'usos', { '51f': 3 });
    expect(await leerRegistro('docente', 'usos')).toEqual({ '51f': 3 });
  });

  it('con una contraseña buena no muestra el aviso', async () => {
    await guardarConVersionPublicada();
    await publicada.activarCifrado('Laura-escuela-2026');
    await desbloquear('Laura-escuela-2026');
    expect(contraseñaDebil()).toBe(false);
  });

  it('una copia de seguridad hecha con la versión publicada se restaura completa, aunque su contraseña sea débil', async () => {
    await guardarConVersionPublicada();
    const copia = await publicada.exportarBackup('1234');
    await borrarTodo();
    expect(await importarBackup(copia, '1234')).toBe(3);
    expect(await leerRegistro('docente', 'perfil')).toEqual(PERFIL);
    expect(await listarRegistros('licencia')).toEqual([LICENCIA]);
  });
});
