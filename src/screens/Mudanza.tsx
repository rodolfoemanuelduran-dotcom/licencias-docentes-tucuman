import { useState } from 'react';
import type { Contexto } from '../App';
import { exportarBackup, exportarConClaveActual, importarBackup } from '../lib/db';
import { descargarCopia } from '../lib/archivo';
import { problemaClave } from '../lib/claves';
import { hoyISO } from '../lib/saldos';
import { DIRECCION_NUEVA, direccionValida, enDireccionAnterior } from '../lib/mudanza';
import { Aviso, Campo } from '../components/ui';

/**
 * Pasar los datos de la dirección anterior a la nueva, sin que viajen por internet:
 * en la anterior se descarga la copia cifrada; en la nueva se abre con la misma contraseña.
 */
export default function Mudanza({ ctx }: { ctx: Contexto }) {
  const salir = enDireccionAnterior(window.location.href);
  return salir && direccionValida(DIRECCION_NUEVA) ? <Salir ctx={ctx} /> : <Traer ctx={ctx} />;
}

function useTrabajo() {
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState('');
  async function correr(f: () => Promise<void>) {
    setTrabajando(true);
    setError('');
    try {
      await f();
    } catch (e) {
      setError((e as Error).message || 'Algo salió mal.');
    } finally {
      setTrabajando(false);
    }
  }
  return { trabajando, error, correr };
}

function Paso({ n, titulo, children }: { n: number; titulo: string; children: React.ReactNode }) {
  return (
    <section className="tarjeta space-y-3">
      <h3 className="text-lg font-bold">
        <span className="mr-2 inline-flex h-8 w-8 items-center justify-center rounded-full bg-marca-600 text-white" aria-hidden>
          {n}
        </span>
        {titulo}
      </h3>
      {children}
    </section>
  );
}

function Salir({ ctx }: { ctx: Contexto }) {
  const [clave, setClave] = useState('');
  const [bajado, setBajado] = useState('');
  const { trabajando, error, correr } = useTrabajo();

  const conClave = ctx.config.cifrado;
  const bajar = () =>
    correr(async () => {
      let texto: string;
      if (conClave) {
        texto = await exportarConClaveActual();
      } else {
        const debil = problemaClave(clave, ctx.docente);
        if (debil) throw new Error(`Contraseña del archivo: ${debil}`);
        texto = await exportarBackup(clave);
      }
      const nombre = `copia-licencias-${hoyISO()}.json`;
      descargarCopia(texto, nombre);
      setBajado(nombre);
      await ctx.recargar();
    });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h2 className="text-2xl font-bold">Pasar tus datos a la dirección nueva</h2>
      <p className="text-base">
        La app ahora tiene su propia dirección, separada de otras apps, para cuidar mejor tus datos. Es la misma app y lleva un minuto. Tus datos no viajan por
        internet: el archivo queda en tu celular o computadora.
      </p>

      <Paso n={1} titulo="Descargá tus datos">
        {conClave ? (
          <p className="text-base">El archivo sale protegido con tu contraseña de siempre. En la app nueva la vas a escribir para abrirlo.</p>
        ) : (
          <Campo etiqueta="Contraseña para el archivo" ayuda="Inventá una y anotala: la vas a escribir en la app nueva para abrir el archivo.">
            {(p) => <input {...p} type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} />}
          </Campo>
        )}
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="btn-primario w-full" disabled={trabajando || (!conClave && !clave)} onClick={bajar}>
          Descargar mis datos
        </button>
        {bajado && <Aviso>Listo: se descargó el archivo {bajado}. Buscalo en tus descargas.</Aviso>}
      </Paso>

      <Paso n={2} titulo="Abrí la app nueva">
        <p className="break-all text-base">
          La dirección nueva es <strong>{DIRECCION_NUEVA}</strong>
        </p>
        <a className="btn-primario block w-full text-center" href={DIRECCION_NUEVA} target="_blank" rel="noopener noreferrer">
          Abrir la app nueva
        </a>
      </Paso>

      <Paso n={3} titulo="Traé tus datos allá">
        <p className="text-base">
          En la app nueva aceptá las condiciones y tocá <strong>Traer mis datos</strong>. Elegí el archivo que descargaste y escribí {conClave ? 'tu contraseña de siempre' : 'la contraseña que elegiste'}.
        </p>
        <p className="text-base">
          Cuando veas tus licencias allá, instalá la app nueva en la pantalla de inicio. Si querés, después borrá los datos de esta dirección desde Cuenta.
        </p>
      </Paso>

      <button className="btn-sec w-full" onClick={() => ctx.irA('')}>
        Volver al inicio
      </button>
    </div>
  );
}

function Traer({ ctx }: { ctx: Contexto }) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [clave, setClave] = useState('');
  const [listo, setListo] = useState(0);
  const { trabajando, error, correr } = useTrabajo();

  const traer = () =>
    correr(async () => {
      if (!archivo) throw new Error('Elegí el archivo que descargaste.');
      const n = await importarBackup(await archivo.text(), clave);
      setClave('');
      await ctx.recargar();
      setListo(n);
    });

  if (listo) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        <h2 className="text-2xl font-bold">Llegaron tus datos</h2>
        <Aviso>Listo: se guardaron {listo} registros en este dispositivo.</Aviso>
        {!ctx.config.cifrado && (
          <p className="text-base">Si en la dirección anterior entrabas con contraseña, podés activarla acá también en Cuenta, en la parte de Seguridad.</p>
        )}
        <button className="btn-primario w-full" onClick={() => ctx.irA('')}>
          Ir al inicio
        </button>
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h2 className="text-2xl font-bold">Traer tus datos</h2>
      <p className="text-base">
        Si ya usabas la app en la dirección anterior, allá tocá <strong>Pasar mis datos</strong> y descargá el archivo. Después elegilo acá y escribí la
        contraseña: la de siempre, o la que elegiste para el archivo.
      </p>
      <section className="tarjeta space-y-3">
        <Campo etiqueta="Archivo con tus datos" ayuda="Usá solo un archivo que descargaste vos.">
          {(p) => <input {...p} type="file" accept="application/json,.json" onChange={(e) => setArchivo(e.target.files?.[0] ?? null)} />}
        </Campo>
        <Campo etiqueta="Contraseña del archivo">
          {(p) => <input {...p} type="password" autoComplete="off" value={clave} onChange={(e) => setClave(e.target.value)} />}
        </Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <button className="btn-primario w-full" disabled={trabajando || !archivo || !clave} onClick={traer}>
          Traer mis datos
        </button>
      </section>
      <button className="btn-sec w-full" onClick={() => ctx.irA('')}>
        Volver al inicio
      </button>
    </div>
  );
}
