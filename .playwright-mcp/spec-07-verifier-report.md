# Verificación independiente — SPEC 07

Fecha: 2026-11-27. Spec: `specs/07-daycares.md`.

**Resultado: 25/25 criterios verificados; 0 fallidos; 0 bloqueados.** Se revisaron también todos los checks existentes. No fue necesario corregir implementación ni cambiar checks: ya estaban marcados y esta ejecución aporta evidencia nueva. Estado `Aprobado` preservado. Sin commits, cambios de rama ni modificaciones de trabajo ajeno.

## Evidencia por criterio

Numeración según el orden original, sin modificar el contrato.

| Nº | Resultado y evidencia de esta ejecución |
|---|---|
| 1 | PASS. MCP: exactamente tres columnas, tipos, obligatoriedad y defaults acordados. `spec-07-verifier-db.json`. |
| 2 | PASS. Inserción con UUID automático y duplicado rechazado por `unique_violation`, dentro de transacción con rollback. |
| 3 | PASS. NULL en nombre y fecha rechazados por `not_null_violation`, con rollback. |
| 4 | PASS. Cadena vacía, espacios y tabulador/salto de línea rechazados por `check_violation`, con rollback. |
| 5 | PASS. MCP: cinco nombres originales exactos; al terminar siguen cinco. |
| 6 | PASS. RLS activo, sin grants de clientes; SELECT real bajo roles anon y authenticated rechazado por `insufficient_privilege`, rollback. service_role solo SELECT. |
| 7 | PASS. Historial remoto versión 20261127212235/create_daycares y statements iguales al SQL local `supabase/migrations/20261127212235_create_daycares.sql`. No se reaplicó ni creó migración. |
| 8 | PASS. Comparación privada del entorno con UUID seleccionado: coincide. REST real 200 y una fila con nombre esperado: `spec-07-verifier-live-probe.json`. |
| 9 | PASS. Capturas `spec-07-verifier-desktop.png`, `spec-07-verifier-mobile.png`, `spec-07-verifier-mobile-menu.png`. |
| 10 | PASS. Menú y sidebar solo muestran seleccionada, sin selector. Inspección UI y `app/components/feed/sidebar-client.tsx:21-112`. |
| 11 | PASS. UPDATE condicional únicamente de nombre seleccionado; recarga del mismo build mostró «Guardería Soles Verificador». `spec-07-verifier-updated-name.png`. Restauración condicional en finally; comprobación posterior del nombre original y cinco filas. |
| 12 | PASS. Respuesta lenta: abrir menú mientras muestra Sala Soles, conservar diálogo DOM y foco al resolver Guardería Soles. También timeout de 5s con menú utilizable. `spec-07-verifier-loading.png` y `spec-07-verifier-browser.json`. |
| 13 | PASS. UI sin configuración efectiva, UUID inválido, UUID real inexistente y siete modos de respuesta/error: capturas `spec-07-verifier-absent-config.png`, `spec-07-verifier-invalid-id.png`, `spec-07-verifier-nonexistent-id.png`, `spec-07-verifier-fallback-*.png`. Además 18 pruebas de función/contrato, incluyendo eliminación efectiva de cada variable, 401, URL inválida y conexión rechazada: `spec-07-verifier-data-results.json`. |
| 14 | PASS. `app/lib/supabase/daycare.ts:1-34`: server-only, ID solo de entorno, proyección name, límite 1, apikey privado. Contrato HTTP comprobado por script y cero peticiones Supabase en navegador. |
| 15 | PASS. Escaneo de archivos versionados, app, bundles estáticos, logs y artefactos; cinco respuestas HTML reales. Dos secretos configurados buscados sin imprimir valores: cero coincidencias. `spec-07-verifier-security.json`. |
| 16 | PASS. Diff: login, activación, layout/metadatos y datos originales no modificados. Navegación real por ambas pantallas, sin sidebar; incremento de peticiones mock=0. OpenDayCare/Maestra · Soles y demás textos conservados en capturas. |
| 17 | PASS. X, Escape, clic fuera y navegación cierran; foco retorna a hamburguesa. Shift+Tab retenido en panel; menú→publicación deja un único diálogo; cancelar restaura foco; publicación válida funciona. Resize libera bloqueo tras ejecutar efectos. |
| 18 | PASS. Inspección visual de capturas a 1440×900 y 375×812; sin overflow DOM, botones accesibles. También 767/768; sidebar 248px desde 768. |
| 19 | PASS. Feed→Niños; búsqueda Mateo; perfil original; alta ficticia válida; perfil temporal/sin notas; volver al listado; invitación ficticia en Mateo; publicación para toda la sala. Todo en memoria, sin escrituras remotas. |
| 20 | PASS. Observadores de pageerror/console.error: cero errores en aplicación; servidores sin errores de ejecución/hidratación. Consola solo verbose de autocomplete en auth. Referencia tiene un favicon 404 ajeno. |
| 21 | PASS. `npm run build`, exit 0: `spec-07-verifier-build.log`. |
| 22 | PASS. `npx next typegen` y después `npx tsc --noEmit`, ambos exit 0: `spec-07-verifier-typegen.log`, `spec-07-verifier-types.log`. |
| 23 | PASS. `npx eslint app`, exit 0: `spec-07-verifier-eslint.log`. |
| 24 | PASS. `npm run lint`, exit 1: dos errores previos exclusivamente en support.js (ReactDOM.render:196 y module:1089), nueve warnings previos. `spec-07-verifier-global-lint.log`. No se corrigieron archivos ajenos al alcance. |
| 25 | PASS. Evidencia nueva bajo `.playwright-mcp/spec-07-verifier-*`; escaneo sin secretos. |

