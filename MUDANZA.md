# Mudanza a la dirección propia

La app de licencias deja de compartir dirección con el simulador de circuitos y las otras apps de la cuenta. Así un cambio o una falla en una no toca a la otra, y los datos, la caché y la huella de los docentes quedan solo para esta app.

**Estado (11/12/2026): hecha.** La app nueva está en `https://licencias-docentes-tucuman.rodolfoemanuelduran.workers.dev/` y la dirección anterior ya muestra el aviso de mudanza. En la dirección anterior ya no se ofrece instalar la app, para que nadie instale la versión vieja.

Se usa **Cloudflare, plan gratis**: no tiene límite de visitas para una app como esta y no pausa el sitio por uso. La dirección queda así: `https://licencias-docentes-tucuman.TU-NOMBRE.workers.dev`.

## 1. Lo que hace Rofy (una sola vez)

Antes: los cambios de la rama `mejoras-datos-seguridad` tienen que estar en `main`. Eso no cambia la app que usan los docentes hoy, porque GitHub Pages sigue publicando la carpeta `docs/`.

1. Entrá a <https://dash.cloudflare.com/sign-up> y creá la cuenta gratis con tu correo. Aceptar las condiciones y confirmar el correo es tuyo.
2. En el menú de la izquierda entrá a **Workers & Pages**. Si te pide un nombre para tu subdominio `workers.dev`, elegí uno corto y fácil de dictar (por ejemplo `rofy-docente`): va a aparecer en la dirección.
3. Tocá **Create application** y después **GitHub**. Cloudflare te va a pedir permiso en GitHub: elegí **Only select repositories** y marcá solo `licencias-docentes-tucuman`.
4. Elegí el repositorio. En la configuración:
   - Nombre del proyecto: `licencias-docentes-tucuman` (tiene que ser exactamente ese).
   - Build command: `npm run build`
   - Deploy command: `npx wrangler deploy`
5. Tocá **Save and Deploy** y esperá a que termine (unos minutos).
6. Copiá la dirección que aparece (termina en `.workers.dev`) y pasámela.

## 2. Lo que hace Claude con la dirección

1. La escribe en `DIRECCION_NUEVA` (`src/lib/mudanza.ts`).
2. Prueba la app nueva y sus encabezados de seguridad.
3. Con tu sí, actualiza la app de la dirección anterior (`docs/`) para que muestre el aviso de mudanza.

## 3. Lo que ve cada docente

**En la dirección anterior** aparece un aviso chico en el inicio: «La app tiene dirección nueva», con **Pasar mis datos** y **Más tarde** (lo esconde dos semanas). También queda un botón en Cuenta.

**Pasar mis datos** muestra tres pasos:

1. Tocar **Descargar mis datos**. Quien ya entra con contraseña no escribe nada: el archivo sale protegido con esa misma contraseña. Quien no tiene, inventa una para el archivo.
2. Tocar **Abrir la app nueva**.
3. En la app nueva, aceptar las condiciones, tocar **Traer mis datos**, elegir el archivo y escribir la contraseña.

Los datos no pasan por internet: el archivo queda en el celular o la computadora del docente. Si tenía contraseña o huella, se activan de nuevo en la app nueva, desde Cuenta.

La dirección anterior sigue andando igual: nadie pierde el acceso si no se muda enseguida.
