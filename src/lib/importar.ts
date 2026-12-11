/**
 * Limpieza de lo que trae una copia de seguridad antes de guardarlo.
 * Una copia puede venir de otra persona: se aceptan solo las formas que la app sabe usar
 * y se descartan firmas o adjuntos con contenido que no sea una imagen o un PDF.
 */
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const MIMES: Record<string, 'imagen' | 'pdf'> = { 'image/jpeg': 'imagen', 'image/png': 'imagen', 'application/pdf': 'pdf' };
const MAX_TEXTO = 20000;
const MAX_ADJUNTO = 15 * 1024 * 1024;

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/** Copia profunda que descarta claves peligrosas (__proto__, constructor, prototype) y textos gigantes. */
function limpiarValor(v: unknown, profundidad = 0): unknown {
  if (profundidad > 8) return undefined;
  if (typeof v === 'string') return v.length > MAX_TEXTO ? v.slice(0, MAX_TEXTO) : v;
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  if (typeof v === 'boolean' || v === null) return v;
  if (Array.isArray(v)) return v.slice(0, 200).map((x) => limpiarValor(x, profundidad + 1));
  if (esObjeto(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, x] of Object.entries(v)) {
      if (k === '__proto__' || k === 'constructor' || k === 'prototype') continue;
      out[k] = limpiarValor(x, profundidad + 1);
    }
    return out;
  }
  return undefined;
}

const firmaValida = (f: unknown): string => (typeof f === 'string' && f.length < 500_000 && BASE64.test(f) ? f : '');

function limpiarAdjunto(a: unknown): Record<string, unknown> | null {
  if (!esObjeto(a)) return null;
  const tipo = MIMES[String(a.mime)];
  if (!tipo || typeof a.datos !== 'string' || a.datos.length > MAX_ADJUNTO * 1.4 || !BASE64.test(a.datos)) return null;
  const limpio: Record<string, unknown> = { id: String(a.id ?? crypto.randomUUID()).slice(0, 100), nombre: String(a.nombre ?? 'adjunto').slice(0, 200), tipo, mime: a.mime, datos: a.datos };
  if (['certificado', 'sesop', 'otro'].includes(String(a.categoria))) limpio.categoria = a.categoria;
  return limpio;
}

function limpiarDocente(d: Record<string, unknown>): Record<string, unknown> {
  return { ...(limpiarValor({ ...d, firma: undefined }) as Record<string, unknown>), firma: firmaValida(d.firma) };
}

/** Devuelve el valor listo para guardar, o null si no tiene la forma esperada. */
export function limpiarImportado(tabla: 'docente' | 'licencia', id: string, valor: unknown): unknown {
  if (!esObjeto(valor)) return null;
  if (tabla === 'docente') {
    if (id === 'perfil') return limpiarDocente(valor);
    return limpiarValor(valor);
  }
  const limpio = limpiarValor(valor) as Record<string, unknown>;
  if ('adjuntos' in valor) limpio.adjuntos = Array.isArray(valor.adjuntos) ? valor.adjuntos.map(limpiarAdjunto).filter((x) => x !== null) : [];
  if ('docente' in valor) limpio.docente = esObjeto(valor.docente) ? limpiarDocente(valor.docente) : {};
  return limpio;
}
