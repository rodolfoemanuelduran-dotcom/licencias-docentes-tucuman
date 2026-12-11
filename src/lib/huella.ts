/**
 * Entrar con huella o cara (WebAuthn con la extensión PRF).
 * El lector del celular o de la computadora entrega un secreto solo después de reconocer la huella o la cara,
 * y con ese secreto se guarda una copia protegida de la clave de los datos. Nada de la huella sale del dispositivo.
 * La contraseña sigue funcionando siempre: esto es un atajo, no un reemplazo.
 */
import { aBase64, deBase64 } from './cripto';

export interface DatosHuella {
  /** Identificador de la credencial creada en este dispositivo. */
  id: string;
  /** Sal que se le pasa al lector: con la misma huella y la misma sal, el secreto es siempre el mismo. */
  sal: string;
}

const b64url = (b: Uint8Array) => aBase64(b).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const deB64url = (s: string) => deBase64(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));

type ConPRF = { prf?: { enabled?: boolean; results?: { first?: ArrayBuffer | ArrayBufferView } } };

function secretoDe(cred: Credential | null): Uint8Array | null {
  const r = (cred as PublicKeyCredential | null)?.getClientExtensionResults?.() as ConPRF | undefined;
  const first = r?.prf?.results?.first;
  if (!first) return null;
  return first instanceof ArrayBuffer ? new Uint8Array(first) : new Uint8Array(first.buffer, first.byteOffset, first.byteLength);
}

/** ¿Este dispositivo tiene lector de huella o de cara que la página pueda usar? */
export async function huellaDisponible(): Promise<boolean> {
  try {
    if (typeof window === 'undefined' || !window.PublicKeyCredential || !navigator.credentials) return false;
    return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
  } catch {
    return false;
  }
}

/** Los errores del navegador vienen en inglés y con nombres técnicos. */
function enCastellano(e: unknown): Error {
  const nombre = (e as Error)?.name;
  if (nombre === 'NotAllowedError' || nombre === 'AbortError') return new Error('Se canceló o no se reconoció. Probá de nuevo o usá tu contraseña.');
  if (nombre === 'SecurityError' || nombre === 'NotSupportedError') return new Error('Este navegador no permite usar la huella o la cara acá. Seguí usando tu contraseña.');
  return e instanceof Error ? e : new Error('No se pudo usar la huella o la cara.');
}

async function pedirSecreto(d: DatosHuella): Promise<Uint8Array> {
  const cred = await navigator.credentials.get({
    publicKey: {
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      allowCredentials: [{ type: 'public-key', id: deB64url(d.id) as BufferSource }],
      userVerification: 'required',
      timeout: 60_000,
      extensions: { prf: { eval: { first: deBase64(d.sal) as BufferSource } } } as AuthenticationExtensionsClientInputs,
    },
  }).catch((e) => {
    throw enCastellano(e);
  });
  const s = secretoDe(cred);
  if (!s) throw new Error('Este dispositivo no permite abrir tus datos con la huella o la cara.');
  return s;
}

/** Crea la credencial y devuelve el secreto. Puede pedir la huella dos veces: algunos lectores no lo dan al crear. */
export async function crearHuella(): Promise<DatosHuella & { secreto: Uint8Array }> {
  const sal = crypto.getRandomValues(new Uint8Array(32));
  const cred = (await navigator.credentials.create({
    publicKey: {
      rp: { name: 'Licencias Docentes' },
      user: { id: crypto.getRandomValues(new Uint8Array(16)), name: 'docente', displayName: 'Mis licencias' },
      challenge: crypto.getRandomValues(new Uint8Array(32)),
      pubKeyCredParams: [
        { type: 'public-key', alg: -7 },
        { type: 'public-key', alg: -257 },
      ],
      authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'preferred' },
      timeout: 60_000,
      extensions: { prf: { eval: { first: sal } } } as AuthenticationExtensionsClientInputs,
    },
  }).catch((e) => {
    throw enCastellano(e);
  })) as PublicKeyCredential | null;
  if (!cred) throw new Error('No se pudo activar.');
  const datos = { id: b64url(new Uint8Array(cred.rawId)), sal: aBase64(sal) };
  const enCreacion = secretoDe(cred);
  if (enCreacion) return { ...datos, secreto: enCreacion };
  const r = cred.getClientExtensionResults() as ConPRF;
  if (r.prf?.enabled === false) throw new Error('Este dispositivo no permite abrir tus datos con la huella o la cara. Seguí usando tu contraseña.');
  return { ...datos, secreto: await pedirSecreto(datos) };
}

export const usarHuella = pedirSecreto;
