/**
 * Pide al navegador que no borre los datos de la app cuando le falta espacio o la app no se usa.
 * Safari (iPhone) borra lo guardado por sitios no instalados después de unos 7 días sin abrirlos;
 * instalada en la pantalla de inicio y con este permiso, los datos quedan.
 */
export async function pedirPersistencia(): Promise<boolean> {
  try {
    if (!navigator.storage?.persist) return false;
    if (await navigator.storage.persisted()) return true;
    return await navigator.storage.persist();
  } catch {
    return false;
  }
}

/** true si el navegador ya prometió no borrar los datos por su cuenta. */
export async function datosPersistentes(): Promise<boolean> {
  try {
    return (await navigator.storage?.persisted?.()) ?? false;
  } catch {
    return false;
  }
}

/** Días sin copia de seguridad a partir de los cuales se recuerda hacer una. */
export const DIAS_RECORDAR_COPIA = 30;

/**
 * Indica si conviene recordar la copia de seguridad: hay licencias terminadas y nunca se exportó una copia,
 * o la última es más vieja que el plazo y hubo cambios después.
 */
export function debeRecordarCopia(ultimaCopia: string, ultimoCambio: string, hayLicencias: boolean, ahora = new Date()): boolean {
  if (!hayLicencias) return false;
  if (!ultimaCopia) return true;
  if (ultimoCambio && ultimoCambio <= ultimaCopia) return false;
  const dias = (ahora.getTime() - new Date(ultimaCopia).getTime()) / 86_400_000;
  return dias >= DIAS_RECORDAR_COPIA;
}
