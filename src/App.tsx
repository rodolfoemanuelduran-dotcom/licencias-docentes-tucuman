import { useCallback, useEffect, useState } from 'react';
import { bloquear, guardarConfig, leerConfig, leerRegistro, type Config } from './lib/db';
import { pedirPersistencia } from './lib/almacenamiento';
import { DOCENTE_VACIO, normalizarDocente, type Docente } from './types';
import { useInactividad, useRuta } from './hooks/hooks';
import Shell from './components/Shell';
import Consentimiento from './screens/Consentimiento';
import Desbloqueo from './screens/Desbloqueo';
import Inicio from './screens/Inicio';
import Informacion from './screens/Informacion';
import MisLicencias from './screens/MisLicencias';
import Cuenta from './screens/Cuenta';
import Guia from './screens/Guia';
import Disponibles from './screens/Disponibles';
import Privacidad from './screens/Privacidad';
import NuevaLicencia from './screens/nueva/NuevaLicencia';
import Mudanza from './screens/Mudanza';

export interface Contexto {
  config: Config;
  recargar: () => Promise<void>;
  docente: Docente;
  irA: (r: string) => void;
}

export default function App() {
  const [config, setConfig] = useState<Config | null>(null);
  const [bloqueada, setBloqueada] = useState(false);
  const [docente, setDocente] = useState<Docente>(DOCENTE_VACIO);
  const [ruta, irA] = useRuta();

  const recargar = useCallback(async () => {
    const c = await leerConfig();
    // Primero los datos: las pantallas se dibujan cuando hay config y Cuenta toma el docente al abrirse.
    if (!c.cifrado) {
      setDocente(normalizarDocente(await leerRegistro<Docente>('docente', 'perfil')));
    }
    setConfig(c);
  }, []);

  useEffect(() => {
    recargar().then(async () => {
      const c = await leerConfig();
      setBloqueada(c.cifrado);
    });
  }, [recargar]);

  // Con el consentimiento dado, se pide al navegador que no borre los datos por su cuenta.
  useEffect(() => {
    if (config?.consentimiento) void pedirPersistencia();
  }, [config?.consentimiento]);

  const bloquearAhora = useCallback(() => {
    bloquear();
    // Los datos descifrados no quedan en memoria mientras la app está bloqueada.
    setDocente(DOCENTE_VACIO);
    setBloqueada(true);
  }, []);
  useInactividad(config?.bloqueoMin ?? 0, !!config?.cifrado && !bloqueada, bloquearAhora);

  if (!config) return <p className="p-6 text-center text-base">Cargando…</p>;

  if (!config.consentimiento) {
    return (
      <Consentimiento
        onAceptar={async () => {
          await guardarConfig({ consentimiento: true });
          await recargar();
        }}
      />
    );
  }

  if (config.cifrado && bloqueada) {
    return (
      <Desbloqueo
        onListo={async () => {
          setDocente(normalizarDocente(await leerRegistro<Docente>('docente', 'perfil')));
          setBloqueada(false);
        }}
      />
    );
  }

  const ctx: Contexto = { config, recargar, docente, irA };
  const [seccion = 'inicio', param, extra] = ruta;

  let pantalla;
  switch (seccion) {
    case 'nueva':
      pantalla = <NuevaLicencia key={param ?? 'nueva'} ctx={ctx} id={param} tipoInicial={extra} onDocente={setDocente} />;
      break;
    case 'mis':
      pantalla = <MisLicencias ctx={ctx} />;
      break;
    case 'guia':
      pantalla = <Guia ctx={ctx} />;
      break;
    case 'disponibles':
      pantalla = <Disponibles ctx={ctx} />;
      break;
    case 'info':
      pantalla = <Informacion />;
      break;
    case 'cuenta':
      pantalla = <Cuenta ctx={ctx} onDocente={setDocente} onBloquear={config.cifrado ? bloquearAhora : undefined} />;
      break;
    case 'mudanza':
      pantalla = <Mudanza ctx={ctx} />;
      break;
    case 'privacidad':
      pantalla = <Privacidad volver={() => irA('cuenta')} />;
      break;
    default:
      pantalla = <Inicio ctx={ctx} />;
  }

  return (
    <Shell seccion={seccion} irA={irA}>
      {pantalla}
    </Shell>
  );
}
