# SPEC 09 — Autenticación y protección de rutas

Fecha: 2026-12-08.

## Resultado

Login real de Supabase Auth mediante email y contraseña, con acceso exclusivo para staff y admin activos, guardería propia, renovación SSR, logout local y protección en servidor.

Se conserva el estado `Aprobado` para revisión humana. No se realizaron commits automáticos.

## Base de datos

- Proyecto conectado contrastado con la configuración local. Estado inicial: una cuenta Auth, un perfil y cinco guarderías.
- Migración `20261208181249_allow_own_auth_profile_reads.sql` aplicada por MCP. El SQL del historial remoto coincide exactamente con el archivo local.
- SELECT por columnas del perfil propio y guardería propia de staff/admin activos; sin escrituras a clientes ni acceso anónimo.
- `supabase/tests/auth-access.test.sql` ejecutado en una transacción con rollback: staff y admin de dos guarderías, parent, pending, columnas restringidas, ausencia de escrituras y acceso sin identidad.
- `node --env-file=.env .playwright-mcp/spec-09-live-rls.cjs`: correcto contra la Data API real. Cada cuenta obtiene una fila propia, no lee otra guardería o perfil, y no puede actualizar rol o guardería ni consultar columnas adicionales. El cliente anónimo no accede.
- Docker no estaba disponible; no se ejecutó una base local.

## Navegador contra Supabase real

Build de producción en puerto 3220, con cinco cuentas ficticias temporales: staff, admin, parent, pending y cuenta sin perfil. Se usaron dos guarderías existentes, sin modificarlas.

`.playwright-mcp/spec-09-fixtures.cjs` generó credenciales aleatorias solo en memoria. Su endpoint local de preparación informó IDs de fixtures, sin credenciales, para marcar pending y eliminar únicamente el perfil de la fixture missing mediante MCP. No se modificaron cuentas reales.

La prueba reproducible `.playwright-mcp/spec-09-browser-check.js`, ejecutada por Playwright MCP, pasó:

- Visitantes redirigidos en feed, listado y perfiles conocidos y desconocidos, conservando destino.
- Respuestas HTML y RSC de visitantes sin contenido protegido.
- Cookie malformada rechazada.
- Login de staff y admin, con identidad y guardería correctas.
- Restauración del perfil solicitado después del login.
- Cookies persistentes, recarga autenticada y apertura de un contexto nuevo con las cookies persistentes mantenidas exclusivamente en memoria.
- Renovación real: se adelantó la expiración almacenada de la sesión de prueba, sin alterar la firma del JWT, y se comprobó rotación del refresh token y nueva expiración.
- Alta de niño y publicación en memoria funcionales tras autenticar.
- Logout en escritorio y móvil, sin cookies de sesión ni contenido privado retenido en el documento.
- Volver mediante historial no permite recuperar una pantalla privada.
- Cambio de cuenta sin heredar niños ni publicaciones de la anterior.
- Parent, pending y perfil ausente rechazados, con aviso, sin sesión, manteniendo email y limpiando contraseña.
- Contraseña incorrecta con error genérico y limpieza del campo.
- Destino externo manipulado en el formulario rechazado nuevamente en servidor.
- Menú móvil sin desbordamiento a 375 × 812.

Pruebas adicionales realizadas con Playwright:

- Botón deshabilitado y un único envío durante una petición deliberadamente demorada; error asociado y enfocado.
- Una sesión autorizada que abre login redirige al destino interno.
- Cambio de estado de una fixture ya autenticada a pending: la siguiente navegación deniega acceso, cierra sesión y descarta layouts privados retenidos. Se restauró únicamente esa fixture antes de limpiarla.
- Vinculación demostrativa de familiar, limpieza al cambiar de cuenta y coordinación del menú móvil con el modal de publicación, sin diálogos superpuestos y con restauración de foco.

### Capturas

Tras `document.fonts.ready`:

- `spec-09-desktop.png`: perfil y navegación a 1440 × 900.
- `spec-09-mobile-menu.png`: menú e identidad a 375 × 812.
- `spec-09-mobile-login.png`: login vacío a 375 × 812.

## Fallos HTTP simulados

