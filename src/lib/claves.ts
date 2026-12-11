/**
 * Control de contraseñas. Con la copia de seguridad o el celular en la mano, alguien puede probar
 * contraseñas sin límite: una placa de video prueba miles por segundo aun con 600.000 iteraciones.
 * Por eso se rechazan las que se adivinan rápido (solo números, el DNI, el nombre, las más usadas).
 */
const COMUNES = [
  '12345678', '123456789', '1234567890', '87654321', '11111111', '00000000', '12341234', '11223344',
  'password', 'password1', 'contraseña', 'contrasena', 'qwertyui', 'qwerty123', 'asdfghjk', 'abcd1234', 'abc12345',
  'iloveyou', 'teamo123', 'tucuman', 'docente', 'docentes', 'escuela', 'licencia', 'licencias', 'maestra', 'maestro',
  'profesor', 'profesora', 'argentina', 'boquita', 'riverplate', 'sanmartin', 'atletico', 'messi', 'bocajuniors',
];

const sinAcentos = (s: string) => s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface DatosPersonales {
  dni?: string;
  apellido?: string;
  nombres?: string;
}

/** Devuelve un mensaje si la contraseña es débil, o null si está bien. */
export function problemaClave(clave: string, datos: DatosPersonales = {}): string | null {
  if (clave.length < 8) return 'La contraseña debe tener al menos 8 caracteres.';
  const c = sinAcentos(clave);
  if (/^\d+$/.test(clave)) return 'Una contraseña de solo números se adivina en pocas horas. Sumale letras.';
  if (/^(.)\1+$/.test(clave)) return 'La contraseña no puede ser un mismo carácter repetido.';
  const sinNumerosFinales = c.replace(/\d+$/, '');
  if (COMUNES.some((x) => c === x || sinNumerosFinales === x || c.startsWith(x) && c.length - x.length <= 4)) {
    return 'Esa contraseña está entre las más usadas: se adivina en minutos. Elegí otra.';
  }
  const dni = (datos.dni ?? '').replace(/\D/g, '');
  if (dni.length >= 6 && c.replace(/\D/g, '').includes(dni)) return 'No uses tu DNI en la contraseña: es lo primero que se prueba.';
  const palabras = [datos.apellido, datos.nombres].flatMap((x) => sinAcentos(x ?? '').split(/[^a-z]+/)).filter((p) => p.length >= 4);
  if (palabras.some((p) => c.includes(p))) return 'No uses tu nombre ni tu apellido en la contraseña: es lo primero que se prueba.';
  const letras = /[a-zñ]/i.test(clave);
  const numerosOSignos = /[^a-zA-ZñÑáéíóúÁÉÍÓÚüÜ]/.test(clave);
  if (clave.length < 12 && !(letras && numerosOSignos)) {
    return 'Usá al menos 12 caracteres, o mezclá letras con números o signos.';
  }
  return null;
}
