/**
 * Entrar con huella o cara. Se simula el lector del celular: guarda un secreto por credencial
 * y solo lo usa si "reconoce" a la persona. Datos inventados.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  activarCifrado,
  activarHuella,
  bd,
  bloquear,
  borrarTodo,
  cambiarClave,
  desbloquear,
  desbloquearConHuella,
  estaBloqueada,
  guardarRegistro,
  leerConfig,
  listarRegistros,
  quitarHuella,
} from '../../src/lib/db';
import { huellaDisponible } from '../../src/lib/huella';
import { aBase64, derivarBytes } from '../../src/lib/cripto';

interface Lector {
  prfAlCrear: boolean;
  prfAlUsar: boolean;
  reconoce: boolean;
  creadas: number;
}
let lector: Lector;
const secretos = new Map<string, Uint8Array>();

const hmac = async (k: Uint8Array, sal: BufferSource) =>
  new Uint8Array(await crypto.subtle.sign('HMAC', await crypto.subtle.importKey('raw', k as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']), sal));
const clave = (b: ArrayBuffer | ArrayBufferView) => Buffer.from(b instanceof ArrayBuffer ? new Uint8Array(b) : new Uint8Array(b.buffer, b.byteOffset, b.byteLength)).toString('hex');
const noPermitido = () => Object.assign(new Error('The operation either timed out or was not allowed.'), { name: 'NotAllowedError' });

function credencial(id: Uint8Array, prf: { enabled?: boolean; results?: { first: Uint8Array } } | undefined) {
  return { rawId: id.buffer, getClientExtensionResults: () => (prf ? { prf } : {}) };
}

beforeEach(async () => {
  lector = { prfAlCrear: true, prfAlUsar: true, reconoce: true, creadas: 0 };
  secretos.clear();
  vi.stubGlobal('window', globalThis);
  vi.stubGlobal('PublicKeyCredential', { isUserVerifyingPlatformAuthenticatorAvailable: async () => true });
  vi.stubGlobal('navigator', {
    credentials: {
      async create({ publicKey }: { publicKey: PublicKeyCredentialCreationOptions }) {
        if (!lector.reconoce) throw noPermitido();
        lector.creadas++;
        const id = crypto.getRandomValues(new Uint8Array(16));
        const k = crypto.getRandomValues(new Uint8Array(32));
        if (lector.prfAlUsar) secretos.set(clave(id), k);
        const sal = (publicKey.extensions as { prf: { eval: { first: BufferSource } } }).prf.eval.first;
        if (!lector.prfAlUsar) return credencial(id, { enabled: false });
        return credencial(id, lector.prfAlCrear ? { enabled: true, results: { first: await hmac(k, sal) } } : { enabled: true });
      },
      async get({ publicKey }: { publicKey: PublicKeyCredentialRequestOptions }) {
        if (!lector.reconoce) throw noPermitido();
        const id = publicKey.allowCredentials![0].id as ArrayBufferView;
        const k = secretos.get(clave(id));
        if (!k) throw noPermitido();
        const sal = (publicKey.extensions as { prf: { eval: { first: BufferSource } } }).prf.eval.first;
        return credencial(new Uint8Array(16), { results: { first: await hmac(k, sal) } });
      },
    },
  });
  bloquear();
  await borrarTodo();
  await guardarRegistro('docente', 'perfil', { apellido: 'Inventada', dni: '27333444' });
  await activarCifrado('Clave-de-prueba-9');
});

describe('entrar con huella o cara', () => {
  it('se activa con la contraseña y después abre la app sin escribirla', async () => {
    expect(await huellaDisponible()).toBe(true);
    await activarHuella('Clave-de-prueba-9');
    bloquear();
    expect(await estaBloqueada()).toBe(true);
    await desbloquearConHuella();
    expect(await estaBloqueada()).toBe(false);
    expect(await listarRegistros('docente')).toEqual([{ apellido: 'Inventada', dni: '27333444' }]);
  });

  it('la contraseña sigue sirviendo con la huella activada', async () => {
    await activarHuella('Clave-de-prueba-9');
    bloquear();
    await desbloquear('Clave-de-prueba-9');
    expect(await estaBloqueada()).toBe(false);
  });

  it('funciona con lectores que entregan el secreto recién al usarlos (como Samsung)', async () => {
    lector.prfAlCrear = false;
    await activarHuella('Clave-de-prueba-9');
    bloquear();
    await desbloquearConHuella();
    expect(await estaBloqueada()).toBe(false);
  });

  it('en un dispositivo que no lo permite, avisa y no cambia nada', async () => {
    lector.prfAlUsar = false;
    await expect(activarHuella('Clave-de-prueba-9')).rejects.toThrow(/no permite/);
    expect((await leerConfig()).huella).toBeNull();
    bloquear();
    await desbloquear('Clave-de-prueba-9');
    expect(await estaBloqueada()).toBe(false);
  });

  it('con una contraseña equivocada no se activa ni se crea nada en el celular', async () => {
    await expect(activarHuella('otra-cosa-1')).rejects.toThrow('Contraseña incorrecta.');
    expect(lector.creadas).toBe(0);
  });

  it('si no reconoce la huella, explica en castellano y la contraseña abre igual', async () => {
    await activarHuella('Clave-de-prueba-9');
    bloquear();
    lector.reconoce = false;
    await expect(desbloquearConHuella()).rejects.toThrow(/usá tu contraseña/);
    expect(await estaBloqueada()).toBe(true);
    await desbloquear('Clave-de-prueba-9');
    expect(await estaBloqueada()).toBe(false);
  });

  it('al cambiar la contraseña se desactiva la huella, y la contraseña nueva abre', async () => {
    await activarHuella('Clave-de-prueba-9');
    await cambiarClave('Clave-de-prueba-9', 'Nueva-clave-de-prueba-2');
    expect((await leerConfig()).huella).toBeNull();
    bloquear();
    await desbloquear('Nueva-clave-de-prueba-2');
    expect(await estaBloqueada()).toBe(false);
  });

  it('quitarla vuelve a la contraseña sola', async () => {
    await activarHuella('Clave-de-prueba-9');
    await quitarHuella();
    bloquear();
    await expect(desbloquearConHuella()).rejects.toThrow();
    await desbloquear('Clave-de-prueba-9');
    expect(await estaBloqueada()).toBe(false);
  });

  it('quien copie la base sin la huella no encuentra la clave ni los datos', async () => {
    await activarHuella('Clave-de-prueba-9');
    const crudo = JSON.stringify([await bd.meta.toArray(), await bd.registros.toArray()]);
    expect(crudo).not.toContain('27333444');
    expect(crudo).not.toContain('Clave-de-prueba-9');
    const c = await leerConfig();
    const claveDeDatos = aBase64(await derivarBytes('Clave-de-prueba-9', c.sal, c.iteraciones));
    expect(crudo).not.toContain(claveDeDatos);
  });
});
