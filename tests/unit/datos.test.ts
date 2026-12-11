import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activarCifrado,
  bd,
  bloquear,
  borrarRegistro,
  borrarTodo,
  cambiarClave,
  desbloquear,
  exportarBackup,
  guardarRegistro,
  importarBackup,
  leerConfig,
  listarRegistros,
} from '../../src/lib/db';
import { debeRecordarCopia } from '../../src/lib/almacenamiento';

beforeEach(async () => {
  vi.restoreAllMocks();
  await borrarTodo();
});

describe('cifrado sin pérdida de datos', () => {
  it('si activar la contraseña se corta a mitad, los datos siguen legibles como antes', async () => {
    await guardarRegistro('licencia', 'a1', { dni: '222' });
    vi.spyOn(bd.meta, 'put').mockRejectedValueOnce(new Error('corte de luz'));
    await expect(activarCifrado('clave-segura-1')).rejects.toThrow();
    expect((await leerConfig()).cifrado).toBe(false);
    expect(await listarRegistros('licencia')).toEqual([{ dni: '222' }]);
    expect(JSON.stringify(await bd.registros.toArray())).toContain('222');
  });

  it('si cambiar la contraseña se corta, sigue andando la contraseña vieja', async () => {
    await guardarRegistro('licencia', 'a1', { dni: '333' });
    await activarCifrado('clave-vieja-1');
    vi.spyOn(bd.meta, 'put').mockRejectedValueOnce(new Error('corte'));
    await expect(cambiarClave('clave-vieja-1', 'clave-nueva-1')).rejects.toThrow();
    bloquear();
    await desbloquear('clave-vieja-1');
    expect(await listarRegistros('licencia')).toEqual([{ dni: '333' }]);
  });

  it('un guardado hecho mientras se activa la contraseña queda cifrado y legible', async () => {
    await guardarRegistro('licencia', 'a1', { dni: '444' });
    const activar = activarCifrado('clave-segura-2');
    const guardado = guardarRegistro('licencia', 'a2', { dni: '555' });
    await Promise.all([activar, guardado]);
    expect(JSON.stringify(await bd.registros.toArray())).not.toMatch(/444|555/);
    const todos = await listarRegistros<{ dni: string }>('licencia');
    expect(todos.map((x) => x.dni).sort()).toEqual(['444', '555']);
  });

  it('borrar espera los guardados pendientes y no revive la licencia', async () => {
    void guardarRegistro('licencia', 'b1', { dni: '666' });
    await borrarRegistro('b1');
    expect(await listarRegistros('licencia')).toEqual([]);
  });
});

describe('copia de seguridad', () => {
  it('exporta, anota la fecha y restaura con la contraseña de la copia', async () => {
    await guardarRegistro('licencia', 'c1', { dni: '777' });
    expect((await leerConfig()).ultimaCopia).toBe('');
    const txt = await exportarBackup('copia-segura-1');
    expect((await leerConfig()).ultimaCopia).not.toBe('');
    expect(txt).not.toContain('777');
    await borrarTodo();
    await expect(importarBackup(txt, 'otra-clave-x')).rejects.toThrow('Contraseña incorrecta');
    expect(await importarBackup(txt, 'copia-segura-1')).toBe(1);
    expect(await listarRegistros('licencia')).toEqual([{ dni: '777' }]);
  });

  it('rechaza archivos que no son copias de la app', async () => {
    await expect(importarBackup('esto no es json', 'x')).rejects.toThrow('no es una copia');
    await expect(importarBackup(JSON.stringify({ app: 'otra' }), 'x')).rejects.toThrow('no es una copia');
    const raro = JSON.stringify({ app: 'licencias-docentes-tucuman', sal: 'AAAA', iteraciones: 1, iv: 'AAAA', data: 'AAAA' });
    await expect(importarBackup(raro, 'x')).rejects.toThrow('no es una copia');
  });
});

describe('recordatorio de copia', () => {
  const ahora = new Date('2026-12-11T12:00:00Z');
  it('no recuerda si no hay licencias terminadas', () => expect(debeRecordarCopia('', '', false, ahora)).toBe(false));
  it('recuerda si nunca se hizo copia', () => expect(debeRecordarCopia('', '2026-12-10T10:00:00Z', true, ahora)).toBe(true));
  it('no recuerda si no hubo cambios desde la copia', () => expect(debeRecordarCopia('2026-01-01T00:00:00Z', '2025-12-31T00:00:00Z', true, ahora)).toBe(false));
  it('recuerda con cambios y una copia de más de 30 días', () => expect(debeRecordarCopia('2026-10-01T00:00:00Z', '2026-12-01T00:00:00Z', true, ahora)).toBe(true));
  it('no insiste si la copia es reciente', () => expect(debeRecordarCopia('2026-12-05T00:00:00Z', '2026-12-10T00:00:00Z', true, ahora)).toBe(false));
});
