# SPEC 10 — Gestión de salas

Fecha: 2026-12-08.

## Resultado

Los siete pasos están implementados en `spec-10-rooms`, sin commits automáticos.
Se conserva el estado `Aprobado` para revisión humana.
SPEC 11 no se ha implementado.

## Base de datos y migraciones

- Proyecto conectado confirmado contra el proyecto esperado antes de modificarlo.
- Inspección inicial: cinco guarderías, cuatro perfiles, cuatro cuentas Auth y ausencia de `rooms` y `children`.
- Inspeccionadas políticas y concesiones existentes antes de crear la tabla.
- Docker detenido: no se pudo verificar una base local. Las comprobaciones SQL se ejecutaron remotamente en transacciones con rollback.
- `20261208202449_create_rooms.sql`: tabla, UUID y fecha automáticos, nombre obligatorio de 1–80 caracteres sin espacios exteriores, FK restrictiva a guarderías e índice por `daycare_id`.
- SELECT para staff/admin activos de la guardería propia. INSERT, UPDATE y DELETE solo para admin activo propio.
- INSERT limitado a `daycare_id` y `name`; UPDATE limitado a `name`. Sin privilegios para anon ni service_role en esta tabla.
- Sin funciones SECURITY DEFINER nuevas. Los permisos se obtienen del perfil propio, no de metadatos editables.
- `20261208202456_seed_soles_room.sql`: exactamente una sala inicial «Soles» en Guardería Soles. La selección exige una única guardería coincidente, sin UUID generado hardcodeado.
- Ambas migraciones aplicadas por MCP. El texto SQL local se comparó con las sentencias del historial remoto y coincidió exactamente. Los nombres locales se alinearon con las versiones asignadas por MCP.
- El seed se ejecutó dos veces dentro de una transacción con rollback: no duplicó la sala ni modificó otras guarderías.

### Pruebas SQL

`supabase/tests/rooms.test.sql`, ejecutado satisfactoriamente:

- Admin, staff, parent, pending y admin de otra guardería.
- CRUD permitido para admin propio y bloqueado para el resto.
- Lecturas aisladas por guardería y sin identidad.
- Nombres repetidos permitidos; vacíos, espacios exteriores y más de 80 caracteres rechazados; 80 caracteres aceptados.
- Guardería, UUID y fecha no editables mediante los permisos de cliente.
- Retirada inmediata de escrituras al cambiar admin a staff.
- Retirada de acceso al cambiar estado a pending.
- FK impide borrar una guardería con salas, comprobada con una guardería ficticia sin usuarios para aislar la restricción.
- Sin acceso anónimo ni privilegio TRUNCATE.
- Todos los datos SQL ficticios eliminados mediante rollback.

## Navegador contra servicios reales

Build de producción en `http://localhost:3220`, reconstruido y reiniciado tras la corrección de foco.

`.playwright-mcp/spec-10-fixtures.cjs` creó cinco cuentas temporales en dos guarderías existentes: admin, otherAdmin, staff, parent y pending. Solo se cambió el estado de la fixture pending y temporalmente el rol de la fixture admin. Las credenciales se generaron aleatoriamente y permanecieron en memoria, sin archivos ni logs con contraseñas.

`.playwright-mcp/spec-10-browser-check.js` pasó sobre el build final:

- Visitante redirigido al login conservando `/salas` como destino.
- Login de admin vuelve a `/salas` y muestra su enlace de navegación.
- Listado vacío y cancelación de alta sin escritura.
- Validación de nombre vacío y longitud máxima.
- Creación con recorte de espacios, persistencia después de recargar y renombrado real.
- Dos salas con nombres iguales muestran sufijos diferentes.
- Confirmación de eliminación con foco inicial en Cancelar; cancelar conserva la sala y confirmar la elimina.
- Menú móvil incluye Salas para admin, cierra al navegar y no se superpone con el modal.
- Escape cierra el formulario sin guardar cuando no hay una petición en curso.
- Otra guardería no ve las salas de la primera.
- Staff no ve el enlace y acceder directamente a `/salas` vuelve a `/ninos`.
- Parent y pending permanecen sin acceso en login.

Las comprobaciones de actualización esperan el nuevo listado además del cierre del modal: el cierre y el render actualizado pueden completarse en instantes distintos.

### Pruebas adicionales de errores y carga

Con un formulario real abierto, se cambió únicamente el rol de la fixture admin a staff antes de enviar:

