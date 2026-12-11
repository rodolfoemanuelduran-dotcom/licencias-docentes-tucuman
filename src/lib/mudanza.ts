/**
 * Mudanza de la app a una dirección propia, separada de las otras apps del autor.
 *
 * En la dirección anterior (GitHub Pages) todas las apps del autor comparten el mismo
 * "origen" del navegador: los datos guardados, la caché y la huella. En la dirección
 * nueva la app queda sola. Los datos no viajan por internet: el docente descarga su
 * copia cifrada acá y la abre allá.
 */

/** Servidor de la dirección anterior. */
export const HOST_ANTERIOR = 'rodolfoemanuelduran-dotcom.github.io';

/**
 * Dirección nueva de la app. Queda vacía hasta que el sitio nuevo exista: mientras
 * esté vacía, la app no muestra ningún aviso de mudanza.
 */
export const DIRECCION_NUEVA = 'https://licencias-docentes-tucuman.rodolfoemanuelduran.workers.dev/';

/** Días que se esconde el aviso cuando el docente toca "Más tarde". */
export const DIAS_SIN_AVISO = 14;

/** La dirección nueva sirve solo si es https y no es la anterior. */
export function direccionValida(dir: string): boolean {
  try {
    const u = new URL(dir);
    return u.protocol === 'https:' && u.hostname !== HOST_ANTERIOR && !u.username && !u.password;
  } catch {
    return false;
  }
}

export function enDireccionAnterior(href: string): boolean {
  try {
    return new URL(href).hostname === HOST_ANTERIOR;
  } catch {
    return false;
  }
}

/** En la dirección anterior: avisar que la app se muda, salvo que haya tocado "Más tarde" hace poco. */
export function mostrarAvisoMudanza(href: string, avisoMudanza: string, ahora: Date = new Date(), nueva: string = DIRECCION_NUEVA): boolean {
  if (!enDireccionAnterior(href) || !direccionValida(nueva)) return false;
  if (!avisoMudanza) return true;
  const t = Date.parse(avisoMudanza);
  if (Number.isNaN(t)) return true;
  return ahora.getTime() - t >= DIAS_SIN_AVISO * 86_400_000;
}

/** En la dirección nueva (o cualquier otra): ofrecer traer los datos cuando todavía no hay nada guardado. */
/** En la dirección anterior no se ofrece instalar: se instalaría la app vieja. */
export function ofrecerInstalar(href: string, nueva: string = DIRECCION_NUEVA): boolean {
  return !(enDireccionAnterior(href) && direccionValida(nueva));
}

export function mostrarTraerDatos(href: string, hayDatos: boolean): boolean {
  return !enDireccionAnterior(href) && !hayDatos;
}
