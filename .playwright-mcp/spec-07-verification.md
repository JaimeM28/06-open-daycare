# SPEC 07 — Evidencia de implementación y verificación

Fecha: 2026-11-27. Rama: `spec-07-daycares`. Sin commits automáticos.

## Resultado final

- **25 de 25 criterios verificados**, sin bloqueos pendientes.
- La base remota tiene `public.daycares` y exactamente cinco guarderías ficticias.
- La implementación de lectura y navegación está comprobada contra una simulación HTTP de Postman y contra Supabase real.
- El usuario configuró una clave de tipo secret válida en el `.env` ignorado. No se copió su valor a código, informes o logs.
- Los criterios 9 y 11 se cerraron tras verificar la navegación real y cambiar temporalmente el nombre en Supabase, recargar sin rebuild y restaurar el nombre original.
- La spec conserva el estado **Aprobado**, sin cambiar alcance ni texto de los criterios.

## Base de datos real

- Migración remota `20261127212235`, nombre `create_daycares`.
- Copia local: `supabase/migrations/20261127212235_create_daycares.sql`.
- El CLI generó inicialmente el archivo mediante `supabase migration new create_daycares`; se alineó su versión con la asignada por MCP para evitar que otro despliegue la considere pendiente.
- Columnas comprobadas mediante `information_schema.columns`: `id uuid NOT NULL DEFAULT gen_random_uuid()`, `name text NOT NULL`, `created_at timestamptz NOT NULL DEFAULT now()`.
- RLS activado; sin políticas de acceso para clientes.
- Inspección de permisos: `anon` y `authenticated` sin acceso; `service_role` con `SELECT` y sin `INSERT`.
- Registros comprobados: Guardería Soles, Guardería Estrellitas, Guardería Arcoíris, Guardería Pequeños Pasos y Guardería Luna.
- `.env` tiene URL, ID de Guardería Soles y una clave secreta válida configurados. La clave estuvo inicialmente vacía y luego se configuró por error una pública; el usuario corrigió finalmente el tipo. No se copiaron valores de credenciales al informe.
- Pruebas ejecutadas dentro de una transacción revertida: UUID automático, PK duplicada, nombre nulo, fecha nula, nombre vacío, espacios y tabulación/salto de línea. Se rechazaron los valores inválidos y el recuento final permaneció en cinco filas.
- La migración se ejecuta una sola vez mediante su historial. No volver a ejecutar el seed ni aplicar el mismo SQL como una nueva migración.

## Consulta HTTP y escenarios simulados

El mock se generó localmente desde `spec-07-supabase.openapi.yaml`, que documenta la lectura de PostgREST utilizada. No es un mock publicado por Supabase ni se buscó o publicó en un workspace remoto. Las rutas de control son exclusivas del servidor de pruebas local.

- Simulación: `spec-07-supabase.sim.yaml`.
- Handler: `spec-07-supabase-mock/default.js`.
- Inicio: `postman simulation run .playwright-mcp/spec-07-supabase.sim.yaml --port 4907 --output ndjson --no-history`.
- Aplicación real de producción contra la simulación: `http://localhost:3108`.
- Aplicación con `.env` local: `http://localhost:3107`. Se comprobó inicialmente el fallback sin clave y, tras configurarla, la conexión real.
- Referencia HTML: `http://127.0.0.1:8107/feed.dc.html`.
- Se utiliza únicamente una credencial ficticia en la simulación; no funciona contra Supabase.

`node .playwright-mcp/spec-07-data-check.cjs` terminó con **18 comprobaciones satisfactorias**:

- Lectura del nombre, recorte de espacios y segunda lectura sin caché.
- Fila inexistente, tipo inválido, nombre vacío y JSON malformado.
- Errores HTTP JSON y HTML, HTTP 401, servidor inaccesible y timeout de cinco segundos.
- URL inválida, protocolo no HTTP, UUID inválido y cada variable requerida ausente.
- Contrato HTTP: `select=name`, filtro `id=eq.<ID configurado>`, `limit=1` y header `apikey`.

