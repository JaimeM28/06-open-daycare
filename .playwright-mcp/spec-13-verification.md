# SPEC 13 — Verificación de publicaciones persistentes

Fecha inicial: 2026-12-09. Revisión: 2026-12-10. Rama: `spec-13-persistent-posts`.
Estado actual: pasos 1–9 implementados; migraciones y configuración aplicadas al Supabase autorizado y comprobación integrada real realizada.
La spec permanece `Aprobado` para cierre humano. Las secciones iniciales conservan el historial de verificación local y sus límites; la sección final registra la autorización y ejecución real posterior.

## Paso 1 — Inspección previa

### Proyecto y estado remoto

- La URL pública configurada localmente coincide con el proyecto conectado al MCP. La clave publicable está configurada; no se imprimieron credenciales.
- Consultas remotas limitadas a lectura de estructura, políticas, permisos, historial y avisos. Sin migraciones, seeds ni modificación de cuentas o datos.
- Tablas públicas existentes: `daycares`, `users`, `rooms`, `children`, `invitations`, `parent_children`.
- Tablas privadas existentes: `invitation_deliveries`, `invitation_limits`.
- No existen `posts`, `post_children` ni `post_photos`.
- No existen buckets ni archivos de Storage registrados al inspeccionar.
- Historial remoto incluye las migraciones de SPEC 09–12 hasta `20261208233724_index_invitation_delivery_actor`. No repetirlas.
- RLS está habilitado en las tablas inspeccionadas.
- Niños: `photo_consent` obligatorio con valor inicial falso; estados `active` y `archived`; guardería derivada de la sala.
- Clientes normales solo pueden consultar e insertar niños autorizados; no pueden actualizar consentimiento ni estado.
- `users` permite leer únicamente el perfil propio. Sus columnas consultables por `authenticated` son `id`, `daycare_id`, `role`, `status`, `full_name`.
- El feed no puede obtener autores ajenos mediante una consulta directa al listado de usuarios. La implementación debe proyectar únicamente la identidad visible del autor de publicaciones autorizadas, sin abrir el directorio de usuarios ni recurrir al cliente administrativo de invitaciones.

### Integración existente

- `app/components/feed/posts-provider.tsx` y `feed-content.tsx` mantienen publicaciones en memoria y agregan tres ejemplos.
- El formulario usa destinatarios ficticios y no carga archivos.
- `app/lib/children/repository.ts` no filtra el listado por estado activo ni incluye consentimiento en su resumen. El selector de publicaciones requiere una proyección específica mínima.
- El cliente SSR utiliza sesión y clave publicable por petición.
- `utils/supabase/fetch.ts` desactiva caché, bloquea redirecciones y fija un timeout de cinco segundos. Las cargas necesitan evaluar su duración sin degradar ese contrato para autenticación y listados.
- `ModalDialog` delega cierre por Escape y fondo a `onClose`; el bloqueo durante escrituras debe aplicarse también en ese callback.
- La limpieza de sesión y el modal compartido se deben conservar al sustituir el estado demostrativo.

### Documentación consultada

- Dependencias del proyecto: Next.js `16.4.6`, React `19.3.0`, `@supabase/supabase-js` `2.120.0` y `@supabase/ssr` `0.12.7`.
- Guías incluidas en `node_modules/next/dist/docs/`: autenticación con Cache Components, Route Handlers y configuración de Server Actions.
- Context7: documentación de Next.js sobre multipart y límites de Server Actions; la fuente devuelta corresponde a `16.4.5`, contrastada con las guías de la versión instalada.
- El límite predeterminado documentado de Server Actions es 1 MB. No enviar cinco fotos de 5 MB mediante una acción sin diseñar primero transporte y límites adecuados.
- Context7: buckets privados de Supabase, políticas de archivos y entrega autenticada frente a URLs firmadas. Las URLs firmadas omiten la comprobación de políticas durante su uso; no cumplen por sí solas la revocación exigida por esta spec.
- Consultado el índice vigente del changelog de Supabase. No se están actualizando SDK ni CLI en este paso.
- Skills cargadas: Supabase, buenas prácticas de Postgres y API Engineer.

