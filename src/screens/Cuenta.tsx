import { useEffect, useState } from 'react';
import type { Contexto } from '../App';
import type { Docente } from '../types';
import {
  activarCifrado,
  activarHuella,
  borrarTodo,
  cambiarClave,
  desactivarCifrado,
  exportarBackup,
  guardarConfig,
  guardarRegistro,
  importarBackup,
  quitarHuella,
} from '../lib/db';
import { huellaDisponible } from '../lib/huella';
import { datosPersistentes, pedirPersistencia } from '../lib/almacenamiento';
import { hoyISO } from '../lib/saldos';
import { problemaClave } from '../lib/claves';
import { carpetaElegida, carpetaSoportada, descargarCopia, elegirCarpeta } from '../lib/archivo';
import { DIRECCION_NUEVA, direccionValida, enDireccionAnterior } from '../lib/mudanza';
import FormDocente from '../components/FormDocente';
import FirmaPad from '../components/FirmaPad';
import { VERSION, forzarActualizacion } from '../lib/actualizacion';
import { Aviso, Campo, Confirmar, Modal } from '../components/ui';

function Seccion({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <section className="tarjeta space-y-4">
      <h3 className="text-lg font-bold">{titulo}</h3>
      {children}
    </section>
  );
}

export default function Cuenta({ ctx, onDocente, onBloquear }: { ctx: Contexto; onDocente: (d: Docente) => void; onBloquear?: () => void }) {
  const [d, setD] = useState<Docente>(ctx.docente);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [carpeta, setCarpeta] = useState<string | null>(null);
  const [p1, setP1] = useState('');
  const [p2, setP2] = useState('');
  const [pActual, setPActual] = useState('');
  const [trabajando, setTrabajando] = useState(false);
  const [paso, setPaso] = useState<0 | 1 | 2>(0);
  const [confirma, setConfirma] = useState('');
  const [quitar, setQuitar] = useState(false);
  const [backup, setBackup] = useState<'exportar' | 'importar' | null>(null);
  const [bPass, setBPass] = useState('');
  const [bArchivo, setBArchivo] = useState<File | null>(null);

  const [persistente, setPersistente] = useState<boolean | null>(null);
  const [hayLector, setHayLector] = useState(false);
  const [pHuella, setPHuella] = useState('');
  useEffect(() => {
    carpetaElegida().then(setCarpeta);
    datosPersistentes().then(setPersistente);
    huellaDisponible().then(setHayLector);
  }, []);

  const ok = (m: string) => {
    setMsg(m);
    setError('');
  };
  const fallo = (e: unknown) => {
    setError((e as Error).message || 'Algo salió mal.');
    setMsg('');
  };
  async function correr(f: () => Promise<void>) {
    setTrabajando(true);
    try {
      await f();
    } catch (e) {
      fallo(e);
    } finally {
      setTrabajando(false);
    }
  }

  const guardarDatos = () =>
    correr(async () => {
      const perfil = ctx.config.recordarFirma ? d : { ...d, firma: '' };
      await guardarRegistro('docente', 'perfil', perfil);
      if (!ctx.config.recordarDatos) await guardarConfig({ recordarDatos: true });
      await ctx.recargar();
      onDocente(perfil);
      ok('Datos guardados en este dispositivo.');
    });

  const proteger = () =>
    correr(async () => {
      const debil = problemaClave(p1, d);
      if (debil) throw new Error(debil);
      if (p1 !== p2) throw new Error('Las contraseñas no coinciden.');
      await activarCifrado(p1);
      setP1('');
      setP2('');
      await ctx.recargar();
      ok('Listo: tus datos ahora se guardan cifrados. Anotá la contraseña en un lugar seguro y hacé una copia de seguridad: si perdés la contraseña, la copia es la única forma de recuperar tus datos.');
    });

  const cambiar = () =>
    correr(async () => {
      const debil = problemaClave(p1, d);
      if (debil) throw new Error(debil);
      if (p1 !== p2) throw new Error('Las contraseñas nuevas no coinciden.');
      await cambiarClave(pActual, p1);
      setP1('');
      setP2('');
      setPActual('');
      ok(ctx.config.huella ? 'Contraseña cambiada. Si querés seguir entrando con huella o cara, volvé a activarlo abajo.' : 'Contraseña cambiada.');
    });

  const ponerHuella = () =>
    correr(async () => {
      await activarHuella(pHuella);
      setPHuella('');
      await ctx.recargar();
      ok('Listo: la próxima vez podés entrar con tu huella o tu cara. Tu contraseña sigue sirviendo siempre.');
    });

  const sacarHuella = () =>
    correr(async () => {
      await quitarHuella();
      await ctx.recargar();
      ok('Se quitó la entrada con huella o cara. Entrás con tu contraseña.');
    });

  const sacarClave = () =>
    correr(async () => {
      await desactivarCifrado();
      setQuitar(false);
      await ctx.recargar();
      ok('Se quitó la contraseña. Tus datos quedan guardados sin cifrar en este dispositivo.');
    });

  const exportar = () =>
    correr(async () => {
      const debil = problemaClave(bPass, d);
      if (debil) throw new Error(`Contraseña de la copia: ${debil}`);
      descargarCopia(await exportarBackup(bPass), `copia-licencias-${hoyISO()}.json`);
      setBackup(null);
      await ctx.recargar();
      setBPass('');
      ok('Copia descargada. Guardala en un lugar seguro y no pierdas su contraseña.');
    });

  const importar = () =>
    correr(async () => {
      if (!bArchivo) throw new Error('Elegí el archivo de la copia.');
      const n = await importarBackup(await bArchivo.text(), bPass);
      setBackup(null);
      setBPass('');
      await ctx.recargar();
      ok(`Se restauraron ${n} registros.`);
    });

  const borrar = () =>
    correr(async () => {
      await borrarTodo();
      window.location.hash = '';
      window.location.reload();
    });

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      <h2 className="text-2xl font-bold">Cuenta</h2>
      {msg && <Aviso>{msg}</Aviso>}
      {error && <Aviso tipo="error">{error}</Aviso>}

      <Seccion titulo="Tus datos y tus escuelas">
        <FormDocente valor={d} onCambio={setD} />
        <h4 className="text-lg font-bold">Mi firma</h4>
        <FirmaPad valor={d.firma} onCambio={(firma) => setD({ ...d, firma })} />
        <button className="btn-primario w-full" onClick={guardarDatos} disabled={trabajando}>
          Guardar mis datos
        </button>
        <label className="flex min-h-[48px] items-start gap-3 text-base">
          <input
            type="checkbox"
            className="mt-1 h-6 w-6 shrink-0"
            checked={ctx.config.recordarDatos}
            onChange={(e) => correr(async () => {
              await guardarConfig({ recordarDatos: e.target.checked });
              await ctx.recargar();
            })}
          />
          <span>Recordar mis datos y escuelas al crear una licencia nueva.</span>
        </label>
        <label className="flex min-h-[48px] items-start gap-3 text-base">
          <input
            type="checkbox"
            className="mt-1 h-6 w-6 shrink-0"
            checked={ctx.config.recordarFirma}
            onChange={(e) => correr(async () => {
              await guardarConfig({ recordarFirma: e.target.checked });
              await ctx.recargar();
            })}
          />
          <span>Recordar mi firma para las licencias nuevas. Cada licencia guarda la firma con la que la firmaste, para poder descargarla de nuevo.</span>
        </label>
      </Seccion>

      <Seccion titulo="Carpeta “Mis licencias”">
        {carpetaSoportada() ? (
          <>
            <p className="text-base">
              Los PDF se guardan con el nombre <code>Inicial_Apellido_Nombre_licencia_fecha.pdf</code>, así quedan ordenados por la primera letra del apellido.
              {carpeta ? ` Carpeta actual: “${carpeta}”.` : ' Elegí (o creá) una carpeta llamada “Mis licencias”.'}
            </p>
            <button
              className="btn-sec w-full"
              onClick={() =>
                correr(async () => {
                  const n = await elegirCarpeta();
                  setCarpeta(n);
                  if (n) ok(`Los PDF se guardarán en “${n}”.`);
                }).catch(() => undefined)
              }
            >
              {carpeta ? 'Cambiar carpeta' : 'Elegir carpeta'}
            </button>
          </>
        ) : (
          <p className="text-base">
            Tu navegador no deja elegir una carpeta: los PDF se descargan con el mismo nombre (empieza con la inicial del apellido) a la carpeta de descargas. Después podés moverlos a una carpeta “Mis licencias”.
          </p>
        )}
      </Seccion>

      <Seccion titulo="Seguridad">
        {!ctx.config.cifrado ? (
          <>
            <p className="text-base">Opcional: protegé todo con una contraseña. Los datos se guardan cifrados en tu dispositivo.</p>
            <Aviso tipo="alerta">Si perdés la contraseña, no hay forma de recuperar los datos.</Aviso>
            <Campo etiqueta="Contraseña (12 caracteres, o letras y números mezclados)">
              {(p) => <input {...p} type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />}
            </Campo>
            <Campo etiqueta="Repetí la contraseña">
              {(p) => <input {...p} type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />}
            </Campo>
            <button className="btn-primario w-full" onClick={proteger} disabled={trabajando || !p1}>
              {trabajando ? 'Cifrando…' : 'Proteger con contraseña'}
            </button>
          </>
        ) : (
          <>
            <p className="text-base">Tus datos están cifrados.</p>
            <Campo etiqueta="Bloqueo automático por inactividad">
              {(p) => (
                <select
                  {...p}
                  value={ctx.config.bloqueoMin}
                  onChange={async (e) => {
                    await guardarConfig({ bloqueoMin: Number(e.target.value) });
                    await ctx.recargar();
                  }}
                >
                  <option value={1}>1 minuto</option>
                  <option value={5}>5 minutos</option>
                  <option value={15}>15 minutos</option>
                  <option value={0}>Nunca</option>
                </select>
              )}
            </Campo>
            {onBloquear && (
              <button className="btn-sec w-full" onClick={onBloquear}>
                Bloquear ahora
              </button>
            )}
            {hayLector && (
              <>
                <h4 className="pt-2 text-base font-bold">Entrar con huella o cara</h4>
                {ctx.config.huella ? (
                  <>
                    <p className="text-base">Activado en este dispositivo. Si el lector falla o cambiás de celular, entrás con tu contraseña.</p>
                    <button className="btn-sec w-full" onClick={sacarHuella} disabled={trabajando}>
                      Quitar la huella o cara
                    </button>
                  </>
                ) : (
                  <>
                    <p className="text-base">Opcional: abrí la app con tu huella o tu cara en vez de escribir la contraseña. La contraseña sigue sirviendo siempre.</p>
                    <Campo etiqueta="Tu contraseña (para confirmar que sos vos)">
                      {(p) => <input {...p} type="password" autoComplete="current-password" value={pHuella} onChange={(e) => setPHuella(e.target.value)} />}
                    </Campo>
                    <button className="btn-primario w-full" onClick={ponerHuella} disabled={trabajando || !pHuella}>
                      Activar huella o cara
                    </button>
                  </>
                )}
              </>
            )}
            <h4 className="pt-2 text-base font-bold">Cambiar contraseña</h4>
            <Campo etiqueta="Contraseña actual">
              {(p) => <input {...p} type="password" autoComplete="current-password" value={pActual} onChange={(e) => setPActual(e.target.value)} />}
            </Campo>
            <Campo etiqueta="Contraseña nueva (12 caracteres, o letras y números mezclados)">
              {(p) => <input {...p} type="password" autoComplete="new-password" value={p1} onChange={(e) => setP1(e.target.value)} />}
            </Campo>
            <Campo etiqueta="Repetí la contraseña nueva">
              {(p) => <input {...p} type="password" autoComplete="new-password" value={p2} onChange={(e) => setP2(e.target.value)} />}
            </Campo>
            <button className="btn-primario w-full" onClick={cambiar} disabled={trabajando || !pActual || !p1}>
              Cambiar contraseña
            </button>
            <button className="btn-sec w-full" onClick={() => setQuitar(true)}>
              Quitar la contraseña
            </button>
          </>
        )}
      </Seccion>

      <Seccion titulo="Copia de seguridad">
        <p className="text-base">La copia se cifra con una contraseña que elijas al exportarla. Sirve para pasar tus datos a otro dispositivo o recuperarlos si se borran.</p>
        <p className="text-base">
          {ctx.config.ultimaCopia
            ? `Última copia: ${new Date(ctx.config.ultimaCopia).toLocaleDateString('es-AR')}.`
            : 'Todavía no hiciste ninguna copia.'}
        </p>
        {persistente === false && (
          <Aviso tipo="alerta">
            Este navegador puede borrar tus datos si le falta espacio o si pasás días sin abrir la app. Instalá la app en la pantalla de inicio y guardá una copia
            de vez en cuando.
            <button
              className="btn-sec mt-2 w-full"
              onClick={() =>
                correr(async () => {
                  const ok2 = await pedirPersistencia();
                  setPersistente(ok2);
                  if (ok2) ok('Listo: el navegador no va a borrar tus datos por su cuenta.');
                  else throw new Error('El navegador no lo permitió todavía. Instalá la app y volvé a probar.');
                })
              }
            >
              Pedir que no se borren
            </button>
          </Aviso>
        )}
        <div className="grid gap-3 sm:grid-cols-2">
          <button className="btn-sec" onClick={() => setBackup('exportar')}>
            Exportar copia cifrada
          </button>
          <button className="btn-sec" onClick={() => setBackup('importar')}>
            Restaurar una copia
          </button>
        </div>
        {enDireccionAnterior(window.location.href) && direccionValida(DIRECCION_NUEVA) && (
          <button className="btn-sec w-full" onClick={() => ctx.irA('mudanza')}>
            Pasar mis datos a la dirección nueva
          </button>
        )}
      </Seccion>

      <Seccion titulo="Actualización">
        <p className="text-base">
          Versión del <strong>{VERSION}</strong>. La app se actualiza sola cuando hay internet. Si ves algo viejo, tocá el botón: tus datos y licencias no se borran.
        </p>
        <button
          className="btn-sec w-full"
          disabled={trabajando}
          onClick={() =>
            correr(async () => {
              await forzarActualizacion();
            })
          }
        >
          Actualizar la app ahora
        </button>
      </Seccion>

      <Seccion titulo="Privacidad y borrado">
        <p className="text-sm text-slate-700">
          Tus datos quedan guardados en este dispositivo. Si usaste una computadora de la escuela o prestada, hacé una copia de seguridad y después borrá tus datos de esa computadora.
        </p>
        <button className="btn-sec w-full" onClick={() => ctx.irA('privacidad')}>
          Política de privacidad
        </button>
        <button className="btn-peligro w-full" onClick={() => setPaso(1)}>
          Borrar todos mis datos
        </button>
      </Seccion>

      {quitar && (
        <Confirmar
          titulo="¿Quitar la contraseña?"
          texto="Tus datos van a quedar guardados sin cifrar en este dispositivo."
          accion="Sí, quitarla"
          onConfirmar={sacarClave}
          onCerrar={() => setQuitar(false)}
        />
      )}
      {paso === 1 && (
        <Confirmar
          titulo="¿Borrar todos tus datos?"
          texto="Se eliminan tus datos, todas las licencias y los adjuntos de este dispositivo. No se puede deshacer."
          accion="Continuar"
          onConfirmar={() => setPaso(2)}
          onCerrar={() => setPaso(0)}
        />
      )}
      {paso === 2 && (
        <Modal titulo="Última confirmación" onCerrar={() => setPaso(0)}>
          <div className="space-y-4">
            <Campo etiqueta="Escribí BORRAR para confirmar">
              {(p) => <input {...p} value={confirma} onChange={(e) => setConfirma(e.target.value)} autoCapitalize="characters" />}
            </Campo>
            <button className="btn-peligro w-full" disabled={confirma.trim().toUpperCase() !== 'BORRAR' || trabajando} onClick={borrar}>
              Borrar todo definitivamente
            </button>
            <button className="btn-sec w-full" onClick={() => setPaso(0)}>
              Cancelar
            </button>
          </div>
        </Modal>
      )}
      {backup && (
        <Modal titulo={backup === 'exportar' ? 'Exportar copia cifrada' : 'Restaurar una copia'} onCerrar={() => setBackup(null)}>
          <div className="space-y-4">
            {backup === 'importar' && (
              <Aviso tipo="alerta">Restaurá solo copias que hiciste vos. Lo que traiga la copia reemplaza tus datos y las licencias guardadas con el mismo nombre interno.</Aviso>
            )}
            {backup === 'importar' && (
              <Campo etiqueta="Archivo de la copia">
                {(p) => <input {...p} type="file" accept="application/json,.json" onChange={(e) => setBArchivo(e.target.files?.[0] ?? null)} />}
              </Campo>
            )}
            <Campo etiqueta="Contraseña de la copia">
              {(p) => <input {...p} type="password" autoComplete="off" value={bPass} onChange={(e) => setBPass(e.target.value)} />}
            </Campo>
            {error && <Aviso tipo="error">{error}</Aviso>}
            <button className="btn-primario w-full" disabled={trabajando || !bPass} onClick={backup === 'exportar' ? exportar : importar}>
              {backup === 'exportar' ? 'Descargar copia' : 'Restaurar'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