El runner transpila el módulo real y omite solo el marcador `server-only` para ejecutarlo en Node. No sustituye `fetch`: las llamadas viajan por HTTP a Postman. El build de Next.js conserva y comprueba el marcador `server-only`.

Resultados: `spec-07-data-results.json`. Tráfico: `spec-07-simulation.ndjson`.

## Navegador, diseño y regresiones

- Feed, listado y perfil de Mateo muestran el nombre recibido desde servidor en la simulación.
- Cambiar el nombre en el mock y recargar actualiza la interfaz sin reconstruir la aplicación. Después se repitió satisfactoriamente esta comprobación contra Supabase real.
- Errores simulados, fila ausente, datos inválidos y timeout muestran «Sala Soles».
- El servidor configurado con el `.env` real sin clave también muestra «Sala Soles».
- Con dos segundos de demora, el fallback es visible y el menú se abre y permanece abierto cuando llega el nombre. `Suspense` se limita al texto para no desmontar la navegación.
- Escritorio: sidebar de 248 px, sin desbordamiento a 1440 × 900.
- Móvil: cabecera y panel con el mismo nombre, sin desbordamiento a 375 × 812.
- Prueba adicional con un nombre largo sin espacios: detectó un desbordamiento de la marca compacta. Se corrigió con `min-w-0 flex-1`, se reconstruyó y se verificó nuevamente sin desbordamiento.
- Cancelar publicación devuelve el foco a la hamburguesa; Escape cierra el panel; navegar a Niños también lo cierra.
- Desde el menú móvil, «Nueva publicación» cierra el menú antes de abrir el formulario. Solo aparece un diálogo.
- Alta ficticia «Prueba Integración», vinculación ficticia y creación de una publicación se ejecutaron correctamente en memoria. Publicar desde perfil navega al feed y muestra la nueva tarjeta. No se enviaron escrituras a Supabase.
- Login y activación no muestran sidebar ni hamburguesa y no aumentan las consultas registradas por el mock. Metadatos y otros textos de sala permanecen intactos.
- El HTML de la aplicación no contiene la clave ficticia ni el UUID de configuración. El navegador no realiza solicitudes a `/rest/v1/`; solo lo hace el servidor.
- `node .playwright-mcp/spec-07-security-check.cjs` examinó inicialmente 77 archivos y, en la revisión final, 81 archivos de código, bundles cliente, documentación y evidencias contra los dos valores locales configurados, sin encontrar filtraciones. Resultado: `spec-07-security-results.json`. La revisión final incluye la clave secreta real configurada por el usuario.
- No se detectaron errores de ejecución ni hidratación en la aplicación. El navegador emitió avisos previos de `autocomplete` en las demos de autenticación. El servidor de referencias devolvió un 404 para su favicon, ajeno a la aplicación.

Capturas, realizadas tras `document.fonts.ready` y con scroll inicial cero:

- `spec-07-desktop.png` y `spec-07-reference-desktop.png`.
- `spec-07-mobile.png` y `spec-07-reference-mobile.png`.
- `spec-07-mobile-menu.png`.
- `spec-07-loading-mobile.png`.
- `spec-07-live-desktop.png`, `spec-07-live-mobile.png` y `spec-07-live-mobile-menu.png`: lectura real en las tres ubicaciones.
- `spec-07-live-updated-name.png`: nombre actualizado directamente en Supabase, visible tras recargar sin rebuild.

Se inspeccionaron visualmente las capturas. La referencia de escritorio mantiene la disposición original; la aplicación cambia el nombre acordado. La referencia móvil no es responsive y conserva el sidebar de escritorio: la aplicación mantiene la adaptación móvil implementada en specs anteriores, no ese recorte.

## Comandos finales