```text
postman simulation run .playwright-mcp/supabase-auth-failures.sim.yaml --port 4900 --no-history
node .playwright-mcp/spec-09-failures.cjs
```

Resultado correcto. Los logs del simulador confirmaron llamadas reales del SDK a Auth, Data API y logout.

- Error JSON 503 de Auth y del perfil: acceso denegado temporalmente, sesión conservada y respuesta del proxy 503 con Reintentar.
- Error HTML 500 de un upstream: mismo tratamiento, sin filtrar contenido ni borrar cookies.
- Guarda compartida ejecutada sin proxy: redirige visitantes y perfiles denegados, y no entrega datos ante indisponibilidad.
- Logout remoto fallido no anuncia éxito. El SDK instalado elimina primero la sesión local por petición explícita del usuario; la aplicación distingue esa limpieza de una revocación remota no confirmada.
- Fallo al verificar identidad antes del logout no limpia la sesión.
- Validación de formulario en servidor sin devolver la contraseña en su estado.
- Destinos externos, barras invertidas, rutas públicas y variantes codificadas peligrosas rechazados.

El mock usa un subconjunto documentado del contrato Supabase en `supabase-auth-contract.yaml`; modela solo las llamadas de estos escenarios. No se buscó ni publicó un mock en un workspace externo: es una simulación local específica de fallos, complementada por las pruebas reales anteriores. No se guardan logs de peticiones con cuerpos o headers de autenticación.

Estas pruebas de fallos ejecutan los helpers y acciones reales con SDK real sobre HTTP y adaptadores de contexto Next.js; no son una ejecución completa del navegador durante una caída real del servicio.

## Pruebas de proyecto

- `npm run build`: correcto, conservando Cache Components y Partial Prefetching.
- `npx next typegen` y después `npx tsc --noEmit`: correctos.
- `npx eslint app utils/supabase proxy.ts`: correcto.
- Lint de los scripts y mock modificados: correcto. `npm run lint` global conserva dos errores previos en `references/pantallas/support.js` y warnings previos; ese runtime no se modificó.
- `node .playwright-mcp/supabase-ssr-check.cjs`: correcto, incluyendo propagación de cookies, opciones y cabeceras entre escrituras.
- Sin nuevas dependencias ni cambios en `references/`.

## Ajustes detectados durante verificación

- Inicialización asíncrona del SDK emitía diagnósticos de lectura de tiempo durante prerenderizado en servidor, aunque el build terminaba. `connection()` fuera del try/catch de la guarda evita inicializarlo durante prerenderizado; el build y las navegaciones se repitieron sin esos diagnósticos.
- La navegación cliente al login retenía DOM privado oculto mediante Activity, pese a invalidar cachés y cambiar de grupo. Logout usa navegación completa; login descarta documentos con el marcador de una sesión privada retenida. Se verificó la eliminación efectiva del DOM y del estado, no solo su invisibilidad.
- Continúa un warning no fatal `MaxListenersExceededWarning` de listeners `close` sobre `ServerResponse` durante navegación con el servidor de producción. No impidió las comprobaciones; no se ocultó ni se atribuyó a una causa no demostrada.
- El servidor de desarrollo que seguía abierto conservó una fábrica de módulos obsoleta tras mover los proveedores: emitía errores de validación instantánea al abrir login. Se reinició ese servidor; una navegación nueva a una ruta privada volvió al login con cero errores de consola. El servidor actualizado queda disponible en `http://localhost:3000`.

## Limpieza y avisos

- Se eliminaron las cinco cuentas temporales mediante la API administrativa.
- Estado posterior confirmado: una cuenta Auth, un perfil, cinco guarderías y cero cuentas temporales de SPEC 09.
- No se guardaron contraseñas o tokens reales en archivos o evidencias.
- Advisors de rendimiento y salud sin avisos. Los avisos informativos de RLS sin políticas desaparecieron tras añadir las políticas acordadas.
- Permanecen avisos previos fuera del alcance: ejecución de `public.rls_auto_enable()` por anon/authenticated y protección de contraseñas filtradas deshabilitada.
- Referencias de remediación: [función ejecutable por anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [función ejecutable por authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable), [protección de contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).

Registro, recuperación, activación y persistencia de los datos demostrativos siguen fuera de alcance.
