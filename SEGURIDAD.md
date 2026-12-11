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
1. **Dominio compartido.** En `usuario.github.io` todas las páginas publicadas desde la misma cuenta de GitHub comparten el mismo origen y por lo tanto el mismo almacenamiento del navegador. Si otra app publicada en esa cuenta tuviera una falla, podría leer los datos de licencias. Solución preparada: la app se muda a un sitio propio y gratis en Cloudflare (`wrangler.jsonc`), con los encabezados de seguridad de `public/_headers` (CSP con `frame-ancestors 'none'`, `X-Frame-Options`, HSTS, aislamiento de ventanas y de recursos). Los datos no pasan solos: el aviso de mudanza guía al docente para descargar su copia cifrada en la dirección vieja y traerla en la nueva (`src/screens/Mudanza.tsx`, pasos en `MUDANZA.md`).
2. **Repositorio público.** El código no tiene claves ni datos personales, así que no es un riesgo; solo tenerlo en cuenta si algún día se agrega un servidor o un pago.
3. **Contraseña obligatoria.** Hoy es opcional. Se podría pedir al cargar el primer certificado médico (Ley 25.326, datos de salud).
4. **Vulnerabilidades moderadas restantes** (`glob`, `minimatch` dentro de `vite-plugin-pwa`): solo se usan al compilar, nunca llegan al celular. Se resuelven cuando salga una versión nueva del plugin.
5. **pdf-lib** no recibe actualizaciones desde 2021. No tiene fallas conocidas; si aparece alguna, la alternativa es `@cantoo/pdf-lib`.

## Ataques simulados (11/12/2026, copia local con datos inventados)

| Ataque | ¿Funcionó? | Qué datos expone | Gravedad | Arreglo |
|---|---|---|---|---|
| Otra página del mismo sitio `rodolfoemanuelduran-dotcom.github.io` lee la base | Sí, es posible: todas las páginas de esa cuenta comparten almacenamiento. El simulador de circuitos (`archivos/circuito-redes.html`) inserta el parámetro `?gen=` sin escapar, así que un enlace armado puede inyectar HTML (comprobado) y, en un navegador real, código | Todo, si no hay contraseña: DNI, domicilio, escuelas, diagnósticos, fotos de certificados, firma | Alta | Arreglar el simulador (otro repositorio, pendiente) y mudar la app a un dominio propio. Con contraseña, solo se ven datos cifrados (prueba en `ataques.test.ts`) |
| Robar la copia de seguridad o el celular y probar contraseñas | Sí, si la contraseña es fácil: PBKDF2 600.000 ≈ 96 ms por intento en una CPU; una placa de video prueba unas 15.000 por segundo. Una de 8 números cae en unas 2 horas | Todo lo de la copia | Media | `claves.ts` rechaza contraseñas cortas, solo números, muy usadas, con DNI o nombre |
| Copia de seguridad trucada | Modificar el cifrado: no (AES-GCM la rechaza). Una copia armada por otra persona con su propia contraseña: podía meter firmas o adjuntos falsos | Ninguno propio; podía meter contenido falso | Baja | `importar.ts` acepta solo firmas PNG en base64 y adjuntos JPG, PNG o PDF; descarta `__proto__` e identificadores raros; aviso al restaurar |
| PDF adjunto con JavaScript o acciones automáticas | Podía pasar al parte impreso | Depende del visor de PDF | Baja | `quitarAcciones` en `pdf/adjuntos.ts` borra acciones automáticas y enlaces que no sean web o internos |
| Inyectar código por formularios o nombres de archivo | No: React escapa todo y no hay `innerHTML` (prueba que lo vigila) | — | — | — |
| Meter la app en un marco de otra página (clickjacking) | Antes sí (GitHub Pages no permite la cabecera que lo impide) | Engañar al docente para que toque botones | Baja | La app no se muestra dentro de un marco (`main.tsx`) |
| Service worker y caché | No: solo guarda archivos de la app, nunca datos | — | — | — |
| Celular perdido con la app abierta | Sin contraseña, sí: todo a la vista | Todo | Alta sin contraseña | Con contraseña se bloquea por inactividad, también al volver de otra app |
| PDFs descargados | Quedan sin cifrar en Descargas | Lo que tenga el parte | Media | Aviso al docente; no tiene arreglo dentro de la app |
| Cuenta de GitHub robada | Publicaría una versión maliciosa que se instala sola en todos | Todo | Alta | Verificación en dos pasos en la cuenta de GitHub |
| Dependencias | Producción: 0 vulnerabilidades. Desarrollo: 4 moderadas que solo afectan la compilación | — | Baja | — |
| Foto enorme para colgar el celular | Podía | — | Baja | Límite de 25 MB |
| Actualizar la app datos guardados por la versión publicada | No se pierde nada: datos y contraseñas viejas abren igual (`actualizacion.test.ts`, con una copia exacta del código publicado) | — | — | Una contraseña débil vieja no se rechaza: solo aparece un aviso en Inicio |
| Datos ocultos en los PDF | Fechas, programa, GPS de fotos que llegan por copia, archivos o notas escondidas en PDFs adjuntos | Dónde y cuándo se sacó una foto, archivos ajenos | Baja | El parte se arma de cero sin metadatos; los PDFs adjuntos se limpian antes de copiarlos; se quita el EXIF de las fotos |
| Botón «Actualizar la app ahora» | Borraba la copia sin conexión de todas las apps del sitio github.io | — | Baja (disponibilidad) | Ahora borra solo la de esta app |
| Simulador de circuitos al actualizarse | Su service worker borraba la copia sin conexión de esta app | La app podía no abrir sin internet | Media (disponibilidad) | Arreglo preparado en una copia aparte del simulador |
| Computadora prestada o de la escuela | Los datos quedan en ese navegador | Todo, si no hay contraseña | Media | Aviso en Cuenta: hacer copia y borrar al terminar. No se obliga a nada |
| Copia falsa de la app en otra dirección | Posible: el código es público | Lo que el docente escriba ahí | Media | Compartir solo el enlace oficial; la app nunca pide datos por WhatsApp ni por correo |

## Entrar con huella o cara (opcional)

- Usa WebAuthn con la extensión PRF: el lector entrega un secreto solo después de reconocer la huella o la cara, y con ese secreto se guarda una copia cifrada de la clave de los datos (`src/lib/huella.ts`, `activarHuella` y `desbloquearConHuella` en `db.ts`). La huella nunca sale del dispositivo.
- La contraseña sigue funcionando siempre. Si el lector falla, se cancela, se cambia de celular o el navegador no lo permite, se entra con la contraseña.
- Al cambiar o quitar la contraseña, la huella se desactiva y hay que volver a activarla.
- Funciona (según el relevamiento de Corbado, agosto 2026): Android con Chrome, Edge o Samsung Internet; iPhone y iPad con iOS 18 o más nuevo (cualquier navegador); Mac con Safari 18, Chrome 132 o Firefox 139 o más nuevos; Windows 11 con la actualización de febrero 2026 y Chrome/Edge 147 o Firefox 148. No funciona en Windows 10. Donde no funciona, la app lo avisa y no cambia nada.
- Límite: la credencial queda atada al sitio `rodolfoemanuelduran-dotcom.github.io`, que comparten todas las apps de la cuenta. Una página de ese sitio con código metido podría pedir la huella con el mismo aviso del sistema; si el docente la acepta, podría abrir los datos. En la dirección propia este riesgo desaparece: la huella queda atada solo a la app. Al mudarse hay que activarla de nuevo, porque no viaja en la copia.
- Sin probar en un celular real: las pruebas simulan el lector.
