import { useEffect, useState } from 'react';
import type { Contexto } from '../App';
import { contraseñaDebil, guardarConfig, listarRegistros } from '../lib/db';
import { buscarTipo } from '../lib/catalogo';
import { VERSION } from '../lib/actualizacion';
import { categoriaDe, type Licencia } from '../types';
import { Aviso } from '../components/ui';
import { debeRecordarCopia } from '../lib/almacenamiento';
import { useInstalacion } from '../lib/instalar';
import { mostrarAvisoMudanza, mostrarTraerDatos, ofrecerInstalar } from '../lib/mudanza';

const BOTONES = [
  { id: 'nueva', texto: 'Nueva licencia', sub: 'Completá el parte y descargá el PDF', icono: '📝' },
  { id: 'mis', texto: 'Mis licencias', sub: 'Tu historial en este dispositivo', icono: '📁' },
  { id: 'guia', texto: '¿Qué licencia me corresponde?', sub: 'Respondé unas preguntas y te orienta', icono: '🧭' },
  { id: 'disponibles', texto: 'Mis disponibles', sub: 'Cuántos días te quedan de cada licencia', icono: '📊' },
  { id: 'info', texto: 'Información', sub: 'Tipos de licencia, requisitos y documentación', icono: 'ℹ️' },
  { id: 'cuenta', texto: 'Cuenta', sub: 'Tus datos, seguridad y copia de seguridad', icono: '👤' },
];

export default function Inicio({ ctx }: { ctx: Contexto }) {
  const [borrador, setBorrador] = useState<Licencia | null>(null);
  const [licencias, setLicencias] = useState<Licencia[]>([]);
  const [cargadas, setCargadas] = useState(false);
  const inst = useInstalacion();
  useEffect(() => {
    listarRegistros<Licencia>('licencia').then((ls) => {
      setLicencias(ls);
      setCargadas(true);
      const b = ls.filter((l) => l.estado === 'borrador').sort((a, b) => b.actualizadaEn.localeCompare(a.actualizadaEn))[0];
      setBorrador(b ?? null);
    });
  }, []);

  const finales = licencias.filter((l) => l.estado === 'final');
  const ultimoCambio = licencias.map((l) => l.actualizadaEn).sort().pop() ?? '';
  const recordarCopia = debeRecordarCopia(ctx.config.ultimaCopia, ultimoCambio, finales.length > 0);
  const href = window.location.href;
  const avisoMudanza = mostrarAvisoMudanza(href, ctx.config.avisoMudanza);
  const hayDatos = licencias.length > 0 || !!(ctx.docente.dni || ctx.docente.apellido || ctx.docente.nombres);
  const traerDatos = cargadas && mostrarTraerDatos(href, hayDatos);
  const masTarde = async () => {
    await guardarConfig({ avisoMudanza: new Date().toISOString() });
    await ctx.recargar();
  };
  const saludSinClave = !ctx.config.cifrado && licencias.some((l) => l.adjuntos?.some((a) => categoriaDe(a) !== 'otro'));

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h2 className="text-2xl font-bold">¡Hola{ctx.docente.nombres ? `, ${ctx.docente.nombres.split(' ')[0]}` : ''}!</h2>
      <p className="text-base text-slate-700">Tocá una opción para empezar.</p>
      {avisoMudanza && (
        <Aviso>
          <span className="block font-bold">La app tiene dirección nueva</span>
          Es la misma app, separada de otras apps para cuidar mejor tus datos. Pasar tus licencias lleva un minuto.
          <span className="mt-2 grid gap-2 sm:grid-cols-2">
            <button className="btn-primario w-full" onClick={() => ctx.irA('mudanza')}>
              Pasar mis datos
            </button>
            <button className="btn-sec w-full" onClick={() => void masTarde()}>
              Más tarde
            </button>
          </span>
        </Aviso>
      )}
      {traerDatos && (
        <Aviso>
          <span className="block font-bold">¿Ya usabas la app en la dirección anterior?</span>
          Traé tus licencias y tus datos con el archivo que descargaste allá.
          <button className="btn-sec mt-2 w-full" onClick={() => ctx.irA('mudanza')}>
            Traer mis datos
          </button>
        </Aviso>
      )}
      {recordarCopia && (
        <Aviso tipo="alerta">
          <span className="block font-bold">Hacé una copia de seguridad</span>
          {ctx.config.ultimaCopia
            ? 'Cambiaste licencias desde tu última copia. '
            : 'Todavía no hiciste ninguna copia. '}
          Si se borran los datos del navegador o cambiás de celular, sin copia se pierde todo.
          <button className="btn-sec mt-2 w-full" onClick={() => ctx.irA('cuenta')}>
            Hacer la copia en Cuenta
          </button>
        </Aviso>
      )}
      {contraseñaDebil() && (
        <Aviso tipo="alerta">
          Tu contraseña es fácil de adivinar si alguien se lleva una copia de tus datos. Cuando quieras, podés cambiarla por una más larga: tus datos quedan igual.
          <button className="btn-sec mt-2 w-full" onClick={() => ctx.irA('cuenta')}>
            Cambiar la contraseña en Cuenta
          </button>
        </Aviso>
      )}
      {saludSinClave && (
        <Aviso tipo="alerta">
          Tenés certificados médicos guardados sin contraseña. Si otra persona usa este dispositivo, puede verlos.
          <button className="btn-sec mt-2 w-full" onClick={() => ctx.irA('cuenta')}>
            Activar una contraseña en Cuenta
          </button>
        </Aviso>
      )}
      {ofrecerInstalar(href) && !inst.instalada && (inst.puedeInstalar || inst.ios) && (
        <Aviso>
          <span className="block font-bold">Instalá la app</span>
          {inst.ios ? (
            <>
              En Safari tocá <strong>Compartir</strong> (el cuadrado con la flecha) y después <strong>Agregar a inicio</strong>. Instalada, el iPhone no borra tus datos aunque pases
              días sin abrirla.
            </>
          ) : (
            <>
              Queda como una aplicación más, anda sin internet y el navegador cuida mejor tus datos.
              <button className="btn-primario mt-2 w-full" onClick={() => void inst.instalar()}>
                Instalar la app
              </button>
            </>
          )}
        </Aviso>
      )}
      {borrador && (
        <button className="tarjeta w-full border-2 border-amber-400 bg-amber-50 text-left" onClick={() => ctx.irA('nueva/' + borrador.id)}>
          <span className="block text-base font-bold">Seguí donde dejaste</span>
          <span className="block text-base">Borrador: {buscarTipo(borrador.tipoId)?.nombre ?? 'licencia sin tipo'}</span>
        </button>
      )}
      <div className="grid gap-3 sm:grid-cols-2">
        {BOTONES.map((b) => (
          <button
            key={b.id}
            onClick={() => ctx.irA(b.id)}
            className="flex min-h-[96px] items-center gap-4 rounded-2xl border-2 border-marca-600/20 bg-white p-4 text-left shadow-sm hover:bg-marca-50"
          >
            <span className="text-4xl" aria-hidden>
              {b.icono}
            </span>
            <span>
              <span className="block text-lg font-bold text-marca-900">{b.texto}</span>
              <span className="block text-base text-slate-700">{b.sub}</span>
            </span>
          </button>
        ))}
      </div>
      <p className="text-center text-sm text-slate-600">Versión del {VERSION}</p>
    </div>
  );
}