Fuentes:

- [Acceso a archivos de Storage](https://supabase.com/docs/guides/storage/security/access-control).
- [Entrega de archivos](https://supabase.com/docs/guides/storage/serving/downloads).
- [Changelog de Supabase](https://supabase.com/changelog).

### Avisos previos del proyecto

- Advisors de rendimiento y salud no devolvieron avisos.
- RLS sin políticas en las dos tablas privadas de invitaciones: hallazgo informativo consistente con su falta deliberada de acceso directo desde clientes.
- Advisor informa ejecución de `public.rls_auto_enable()` por `anon` y `authenticated`. Es un hallazgo previo, no causado por SPEC 13; no se modificaron permisos ni se considera diagnosticado o corregido en este paso.
- Advisor informa protección de contraseñas filtradas deshabilitada. No se cambió configuración de Auth.

Remediaciones de referencia:

- [Función SECURITY DEFINER accesible a anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable).
- [Función SECURITY DEFINER accesible a authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).
- [Protección de contraseñas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

### Entorno local y límites de la evidencia

- `docker.exe` está disponible en PATH; no se ha comprobado que el daemon ni un stack local estén activos.
- No existe `supabase/config.toml`; no se ha inicializado ni arrancado un entorno local.
- Los pasos de migración deben comprobar la viabilidad de pruebas locales antes de aplicar cambios remotos y documentar cualquier limitación.
- No se ejecutaron build, tipos, lint, pruebas de navegador ni pruebas de publicaciones: este paso solo añade este documento de inspección.
- No se creó ninguna fixture ni hay datos de prueba que limpiar en este paso.
- No se modificaron aplicación, dependencias, configuración, spec aprobada ni cambios previos del usuario.

## Paso 2 — Modelo persistente y restricciones

### Archivos

- `supabase/migrations/20261209211114_create_posts.sql`, creado con `supabase migration new create_posts`.
- `supabase/tests/posts.test.sql`.
- `.playwright-mcp/spec-13-db-check.cjs`.
- Este documento actualizado con resultados y limitaciones.

### Modelo implementado

- Enumeraciones `post_type` y `post_recipient_mode` con los códigos acordados.
- Tablas `posts`, `post_children` y `post_photos`, con UUID, referencias restrictivas e índices de acceso.
- Autor verificado frente a `auth.uid()`, perfil activo staff/admin y guardería coincidente; fecha impuesta en servidor.
- Texto no vacío, sin espacios exteriores y máximo 3.000 caracteres de PostgreSQL; conserva saltos interiores.
- Destinatarios activos, propios, únicos y coherentes con la sala cuando corresponda.
- Restricciones diferidas para impedir confirmar publicaciones sin destinatarios, snapshots parciales de sala o fotos sin consentimiento.
- Referencias históricas no se recalculan al trasladar niños, archivarlos o incorporar nuevos integrantes después de la publicación.
- Posiciones únicas de 0–4 limitan a cinco los metadatos de imágenes por publicación.
- Tamaño de 1–5.000.000 bytes, MIME admitido, extensión coherente y ruta vinculada a guardería/publicación.
- RLS permite lectura únicamente a personal activo propio. Los metadatos de fotos se ocultan si algún destinatario histórico no consiente o no es consultable.
- Sin INSERT, UPDATE, DELETE ni TRUNCATE concedidos a clientes. Sin lectura concedida a `anon` o `service_role`.
- Helpers de trigger privados, SECURITY INVOKER, con `search_path` vacío y sin ejecución directa concedida a clientes.
- No se han añadido todavía operaciones de escritura para la aplicación: se incorporan con las cargas y la confirmación controlada de los pasos siguientes.

### Verificación local reproducible

`docker info` confirmó que el daemon no está disponible. Tampoco se encontró `psql` o `pg_ctl` en PATH.
No se arrancó Docker Desktop ni se inicializó un stack externo sin pedirlo.

Se instaló una herramienta de pruebas exclusivamente en el directorio temporal aprobado, sin modificar `package.json` ni `package-lock.json` del proyecto:

```powershell
npm install --prefix "$env:LOCALAPPDATA\Temp\opencode\spec-13-db-check" --no-audit --no-fund --save-exact @electric-sql/pglite@0.3.6
node .playwright-mcp/spec-13-db-check.cjs
node --check .playwright-mcp/spec-13-db-check.cjs
```

El runner permite elegir otra ubicación mediante `SPEC13_PGLITE_MODULE`.
Ejecuta las migraciones locales sin alterarlas sobre PostgreSQL embebido y crea únicamente las estructuras mínimas de Auth necesarias para las pruebas.
No lee credenciales ni se conecta a servicios remotos.

Resultado final:

```text
local PostgreSQL version: 170005
migration passed: 20261209211114_create_posts.sql
transactional test passed: auth-access.test.sql
transactional test passed: rooms.test.sql
transactional test passed: children.test.sql
transactional test passed: parent-invitations.test.sql
transactional test passed: posts.test.sql
SPEC 13 step 2: local SQL integrity, RLS and rollback passed; no hosted writes
```

Además pasan todas las migraciones locales previas, `node --check` del runner y `git diff --check` de los archivos ya seguidos.
Tras los tests con rollback, las tablas nuevas y `children` permanecen vacías en esa base efímera.

Cobertura de publicaciones: roles, ausencia de identidad, aislamiento, autor/fecha, categorías, texto, referencias, duplicados, estado activo, sala vacía, snapshot incompleto, consentimiento, metadatos de imágenes, permisos mínimos y cambios posteriores de rol/estado.
Incluye traslado de un destinatario de sala seguido de retirada de consentimiento, conservando texto y vínculos históricos.

### Límites y resultados iniciales

- El proyecto remoto usa PostgreSQL `17.12`; la prueba embebida usa `17.5`. Comparte versión mayor, pero no sustituye una prueba del stack de Supabase o del parche remoto exacto.
- La primera instalación sin versión fijada trajo PGlite `0.6.3` con PostgreSQL 19. Una regresión previa de salas falló por diferencia en el error de FK restrictiva. Se fijó `0.3.6` y se repitió toda la ejecución; no se cambiaron los tests previos para ocultar la diferencia.
- El arranque del motor embebido en Windows imprime diagnósticos de rutas. A pesar de esos mensajes, la inicialización, las migraciones y las cinco suites terminaron correctamente con código de salida cero.
- No se ha aplicado la migración al proyecto remoto. No se ha modificado su historial ni sus datos.
- Los tamaños y formatos comprobados aquí corresponden a metadatos SQL; comprobar bytes reales y archivos corruptos pertenece a las cargas del paso 3.
- Entrega autenticada de imágenes, carreras entre conexiones reales y autorización del almacenamiento siguen pendientes. No se dan por verificadas por estas pruebas.
- No hay cambios de interfaz, transporte, dependencias de aplicación, configuración ni spec aprobada. No se ejecutaron build o navegador porque no se modificó la aplicación.
- No se hicieron commits ni se alteraron los cambios previos del usuario.

## Pasos 3–9 — Implementación y comprobación local

### Flujo implementado

- Migración adicional `20261209212456_post_operations_and_storage.sql`, generada con la CLI. Ambas migraciones nuevas siguen sin aplicar al proyecto remoto.
- Rol `daycare_post_executor` sin login ni pertenencia de clientes; permisos limitados y funciones privilegiadas alojadas en `private`, con identidad de sesión, guardería y estado comprobados internamente.
- Operaciones preparadas idempotentes, slots de carga con huella del archivo original, confirmación atómica y abandono que no puede borrar publicaciones confirmadas.
- Bloqueos de actor/operación, destinatarios y sala para proteger la confirmación; las pruebas entre conexiones independientes se mantienen pendientes.
- Bucket privado `post-photos` y políticas que exigen clave de servidor además de sesión y autorización. Sin clave no hay carga directa, descarga ni creación de URL firmada desde un cliente normal.
- `POST_STORAGE_KEY` solo de servidor y su hash privado en base. No se generó ni configuró ninguna clave real durante esta implementación.
- Fotografías a través de la ruta autenticada, sin redirección ni optimizador. Permiso y consentimiento se vuelven a comprobar al entregar bytes.
- Decodificación y recodificación real con Sharp `0.35.6`, eliminación de metadatos, corrección de orientación estática, límites de 40 megapíxeles y diez segundos de evaluación.
- API para destinatarios, preparación, cargas binarias individuales de hasta 5 MB, confirmación/abandono, feed y entrega de fotos. Contrato y configuración en [spec-13-api.md](spec-13-api.md).
- Formulario con niños activos reales, sala o selección individual, texto obligatorio, previsualizaciones, conservación de valores y bloqueo de interacción durante envío.
- Recuperación explícita de respuestas inciertas mediante revisión del feed y comprobación del mismo UUID. No se reenvía automáticamente una escritura.
- Feed real, autor y fecha, cuadrícula, vacío, errores y 20 entradas con cursor estable y «Cargar más».
- La referencia histórica de sala es restrictiva; eliminar una sala vacía con publicaciones no borra su historial. El error de gestión de salas ahora contempla niños o publicaciones asociados.
- Retirados `app/lib/post-form.ts`, publicaciones originales y `app/data/children.ts`, este último tras comprobar ausencia de consumidores. Se mantienen categorías y modal compartido.
- Proxy con respuestas JSON para estas rutas API; el resto conserva sus guardas y comportamiento.
- Herramienta administrativa separada para configurar el hash y limpiar abandonados/expirados. No se importa en la aplicación ni se ejecutó contra servicios reales.

### SQL ejecutado

El runner de PostgreSQL 17 embebido aplica todas las migraciones locales y ejecuta con rollback:

1. `auth-access.test.sql`.
2. `rooms.test.sql`.
3. `children.test.sql`.
4. `parent-invitations.test.sql`.
5. `posts.test.sql`.
6. `post-operations.test.sql`.

Todas pasan. Las tablas de publicaciones, destinatarios, fotos y niños quedan vacías al finalizar la base efímera.
Los stubs de Auth/Storage son únicamente estructuras mínimas de prueba; las consultas, roles, RLS, funciones y triggers de las migraciones se ejecutan realmente en el motor de Postgres.

Cobertura adicional: preparación/publicación idempotentes, modificación de payload rechazada, archivos incompletos, atestación de servidor, metadatos de objeto, sobreescritura/borrado denegados, limpieza de abandonados, privacidad del hash, proyección acotada del autor y cursor con 25 registros y empates exactos de fecha.
Se comprobó que incorporar integrantes después de preparar una sala afecta a la publicación final, pero trasladarlos después de publicarla no modifica sus vínculos históricos.

### Imágenes reales

`node .playwright-mcp/spec-13-images-check.cjs` pasa con imágenes sintéticas generadas por Sharp.
Verifica JPEG/PNG/WebP, orientación, eliminación de EXIF, huella, MIME falso, archivos truncados, bytes inválidos, tamaño máximo y límite de píxeles.
No se utilizaron imágenes de menores ni archivos del usuario.

### Aplicación real contra simulación HTTP

Postman CLI `1.76.0` ejecutó:

```powershell
postman simulation run .playwright-mcp/spec-13-posts.sim.yaml --port 4904 --no-history --output ndjson
node --env-file=.env --env-file=.env.local .playwright-mcp/spec-13-dev-server.cjs
```

Aplicación de pruebas en `http://localhost:3123`; no se cambió la URL real del proyecto en archivos de entorno.
El lanzador sobreescribe los valores de prueba y deshabilita credenciales administrativas/correo heredadas en ese proceso.
El puerto 3103 ya estaba ocupado; se eligió 3123 sin detener el proceso ajeno.
No se publicó ningún mock ni se vinculó el repositorio a un workspace externo.

El mock es un subconjunto local del contrato de Supabase construido desde documentación y llamadas reales del código; no se descargó un mock oficial del propietario.
Se utiliza HTTP nativo sin el preprocesado `interceptRequests`: en la primera prueba ese preprocesado convirtió bytes PNG a texto UTF-8 y corrompió la respuesta. El cambio fue solo del simulador; la prueba final comprueba que el navegador decodifica realmente los bytes recibidos.
Los logs de la simulación registran solicitudes reales a Auth, Data API/RPC y Storage. Los métodos no modelados responden `501`.
Los logs transitorios se excluyen de Git; no contienen credenciales de producción.

Playwright ejecutó `spec-13-browser-check.js`, que pasó:

- Inicio de sesión mediante SDK y flujo real de la aplicación, contra Auth simulado.
- Destinatarios inicialmente vacíos; cancelar descarta texto y no publica.
- Categoría Foto con texto y sin archivo.
- Texto visible tras recargar.
- Carga, publicación y descarga de una imagen PNG real procesada por la aplicación.
- Ruta interna de imagen, respuesta privada sin caché y rechazo del ID anterior tras retirada de consentimiento.
- Fotos ocultas con texto conservado y bloqueo de selección sin consentimiento.
- Rechazo de guardado conserva texto y archivo seleccionado.
- Respuesta perdida tras confirmar: una sola publicación, sin reintento automático, recuperación manual del mismo intento.
- Error HTML del proveedor y reintento de lectura.
- Móvil: menú abre un único modal, Escape devuelve foco a hamburguesa y no hay desbordamiento horizontal.

Playwright ejecutó `spec-13-browser-errors.js`, que pasó:

- Lectura anónima 401; perfiles parent/pending 403.
- Origen ajeno 403 y UUID inválido 400.
- Dependencia que no responde: resultado 503 antes de nueve segundos.
- PNG corrupto rechazado por la aplicación antes de llegar a Storage.
- Publicar/Cancelar deshabilitados y Escape bloqueado mientras una solicitud real está retenida en tránsito; después se continúa la misma solicitud.
- 25 publicaciones de prueba: 20 iniciales, error al paginar conserva las 20 y reintento obtiene las restantes sin duplicados.
- Logout/login conserva las publicaciones del proveedor simulado y descarta la paginación retenida de la sesión anterior.

Capturas tras `document.fonts.ready`: `spec-13-feed-desktop.png`, `spec-13-form-mobile.png`, `spec-13-feed-mobile.png`.
Viewports: 1440 × 900 y 375 × 812. Las capturas solo contienen datos ficticios.
Se revisaron visualmente el feed de escritorio y el formulario móvil.
Las respuestas 400/401/403/404/503 intencionales generan entradas de consola de red; no implican un error de ejecución de React.
Al finalizar se reinició el estado del simulador y se comprobó `writes: 0`, `uploads: 0`, `posts: 0`, `objects: 0`; se limpiaron las cookies ficticias y se detuvieron únicamente la app de prueba y el simulador de SPEC 13.

### Comprobaciones generales

- `npm run build`: pasa con los cambios de aplicación finales.
- `npx next typegen` y `npx tsc --noEmit`: pasan.
- `npx eslint app utils/supabase/server.ts utils/supabase/proxy.ts scripts/post-storage-admin.cjs`: pasa.
- `node .playwright-mcp/supabase-ssr-check.cjs`: pasa, incluidos adaptador y transporte normales sin cambios de contrato.
- `npm audit --omit=dev --json`: cero vulnerabilidades de producción. No se ejecutó `npm audit fix` ni se actualizaron dependencias ajenas al alcance.
- No se ejecutaron correos ni se modificaron cuentas, niños, invitaciones o buckets remotos.
- No se hicieron commits. `skills-lock.json` y las skills sin commit son cambios previos del usuario y se preservan.

## Pendientes identificados antes de la autorización remota

- Autorizar expresamente el proyecto/entorno de despliegue y aplicar las dos migraciones nuevas; no se han hecho cambios de producción.
- Crear/configurar `POST_STORAGE_KEY`, registrar su hash y verificar que la versión de Storage del destino propaga la cabecera a sus políticas.
- Ejecutar el flujo integrado con Auth, Data API y Storage reales o un stack local completo; la simulación y el motor embebido no lo sustituyen.
- Verificar carreras reales entre conexiones de Postgres independientes: consentimientos, integrantes, confirmaciones paralelas y limpieza frente a publicación/cargas tardías.
- Verificar persistencia integrada tras reiniciar el servidor, cambiar de cuenta y volver a autenticar; las pruebas actuales de navegador usan el estado del proveedor simulado.
- Ejecutar el mantenimiento administrativo en un entorno de prueba autorizado y confirmar limpieza de objetos físicos, no solo filas/metadatos.
- Con esas pruebas, completar los checks pendientes y cerrar el estado de la spec mediante revisión humana.

## Activación y verificación real autorizadas — 2026-12-10

El usuario autorizó expresamente modificar el Supabase actualmente utilizado por la aplicación, configurar la clave y realizar pruebas sintéticas con limpieza posterior.
Se confirmó coincidencia de la URL local con el proyecto conectado antes de cualquier cambio.

### Migraciones y configuración definitivas

Aplicadas y verificadas en el historial remoto:

- `20261210205424_create_posts.sql`.
- `20261210205436_post_operations_and_storage.sql`.
- `20261210213407_fix_post_session_identity.sql`.
- `20261210214139_index_post_operations_daycare.sql`.

Los dos primeros archivos locales se alinearon con las versiones asignadas por MCP; no se volvieron a aplicar como migraciones nuevas.
La prueba real detectó que los permisos de `auth` del rol interno no coinciden con los del motor embebido. La corrección usa la identidad verificada de las variables de petición mediante un helper privado, sin conceder acceso adicional al esquema administrado Auth.
La revisión de rendimiento detectó una FK de operaciones sin índice; la última migración incorpora el índice correspondiente.

`POST_STORAGE_KEY` se generó en `.env.local`, ignorado por Git, sin imprimirla. Su hash se registró mediante la herramienta administrativa.
Se comprobó funcionamiento de la cabecera de servidor en el Storage del proyecto real.
No se modificaron las claves de invitaciones, contraseñas permanentes ni configuración de correo.

### SQL, SDK y concurrencia reales

- `supabase/tests/posts.test.sql` pasó sobre la base remota con rollback, sin conservar fixtures.
- La suite `post-operations.test.sql` se ejecuta completa localmente. Su ejecución remota se detuvo porque Storage prohíbe eliminar directamente filas de objetos por SQL, incluso en pruebas. No se deshabilitó esa protección; la transacción se revirtió y la limpieza se verificó mediante la API real.
- `.playwright-mcp/spec-13-live-check.cjs` utilizó cinco cuentas temporales de `spec-10-fixtures.cjs`, con credenciales solo en memoria y sin correos.
- Staff preparó una publicación real y cuatro llamadas concurrentes de confirmación devolvieron la misma publicación; se verificó una sola fila.
- Parent y personal de otra guardería no pudieron publicar para el niño de prueba ni consultar su entrada.
- Una imagen PNG sintética pasó por el Storage real y se comprobó igualdad de bytes al descargarla con sesión y cabecera de servidor.
- Un cliente normal sin la clave no pudo descargar el archivo ni obtener una URL firmada; tampoco pudo acceder el personal de otra guardería.
- El feed pudo mostrar el nombre de otro autor autorizado sin abrir el directorio de usuarios.
- Dos transacciones reales independientes se ejecutaron concurrentemente: una retiró consentimiento manteniendo el bloqueo durante cuatro segundos; la otra intentó confirmar una publicación de sala con imagen previamente cargada. La confirmación devolvió `code: consent` y no publicó.

### Navegador sobre Auth, base y Storage reales

Se inició un servidor de producción con el build actual en puerto 3124, manteniendo la configuración real y usando `APP_URL` de ese proceso para la prueba.

- Inicio de sesión real con cuenta temporal autorizada.
- Publicación desde el modal de una imagen procesada por la aplicación; guardado confirmado y decodificación real en navegador.
- Recarga conserva publicación e imagen.
- Después de retirar consentimiento, el feed conserva el texto y muestra el aviso de fotos ocultas.
- La ruta de imagen con el identificador anterior devuelve 404; no entrega bytes ni redirige a Storage.
- `spec-13-live-browser-check.js` verificó persistencia tras logout/login y aislamiento al iniciar sesión con otra guardería: estado vacío, sin entradas retenidas.

**Límite observado:** una descarga directa de Storage realizada por el cliente interno de pruebas devolvió una copia previamente obtenida tras retirar consentimiento, mientras la consulta de consentimiento ya devolvía falso. La aplicación no expone ese acceso: la ruta autenticada consulta primero `post_photos` sin caché y devolvió 404 correctamente. Por ello es esencial conservar la comprobación de metadatos en cada solicitud y no sustituirla por una URL de Storage, aunque tenga la cabecera interna. Las copias ya entregadas no pueden retirarse.

### Limpieza física y estado final

`.playwright-mcp/spec-13-live-cleanup.cjs` abandonó el intento rechazado y ejecutó dos veces la limpieza real mediante el transporte de la aplicación.
Se comprobó que el archivo físico abandonado desapareció y que las tres publicaciones confirmadas y sus objetos seguían presentes.
Después se eliminaron exclusivamente las dos imágenes sintéticas publicadas mediante la API administrativa de Storage.
SQL limitado a los UUID registrados retiró fotos, destinatarios, publicaciones, slots, operaciones y los dos niños sintéticos.
El helper eliminó salas y cuentas temporales tras limpiar las referencias; no se utilizaron borrados globales de datos de aplicación.

Estado remoto final comprobado:

```text
Auth: 5 cuentas originales
Perfiles: 5 originales
Salas: 1 original
Niños, invitaciones, vínculos: 0
Publicaciones, fotos, operaciones, cargas y objetos: 0
Bucket post-photos: privado
Hash de POST_STORAGE_KEY: configurado
```

Los fingerprints de IDs Auth y de identidad/rol/estado/nombre de perfiles coinciden exactamente con el estado anterior a las pruebas.
No se enviaron correos. Se preservó la cuenta parent permanente y sus credenciales.

Advisors de salud sin avisos. Los avisos de seguridad siguen siendo los previos: tablas privadas de invitaciones sin políticas de cliente, función preexistente `rls_auto_enable` y protección de contraseñas filtradas deshabilitada. No se ampliaron cambios a esos asuntos ajenos al alcance.
Se conserva el índice de autor aunque figure como aún no utilizado en un proyecto vacío; no se elimina un índice de integridad/acceso por ausencia inicial de tráfico.

Queda el cierre humano del estado de la spec. La configuración se aplicó al entorno local y al proyecto Supabase autorizado; un futuro despliegue web externo deberá recibir la misma variable secreta de servidor por su gestor de entorno, nunca por el chat.
