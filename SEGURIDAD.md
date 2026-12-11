# Revisión de seguridad (11/12/2026)

Revisión del código de la rama `mejoras-datos-seguridad`. La app no tiene servidor: todo pasa en el dispositivo del docente, así que los riesgos están en el navegador, en cómo se guardan los datos y en dónde se publica.

## Lo que ya estaba bien
- No envía datos a ningún servidor, no usa analítica ni scripts de terceros.
- Política de seguridad de contenido (CSP) estricta: solo corre código propio de la app.
- Cifrado opcional con AES-GCM y clave PBKDF2-SHA256 de 600.000 iteraciones; copias de seguridad siempre cifradas.
- React escapa todo lo que escribe el docente; no hay `innerHTML` ni `eval`.
- Los nombres de archivo se limpian antes de guardar los PDF.
- Dependencias de la app publicada (React, Dexie, pdf-lib): 0 vulnerabilidades conocidas.

## Corregido en esta rama
1. **Pérdida de datos al poner o cambiar la contraseña.** Antes se cifraban los registros y después se guardaba la configuración: si la app se cerraba en medio, los datos quedaban cifrados con una clave que nadie conocía. Ahora todo se guarda en una sola operación, y los guardados automáticos esperan a que termine.
2. **El navegador podía borrar los datos.** Se pide almacenamiento persistente (`navigator.storage.persist`), se muestra un botón para instalar la app (y la guía de iPhone) y se recuerda hacer copia de seguridad.
3. **Certificados médicos sin cifrar.** Avisos en Inicio y al adjuntar el certificado para activar la contraseña.
4. **Bloqueo por inactividad en el celular.** Con la app en segundo plano los temporizadores se frenaban y al volver se veían los datos. Ahora al volver se controla el tiempo real. Al bloquear, los datos personales salen de la memoria.
5. **La app dentro de un marco ajeno (clickjacking).** GitHub Pages no permite enviar el encabezado que lo impide; ahora la app no se dibuja si otra página la mete en un marco.
6. **Copias de seguridad.** Se valida el archivo antes de restaurar (formato, iteraciones y registros).
7. **Borrado.** Borrar una licencia espera los guardados pendientes, para que un guardado automático tardío no la reviva.
8. **Dependencias de desarrollo.** `npm audit fix` actualizó `cross-spawn` (crítica, solo en Windows al compilar).

## Pendiente (necesita decisión)
1. **Dominio compartido.** En `usuario.github.io` todas las páginas publicadas desde la misma cuenta de GitHub comparten el mismo origen y por lo tanto el mismo almacenamiento del navegador. Si otra app publicada en esa cuenta tuviera una falla, podría leer los datos de licencias. Recomendación: publicar en un dominio o subdominio propio (Netlify o Cloudflare Pages dan uno gratis y además aplican los encabezados de seguridad de `netlify.toml` / `public/_headers`). Al cambiar de dirección los datos no pasan solos: hay que exportar la copia en la dirección vieja y restaurarla en la nueva.
2. **Repositorio público.** El código no tiene claves ni datos personales, así que no es un riesgo; solo tenerlo en cuenta si algún día se agrega un servidor o un pago.
3. **Contraseña obligatoria.** Hoy es opcional. Se podría pedir al cargar el primer certificado médico (Ley 25.326, datos de salud).
4. **Vulnerabilidades moderadas restantes** (`glob`, `minimatch` dentro de `vite-plugin-pwa`): solo se usan al compilar, nunca llegan al celular. Se resuelven cuando salga una versión nueva del plugin.
5. **pdf-lib** no recibe actualizaciones desde 2021. No tiene fallas conocidas; si aparece alguna, la alternativa es `@cantoo/pdf-lib`.