| Comando | Resultado | Evidencia |
| --- | --- | --- |
| `npm run build` | Correcto | `spec-07-build.log` |
| `npx next typegen` | Correcto | `spec-07-typegen.log` |
| `npx tsc --noEmit` | Correcto | `spec-07-types.log` |
| `npx eslint app` | Correcto | `spec-07-eslint-app.log` |
| `npm run lint` | Dos errores previos en `references/pantallas/support.js` | `spec-07-lint.log` |
| `node .playwright-mcp/spec-07-data-check.cjs` | 18 comprobaciones correctas | `spec-07-data-results.json` |
| `node .playwright-mcp/spec-07-security-check.cjs` | Sin filtraciones detectadas | `spec-07-security-results.json` |

El lint global mantiene `ReactDOM.render` obsoleto y asignación a `module`, más nueve advertencias previas, incluida una en un artefacto de SPEC 05. No quedan errores nuevos de los mocks o de la aplicación.

## Documentación y decisiones técnicas verificadas

- Skills `supabase`, `supabase-postgres-best-practices` y sus reglas de RLS.
- Guías locales de Next.js: Server and Client Components, Caching y `connection()`.
- Context7 sobre lectura exclusiva de servidor, `server-only`, `Suspense`, entorno en tiempo de ejecución y claves opacas en `apikey`.
- Se conserva `cacheComponents` y `partialPrefetching`; login y activación siguen estáticos y las páginas con navegación tienen regiones dinámicas.
- Se extrajo `feed-content.tsx` adicionalmente porque el feed importaba el sidebar desde una página cliente. La página ahora compone en servidor sin modificar la interacción ni los proveedores.
- La migración concede explícitamente `SELECT` a `service_role`, conforme al cambio vigente de [exposición de tablas de la Data API](https://supabase.com/changelog/45329-breaking-change-tables-not-exposed-to-data-and-graphql-api-automatically).

## Avisos de seguridad

- [RLS sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy): aviso informativo esperado para `daycares`, que deliberadamente no permite acceso directo a clientes.
- Avisos anteriores a esta implementación en `public.rls_auto_enable()`: ejecutable por [anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable) y por [authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) como `SECURITY DEFINER`. No se modificó esa función, que queda fuera del alcance.

## Primer intento de conexión real

- Se reinició el servidor de producción con el `.env` actualizado y sin variables de simulación.
- La interfaz conservó el fallback y no mostró Guardería Soles.
- La prueba directa segura `spec-07-live-probe.cjs` confirmó el proyecto correcto, credencial de tipo `publishable`, HTTP 401 y código PostgreSQL `42501` (permisos insuficientes). Resultado sin credenciales: `spec-07-live-probe.json`.
- Se consultaron los logs del proyecto y los avisos de seguridad, rendimiento y salud. No hay nuevos avisos de rendimiento o salud; se mantienen los avisos de seguridad ya descritos.
- No se relajaron permisos ni RLS para hacer funcionar una clave pública. La tabla y sus cinco registros permanecen sin cambios.
- Los criterios 9 y 11 se mantuvieron pendientes en ese intento, sin relajar la seguridad.

## Validación real completada

- La prueba directa segura confirmó credencial de tipo secret, proyecto correcto, HTTP 200 y una fila con el nombre esperado. Resultado actualizado: `spec-07-live-probe.json`.
- Se reinició el servidor de producción en el puerto 3107 con el `.env` real y sin variables de simulación. No se reconstruyó la aplicación.
- Playwright verificó «Guardería Soles» en sidebar de escritorio a 1440 × 900 y en cabecera y menú móvil a 375 × 812. Sin desbordamiento, errores de ejecución ni peticiones REST desde el navegador.
- Se cambió exclusivamente la fila seleccionada a «Guardería Soles - verificación» mediante SQL y se recargó la página. El nombre actualizado apareció sin rebuild.
- Se restauró «Guardería Soles» mediante un UPDATE condicionado al valor temporal. Una nueva recarga confirmó la restauración en la interfaz.
- La tabla conserva exactamente cinco registros. Los permisos y RLS no se modificaron.
- La revisión de secretos terminó con cero filtraciones detectadas. Los criterios 9 y 11 quedan marcados y la spec conserva el estado Aprobado para el cierre del usuario.