## Comparación visual

Se sirvió `references/pantallas/feed.dc.html` sin modificarlo ni importar runtime. Capturas nuevas de referencia e implementación al mismo viewport, scroll inicial y tras `document.fonts.ready`, zoom normal. Inspección con visión: escritorio mantiene fuentes Fredoka/Nunito, iconos, colores, geometría, sombras y tarjetas; la diferencia prevista es «Guardería Soles» en la marca. Capturas `spec-07-verifier-reference-desktop.png` y `spec-07-verifier-desktop.png`.

El HTML original no es responsive (captura `spec-07-verifier-reference-mobile.png`); no se considera patrón móvil de igualdad. Se inspeccionaron cabecera/panel móviles, fallback y final del feed (`spec-07-verifier-mobile-bottom.png`): sin cortes ni overflow y con desplazamiento de página. En escritorio el main desplaza independientemente.

## Documentación consultada

- Context7: resolución `/vercel/next.js` y consulta específica con versión instalada 16.4.6. Context7 no indexa esa versión y devuelve documentación actual; contraste con guías locales de la versión instalada.
- `node_modules/next/dist/docs/01-app/03-api-reference/04-functions/connection.md:80-85`: connection dentro de Suspense difiere hasta petición; su fallback forma shell. Compatible con el contrato de recarga; no se migra a io por preferencia general.
- `node_modules/next/dist/docs/01-app/01-getting-started/08-caching.md:103-156`: lectura fresca sin use cache y Suspense estrecho. Se verificó carga lenta sin desmontar menú y actualización real sin rebuild.
- `node_modules/next/dist/docs/01-app/01-getting-started/05-server-and-client-components.md:528-604`: server-only y variables privadas; no requiere añadir paquete. Se conserva layout servidor y composición server/client.
- [Next connection](https://nextjs.org/docs/app/api-reference/functions/connection), [Supabase seguridad API](https://supabase.com/docs/guides/api/securing-your-api), [claves nuevas](https://supabase.com/docs/guides/getting-started/migrating-to-new-api-keys), consultados mediante Context7 `/supabase/supabase`. apikey y aislamiento servidor correctos; sin ampliar grants.
- Skills Supabase/Postgres, referencia security-rls-basics y changelog vigente consultados. Sin cambios de esquema ni dependencias.

## Servidores y limitaciones

Servidores propios: 127.0.0.1:3907 (build con Supabase real), :3908 (mismo build con mock), :3909 (referencias), :3910 (intento de entorno vacío; no usado como evidencia), :3911 (configuración efectiva ausente), :3912 (UUID inválido), :3913 (UUID inexistente con base real), :4907 (mock HTTP existente ejecutado directamente). No se usó evidencia previa como sustituto de ejecución. El script de datos conserva su mensaje original «Postman HTTP simulation», pero en esta ejecución el mock existente se ejecutó directamente con Node, no se afirmó ejecución de Postman CLI.

Sin bloqueos ni fallos de implementación. Advisor de rendimiento vacío. Se confirman avisos previos sobre `public.rls_auto_enable()` fuera de alcance: [anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable). INFO de RLS sin políticas en daycares intencional para este contrato cerrado.

Al finalizar se detuvieron únicamente los ocho procesos propios de estos servidores. Los códigos 1 de sus shells corresponden a la detención explícita posterior a las pruebas, no a un fallo de arranque. Se preservó el servidor previo en puerto 3000. Escaneo final: 620 archivos y cinco respuestas, cero filtraciones; ESLint app repetido con exit 0. Spec permanece con sus 25 checks originales y estado Aprobado, sin edición.

No se detectaron candidatos verificados de fricción Next.js para feedback. La lectura instantánea del bloqueo de scroll antes de terminar efectos y el selector textbox en lugar de searchbox fueron problemas del procedimiento de prueba, resueltos esperando estado estable y usando searchbox; no regresiones de aplicación. Aprobación/cierre quedan al usuario.
