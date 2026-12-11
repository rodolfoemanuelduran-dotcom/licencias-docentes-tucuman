import Dexie, { type Table } from 'dexie';
import { limpiarImportado } from './importar';
import { problemaClave } from './claves';
import { ITERACIONES, aBase64, cifrar, claveDeSecreto, deBase64, derivarBytes, derivarClave, descifrar, importarClave, nuevaSal, type Sobre } from './cripto';
import { crearHuella, usarHuella, type DatosHuella } from './huella';

type Tabla = 'docente' | 'licencia';

interface Meta {
  k: string;
  v: unknown;
}
interface Registro {
  id: string;
  tabla: Tabla;
  ts: string;
  /** Objeto en claro, o un sobre AES-GCM si el cifrado está activado. */
  payload: unknown;
}

export interface Config {
  consentimiento: boolean;
  cifrado: boolean;
  sal: string;
  iteraciones: number;
  verificador: Sobre | null;
  bloqueoMin: number;
  /** Guardar datos personales y escuelas para precargarlos en la próxima licencia. */
  recordarDatos: boolean;
  /** Guardar la firma dibujada para reutilizarla. */
  recordarFirma: boolean;
  /** Fecha (ISO) de la última copia de seguridad exportada, o '' si nunca se hizo. */
  ultimaCopia: string;
  /** Entrada con huella o cara en este dispositivo: la clave de los datos, guardada con el secreto del lector. */
  huella: (DatosHuella & { envuelta: Sobre }) | null;
  /** Fecha (ISO) en que el docente tocó "Más tarde" en el aviso de mudanza, o '' si nunca. */
  avisoMudanza: string;
}

const CONFIG_INICIAL: Config = { consentimiento: false, cifrado: false, sal: '', iteraciones: ITERACIONES, verificador: null, bloqueoMin: 5, recordarDatos: true, recordarFirma: true, ultimaCopia: '', huella: null, avisoMudanza: '' };

class BD extends Dexie {
  meta!: Table<Meta, string>;
  registros!: Table<Registro, string>;
  constructor() {
    super('licencias-docentes');
    this.version(1).stores({ meta: 'k', registros: 'id, tabla' });
  }
}

export const bd = new BD();

let clave: CryptoKey | null = null;
/** La contraseña con que se abrió la app es fácil de adivinar. Solo se avisa: nunca se obliga a cambiarla. */
let claveDebil = false;

export function contraseñaDebil(): boolean {
  return clave !== null && claveDebil;
}

export async function leerConfig(): Promise<Config> {
  const m = await bd.meta.get('config');
  return { ...CONFIG_INICIAL, ...((m?.v as Partial<Config>) ?? {}) };
}

export async function guardarConfig(parcial: Partial<Config>): Promise<Config> {
  const c = { ...(await leerConfig()), ...parcial };
  await bd.meta.put({ k: 'config', v: c });
  return c;
}

export async function estaBloqueada(): Promise<boolean> {
  return (await leerConfig()).cifrado && clave === null;
}

export function bloquear(): void {
  clave = null;
}

export async function desbloquear(password: string): Promise<void> {
  const c = await leerConfig();
  if (!c.cifrado || !c.verificador) return;
  const k = await derivarClave(password, c.sal, c.iteraciones);
  try {
    await descifrar(k, c.verificador);
  } catch {
    throw new Error('Contraseña incorrecta.');
  }
  clave = k;
  claveDebil = problemaClave(password) !== null;
}

async function envolver(valor: unknown): Promise<unknown> {
  return clave ? cifrar(clave, valor) : valor;
}

async function abrir(r: Registro): Promise<unknown> {
  const p = r.payload as Sobre;
  if (clave && p && typeof p === 'object' && 'iv' in p && 'data' in p) return descifrar(clave, p);
  return r.payload;
}

/** Última escritura en curso: las lecturas la esperan para no ver datos viejos (p. ej. al salir de un borrador). */
let escrituras: Promise<unknown> = Promise.resolve();
/** Mientras se cifra o descifra todo, las escrituras nuevas esperan: si no, podrían quedar con la clave vieja. */
let reescritura: Promise<unknown> = Promise.resolve();

