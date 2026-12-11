import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { iniciarActualizaciones } from './lib/actualizacion';
import './lib/instalar';
import App from './App';
import './index.css';

// Protección contra "clickjacking": otra página no puede mostrar la app dentro de un marco para engañar al docente.
// (GitHub Pages no deja enviar el encabezado que lo impide, así que se controla acá.)
const enMarco = (() => {
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
})();

if (enMarco) {
  document.getElementById('root')!.textContent = 'Por seguridad, esta app solo se abre en su propia pestaña.';
} else {
  iniciarActualizaciones();
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
