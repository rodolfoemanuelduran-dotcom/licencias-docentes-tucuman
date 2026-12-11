import { useEffect, useState } from 'react';

interface EventoInstalar extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let pendiente: EventoInstalar | null = null;
const avisos = new Set<() => void>();
const avisar = () => avisos.forEach((f) => f());

// Chrome y Edge avisan una sola vez y temprano que la app se puede instalar: se guarda el aviso para usarlo después.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    pendiente = e as EventoInstalar;
    avisar();
  });
  window.addEventListener('appinstalled', () => {
    pendiente = null;
    avisar();
  });
}

export function estaInstalada(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia?.('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

export function esIOS(): boolean {
  const ua = navigator.userAgent;
  return /iPhone|iPad|iPod/.test(ua) || (ua.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** Estado de instalación para mostrar el botón "Instalar" o la guía de iPhone. */
export function useInstalacion() {
  const [, setN] = useState(0);
  useEffect(() => {
    const f = () => setN((n) => n + 1);
    avisos.add(f);
    return () => {
      avisos.delete(f);
    };
  }, []);
  return {
    instalada: estaInstalada(),
    puedeInstalar: !!pendiente,
    ios: esIOS(),
    async instalar(): Promise<boolean> {
      if (!pendiente) return false;
      const e = pendiente;
      pendiente = null;
      await e.prompt();
      const r = await e.userChoice;
      avisar();
      return r.outcome === 'accepted';
    },
  };
}