export function guardarRegistro(tabla: Tabla, id: string, valor: unknown): Promise<void> {
  const p = (async () => {
    await reescritura;
    if ((await leerConfig()).cifrado && !clave) throw new Error('La app está bloqueada.');
    await bd.registros.put({ id, tabla, ts: new Date().toISOString(), payload: await envolver(valor) });
  })();
  escrituras = Promise.all([escrituras, p.catch(() => undefined)]);
  return p;
}

export async function leerRegistro<T>(tabla: Tabla, id: string): Promise<T | undefined> {
  await escrituras;
  const r = await bd.registros.get(id);
  return r && r.tabla === tabla ? ((await abrir(r)) as T) : undefined;
}

export async function listarRegistros<T>(tabla: Tabla): Promise<T[]> {
  await escrituras;
  const rs = await bd.registros.where('tabla').equals(tabla).toArray();
  return Promise.all(rs.map((r) => abrir(r) as Promise<T>));
}

/** Espera los guardados pendientes: si no, un guardado automático tardío podría revivir lo que se borra. */
export async function borrarRegistro(id: string): Promise<void> {
  await escrituras;
  await bd.registros.delete(id);
}

export async function borrarTodo(): Promise<void> {
  await escrituras.catch(() => undefined);
  clave = null;
  await bd.delete();
  await bd.open();
}

/**
 * Vuelve a guardar todo con otra clave (o sin clave) y cambia la configuración en una sola operación.
 * Si la app se cierra a mitad de camino, queda todo como estaba antes: nunca registros cifrados
 * con una clave que la configuración no conoce.
 */
async function reescribir(nuevaClave: CryptoKey | null, cambios: Partial<Config>): Promise<void> {
  let listo!: () => void;
  const anterior = reescritura;
  reescritura = new Promise<void>((ok) => (listo = ok));
  try {
    await anterior;
    await escrituras;
    const todos = await bd.registros.toArray();
    const planos = await Promise.all(todos.map(async (r) => ({ r, v: await abrir(r) })));
    // El cifrado (Web Crypto) va fuera de la transacción: IndexedDB la cierra si espera algo ajeno a Dexie.
    const nuevos = await Promise.all(planos.map(async ({ r, v }) => ({ ...r, payload: nuevaClave ? await cifrar(nuevaClave, v) : v })));
    const config = { ...(await leerConfig()), ...cambios };
    await bd.transaction('rw', bd.registros, bd.meta, async () => {
      await bd.registros.bulkPut(nuevos);
      await bd.meta.put({ k: 'config', v: config });
    });
    clave = nuevaClave;
  } finally {
    listo();
  }
}

/** Activa el cifrado con contraseña propia y cifra todo lo que ya estaba guardado. */
export async function activarCifrado(password: string): Promise<void> {
  const sal = nuevaSal();
  const k = await derivarClave(password, sal, ITERACIONES);
  const verificador = await cifrar(k, { ok: true });
  await reescribir(k, { cifrado: true, sal, iteraciones: ITERACIONES, verificador, huella: null });
  claveDebil = problemaClave(password) !== null;
}

export async function desactivarCifrado(): Promise<void> {
  if (!clave) throw new Error('La app está bloqueada.');
  await reescribir(null, { cifrado: false, sal: '', verificador: null, huella: null });
}

export async function cambiarClave(actual: string, nueva: string): Promise<void> {
  await desbloquear(actual);
  const sal = nuevaSal();
  const k = await derivarClave(nueva, sal, ITERACIONES);
  const verificador = await cifrar(k, { ok: true });
  await reescribir(k, { sal, iteraciones: ITERACIONES, verificador, huella: null });
  claveDebil = problemaClave(nueva) !== null;
}

/**
 * Activa la entrada con huella o cara. Pide la contraseña una vez para guardar la clave de los datos
 * protegida por el lector. La contraseña sigue sirviendo siempre.
 */
export async function activarHuella(password: string): Promise<void> {
  const c = await leerConfig();
  if (!c.cifrado || !c.verificador) throw new Error('Primero protegé tus datos con una contraseña.');
  const bytes = await derivarBytes(password, c.sal, c.iteraciones);
  try {
    await descifrar(await importarClave(bytes), c.verificador);
  } catch {
    throw new Error('Contraseña incorrecta.');
  }
  const { secreto, ...datos } = await crearHuella();
  const envuelta = await cifrar(await claveDeSecreto(secreto), { k: aBase64(bytes) });
  await guardarConfig({ huella: { ...datos, envuelta } });
}