- La acción rechazó el guardado pese a que la pantalla había sido autorizada previamente.
- Se conservó el nombre introducido y el modal permaneció abierto.
- El error quedó anunciado y enfocado. Se corrigió el foco para aplicarlo después del render del error y del fin de la petición; se repitió la comprobación satisfactoriamente.
- Una petición deliberadamente demorada deshabilitó Guardar y Cancelar; Escape no cerró durante la escritura y se observó una única petición.
- Restaurado el rol de esa fixture, reintentar guardó correctamente y actualizó el listado.

### Capturas

Tras `document.fonts.ready`:

- `spec-10-desktop.png`: 1440 × 900, listado de nombres repetidos.
- `spec-10-mobile.png`: 375 × 812, formulario modal.

No existe una pantalla de referencia de Salas; se reutilizó la estructura, paleta, navegación y modal de la aplicación. No se modificó `references/`.

## SDK y acciones contra Data API real

```text
node --env-file=.env .playwright-mcp/spec-10-live-check.cjs
```

Resultado correcto:

- SDK real para autenticación, lecturas y escrituras.
- Acción real ejecutada con adaptadores locales de contexto Next.js; verifica acceso mediante `readAccess` real en cada llamada.
- CRUD de admin, lectura de staff y rechazo de escrituras de staff/parent/pending.
- Admin ajeno no puede leer ni modificar las salas de otra guardería.
- La acción ignora un `daycare_id` añadido al payload y utiliza la guardería verificada.
- La API directa rechaza reasignar guardería y nombres inválidos.
- Sin acceso anónimo.
- Validación de UUID, longitud Unicode y sufijos que se amplían ante colisión.
- `/salas` admitido como destino interno; variantes externas o inseguras rechazadas.

Los adaptadores de contexto no sustituyen el SDK ni su transporte HTTP. La ejecución completa de las Server Actions a través de Next.js se comprobó además en navegador.

## Fallos HTTP simulados

```text
postman simulation run .playwright-mcp/supabase-rooms-failures.sim.yaml --port 4901 --output ndjson --no-history
node .playwright-mcp/spec-10-failures.cjs
```

Resultado correcto. Se inspeccionaron eventos del simulador y se confirmaron llamadas HTTP reales a Auth, perfiles, guarderías y salas:

- Lectura y escritura correctas en el escenario de éxito.
- Errores JSON 503 y HTML 500 no anuncian éxito ni invalidan el listado.
- Timeout de cinco segundos en lectura/escritura, sin reintento automático de la escritura.
- Escritura incierta devuelve un aviso para actualizar el listado antes de repetir.
- Conflicto de FK 23503 devuelve el aviso de sala con niños asociados.
- Sala no disponible no se anuncia como renombrada.
- Cambio de rol a staff o estado a pending bloquea la acción.

Mock local propio del subconjunto usado de Supabase Auth y Data API, coherente con las respuestas observadas en las pruebas reales. No se buscó ni publicó un mock en un workspace externo porque se trata de una simulación local específica de fallos. No sustituye las pruebas RLS contra la base real.

La prueba ejecuta repositorio, autorización y acción reales con SDK real sobre HTTP y adaptadores locales del contexto Next.js; no es una prueba de navegador con un servicio remoto caído. No se publicaron simulaciones ni guardaron logs de cuerpos o headers de autenticación en el repositorio.

## Verificación de proyecto

- `npm run build`: correcto.
- `npx next typegen` y `npx tsc --noEmit`: correctos.
- `npx eslint app utils/supabase proxy.ts` y lint de los nuevos scripts y mock: correctos.
- `node .playwright-mcp/supabase-ssr-check.cjs`: correcto.
- `npm run lint`: conserva dos errores anteriores en `references/pantallas/support.js` y warnings anteriores; sin errores nuevos en los archivos afectados.
- Sin dependencias nuevas ni cambios de configuración de caché.

## Limpieza y estado final

- Cinco cuentas temporales y sus salas de prueba eliminadas.
- Confirmado: cuatro cuentas Auth, cuatro perfiles, cinco guarderías y una sala persistente «Soles».
- Cero cuentas y salas temporales de SPEC 10.
- Las cuentas permanentes existentes no se modificaron.
- Se conserva `Aprobado` para revisión humana, con criterios comprobados; no se realizaron commits.

## Avisos y límites

- Advisors de seguridad, rendimiento y salud completaron sus comprobaciones. Sin nuevos avisos por estas migraciones.
- Permanecen avisos previos ajenos al alcance: [función ejecutable por anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [función ejecutable por authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) y [protección de contraseñas filtradas deshabilitada](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- `children` todavía no existe. La restricción que impide eliminar salas con niños activos o archivados corresponde a SPEC 11; en esta etapa solo se comprobó anticipadamente el tratamiento de su error HTTP.
- Alta, listado y perfiles de niños siguen siendo demostrativos; no se conectaron a las salas persistidas.