export async function quitarHuella(): Promise<void> {
  await guardarConfig({ huella: null });
}

/** Abre la app con la huella o la cara. Si algo falla, la contraseña sigue funcionando. */
export async function desbloquearConHuella(): Promise<void> {
  const c = await leerConfig();
  if (!c.cifrado || !c.verificador || !c.huella) throw new Error('La entrada con huella no está activada.');
  const secreto = await usarHuella(c.huella);
  let k: CryptoKey;
  try {
    const { k: guardada } = await descifrar<{ k: string }>(await claveDeSecreto(secreto), c.huella.envuelta);
    k = await importarClave(deBase64(guardada));
    await descifrar(k, c.verificador);
  } catch {
    throw new Error('No se pudo abrir con la huella o la cara. Entrá con tu contraseña.');
  }
  clave = k;
  claveDebil = false;
}

/** Copia de seguridad siempre cifrada con la contraseña que se elija para el archivo. */
export async function exportarBackup(password: string): Promise<string> {
  const todos = await bd.registros.toArray();
  const planos = await Promise.all(todos.map(async (r) => ({ id: r.id, tabla: r.tabla, ts: r.ts, valor: await abrir(r) })));
  const sal = nuevaSal();
  const k = await derivarClave(password, sal, ITERACIONES);
  const sobre = await cifrar(k, planos);
  await guardarConfig({ ultimaCopia: new Date().toISOString() });
  return JSON.stringify({ app: 'licencias-docentes-tucuman', v: 1, sal, iteraciones: ITERACIONES, ...sobre });
}

/**
 * Copia para la mudanza de quien ya entra con contraseña: se cifra con la misma clave de los datos,
 * así no tiene que inventar otra y en la app nueva la abre con su contraseña de siempre.
 */
export async function exportarConClaveActual(): Promise<string> {
  const c = await leerConfig();
  if (!c.cifrado || !clave) throw new Error('Entrá con tu contraseña para descargar tus datos.');
  const todos = await bd.registros.toArray();
  const planos = await Promise.all(todos.map(async (r) => ({ id: r.id, tabla: r.tabla, ts: r.ts, valor: await abrir(r) })));
  const sobre = await cifrar(clave, planos);
  await guardarConfig({ ultimaCopia: new Date().toISOString() });
  return JSON.stringify({ app: 'licencias-docentes-tucuman', v: 1, sal: c.sal, iteraciones: c.iteraciones, ...sobre });
}

export async function importarBackup(texto: string, password: string): Promise<number> {
  let b: { app?: string; sal?: unknown; iteraciones?: unknown; iv?: unknown; data?: unknown };
  try {
    b = JSON.parse(texto);
  } catch {
    throw new Error('Este archivo no es una copia de seguridad de la app.');
  }
  const it = Number(b?.iteraciones);
  if (b?.app !== 'licencias-docentes-tucuman' || typeof b.sal !== 'string' || typeof b.iv !== 'string' || typeof b.data !== 'string' || !Number.isInteger(it) || it < 100_000 || it > 10_000_000) {
    throw new Error('Este archivo no es una copia de seguridad de la app.');
  }
  const k = await derivarClave(password, b.sal, it);
  let planos: { id: string; tabla: Tabla; valor: unknown }[];
  try {
    planos = await descifrar(k, { iv: b.iv, data: b.data });
  } catch {
    throw new Error('Contraseña incorrecta o archivo dañado.');
  }
  const validos = (Array.isArray(planos) ? planos : [])
    .filter((p) => p && (p.tabla === 'docente' || p.tabla === 'licencia') && typeof p.id === 'string' && /^[\w-]{1,100}$/.test(p.id))
    .map((p) => ({ ...p, valor: limpiarImportado(p.tabla, p.id, p.valor) }))
    .filter((p) => p.valor !== null);
  if (!validos.length) throw new Error('La copia no tiene datos para restaurar.');
  for (const p of validos) await guardarRegistro(p.tabla, p.id, p.valor);
  return validos.length;
}
