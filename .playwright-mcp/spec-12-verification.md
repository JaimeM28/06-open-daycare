# SPEC 12 — Verificación de invitaciones

Fecha inicial: 2026-12-08. Revisión final: 2026-12-09. Rama: `spec-12-parent-invitations`. Todos los criterios verificados. Sin commits automáticos. Se mantiene `Aprobado` para cierre humano.

## Implementación

- Migraciones aplicadas: `20261208223351_parent_invitations.sql` y `20261208233724_index_invitation_delivery_actor.sql`. Nombres alineados con el historial remoto. Sin seeds de familias.
- `parent_children` e `invitations` tienen RLS y permisos de lectura limitados a personal activo propio. Clientes sin INSERT/UPDATE/DELETE ni lectura de hashes.
- Datos de envío y límites en `private`; sin concesiones de lectura directa. Las funciones privilegiadas se alojan en `private`, con wrappers públicos SECURITY INVOKER y concesiones explícitas.
- `child_family` requiere sesión staff/admin propia. La operación administrativa interna comprueba nuevamente el perfil del actor pasado exclusivamente por el servidor. No autorizar con metadatos editables.
- El cliente administrativo solo se usa para invitaciones/aprovisionamiento, no para leer niños o sus perfiles. Clave secreta protegida por `server-only`.
- Creación idempotente por UUID de petición, unicidad pendiente por email/niño y bloqueo transaccional del niño/invitación. Aceptación y vínculo se confirman en una transacción; se admiten hermanos sin duplicar la cuenta.
- Renovación invalida el hash anterior y amplía siete días. Cancelación no elimina cuentas ni vínculos aceptados.
- Reenvíos: cooldown de un minuto. Gestión limitada a 60 comandos/hora por actor; inspección/aceptación a 60 comandos/hora por hash. Son límites de comandos internos, no de clics: una operación de envío puede utilizar varios comandos.
- Envíos cifrados con AES-256-GCM, IV aleatorio y UUID de invitación como AAD. Se elimina el contenido cifrado al confirmar envío, aceptar, cancelar o sustituir versión.
- Lease de 30 segundos para evitar envíos concurrentes. Recuperación manual con el mismo payload y clave de idempotencia; se bloquea después de 23 h 55 min y se pide renovar, sin asumir deduplicación indefinida del proveedor.
- Estado de envío independiente de aceptación; se informa aceptación por Resend, no entrega efectiva.
- Transporte de producción llama realmente a `https://api.resend.com/emails` con la API key de servidor. No hay flag de simulación ni sustitución del envío en la aplicación.
- Los enlaces usan fragmento, no query: no se envía el token en el GET. La página lo retira de la barra, conserva solo en memoria y no consume la invitación hasta confirmar. Cambios de fragmento se vuelven a validar.
- Activación pública aislada por el proxy, sin conceder acceso al portal privado de personal. La aceptación autentica en un cliente sin persistencia y cierra localmente esa sesión al terminar.

## Configuración

- `.env.local` ignorado por Git: `APP_URL=http://localhost:3000`, remitente acordado y clave de cifrado aleatoria generada sin imprimirla.
- La configuración existente contiene API key Resend y clave administrativa Supabase. No se imprimieron valores ni se copiaron a evidencias.
- Remitente: `OpenDayCare <invitaciones@mail.tu-oficio.jaime-miranda.com>`. Verificación del dominio confirmada por el usuario; no se consultó su estado mediante la API de Resend.
- Para producción, cambiar `APP_URL` por el origen HTTPS real. Un enlace localhost solo funciona en el equipo de desarrollo.
- No rotar la clave de cifrado mientras haya envíos recuperables pendientes.

## SQL sobre base real

Docker no está disponible. La migración y `supabase/tests/parent-invitations.test.sql` pasaron primero en una transacción con rollback. Después se aplicó la migración y se repitió el test sobre el esquema definitivo, también con rollback.

Resultado:

```text
invitations: isolation, account compatibility, lifecycle, idempotency, leases, sibling links, privacy and rate limits passed
```

Cobertura: admin/staff propios; parent/pending/otra guardería rechazados; lectura RLS, campos privados y funciones privilegiadas inaccesibles a clientes; cuentas incompatibles no reasignadas; aceptación idempotente; hermanos; duplicados; cancelación; vencimiento; renovación; invalidación del token anterior; cooldown; límite de aceptación; permiso retirado al cambiar rol/estado; un envío confirmado no se repite y un lease ocupado impide otra entrega.

## Navegador contra Auth y base reales

Build final reconstruido y servidor reiniciado en puerto 3000 tras cambios de código.

`spec-12-browser-check.js` pasó:

- Cuenta nueva creada desde invitación válida con contraseña y vínculo persistente.
- Cuenta parent existente acepta con su contraseña original, sin sobrescribirla ni modificar su perfil.
- Consulta autorizada de los dos familiares en el perfil del niño; persisten al recargar.
- Modal de alta con validación y cancelación sin escritura.
- Enlace inválido rechazado; token retirado de la barra.
- Parent sigue sin poder iniciar sesión en el portal del personal.
- Interfaz a 1440 × 900 y 375 × 812, sin overflow horizontal.

Se reutilizó `spec-10-fixtures.cjs` para cuentas temporales; `spec-12-live-fixtures.cjs` creó dos invitaciones por RPC, sin enviar correo, con credenciales y tokens solo en memoria. Se prepararon una sala y un niño ficticios expresamente para la prueba.

Capturas tras `document.fonts.ready`: `spec-12-activation-new.png`, `spec-12-activation-existing.png`, `spec-12-profile-desktop.png`, `spec-12-modal-mobile.png`. Contienen exclusivamente datos ficticios.

## Transporte Resend sobre HTTP simulado

```text
postman simulation run .playwright-mcp/spec-12-email.sim.yaml --port 4903 --no-history --output ndjson
node .playwright-mcp/spec-12-email-check.cjs
node --env-file=.env --env-file=.env.local .playwright-mcp/spec-12-actions-check.cjs
```

- Se ejecutó el módulo real de correo contra HTTP local. Solo el transporte del cargador de verificación redirige el destino al simulador; la aplicación conserva el endpoint real.
- Clave Resend sintética en todas estas pruebas, nunca la real.
- HTML escapado, cifrado autenticado y rechazo al cambiar el UUID/AAD comprobados.
- 503 JSON, 500 HTML, 403, timeout y respuesta perdida se manejan sin reintento automático.
- Recuperar manualmente un envío perdido con la misma clave produce un único registro de entrega en el simulador.
- Acciones reales con Auth, RLS, RPC y cifrado reales: creación y envío al simulador, repetición idempotente de petición, dos creaciones concurrentes sin duplicar invitación, cancelación y conservación de la invitación al fallar el correo.
- En la prueba de Node únicamente se adaptan el contexto Next.js, la invalidación y el destino HTTP del correo; el resto utiliza los módulos reales.
- Se inspeccionaron eventos NDJSON: POST `/emails` observado en los escenarios correctos, sin bodies ni headers de credenciales en el repositorio.

Mock propio local, basado en el contrato documentado de Resend. No se buscó ni publicó un mock externo porque solo se necesita esta simulación específica de errores.

## Concurrencia y fallos parciales reales

- `node --env-file=.env .playwright-mcp/spec-12-races.cjs run`: cuatro invitaciones con llamadas HTTP simultáneas desde clientes independientes. Aceptación frente a cancelación y frente a renovación: exactamente una operación gana, sin aceptar un token invalidado. Fixtures preparadas en salas/niños exclusivos de la prueba SQL y vencimiento de cooldown adelantado solo en esas fixtures.
- `node --env-file=.env --env-file=.env.local .playwright-mcp/spec-12-activation-failures.cjs`: operaciones reales de Auth/base. Se pierde deliberadamente la respuesta después de crear una cuenta y después de confirmar aceptación. Repetir con la misma contraseña recupera ambos flujos sin reemplazar cuentas. No se enviaron correos en estas pruebas.
- `node .playwright-mcp/supabase-ssr-check.cjs`: regresión de adaptadores SSR y comprobación explícita de la excepción pública de activación con no-store, no-referrer y noindex.

## Limpieza

- Invitaciones, vínculos, envíos privados y niño ficticios eliminados mediante SQL limitado al UUID registrado.
- Cuenta parent nueva eliminada mediante el helper, después de retirar sus referencias.
- Salas y cinco cuentas auxiliares limpiadas mediante el helper existente.
- Estado final remoto: cuatro cuentas Auth, cuatro perfiles, una sala, cero niños, cero invitaciones, cero vínculos y cero registros de envío.

## Envío real autorizado

- El usuario proporcionó una dirección destinataria y autorizó la prueba. No se reproduce esa dirección personal en este documento.
- Se ejecutó el flujo completo en el build real: login del actor temporal, modal de vinculación, Server Action, base de datos y POST a Resend con la clave real. Una única pulsación de Enviar; sin reenvíos automáticos.
- Resend aceptó el correo con identificador `01a25811-f636-788a-9c3c-fc0158ae4b44`. Estado persistido `delivery_status=accepted`; cuerpo cifrado eliminado tras confirmar el envío.
- Invitación `5f4284e1-639b-4024-b122-d79a7737a76a`, válida hasta `2026-12-15 23:51:41 UTC`. No se consultó ni copió el token del correo.
- El usuario confirmó recepción y aceptación. Se comprobó `status=accepted`, `accepted_at=2026-12-09 00:00:36 UTC` y exactamente un vínculo persistido antes de limpiar. El enlace de desarrollo apuntaba a `http://localhost:3000`.
- Mientras el usuario probaba el enlace se conservaron la invitación y el niño ficticio. El actor temporal estuvo desconectado globalmente y con perfil `pending`, sin acceso al portal.
- Tras confirmar la aceptación se limpiaron la invitación, su vínculo, envío, límites y las fixtures registradas: actor `fc61ea6c-8b16-44f4-ae15-33fa2e751b31`, sala `79162eb0-4a70-4f5c-b981-9c28aa3f0f10`, niño `27dd4184-1116-4eb4-bb56-b630bc547183`. Se conservó la cuenta parent activa del destinatario y su contraseña; no se eliminaron datos de otras cuentas.
- Estado final confirmado tras la prueba manual: cinco cuentas Auth (las cuatro previas más el familiar nuevo), una sala, cero niños, invitaciones, vínculos y envíos privados. La cuenta nueva ya no tiene el vínculo ficticio eliminado.

## Revisión final de los cuatro criterios pendientes — 2026-12-09

No se modificó código de producción ni se aplicaron migraciones. Se ampliaron las pruebas y se ejecutaron contra el proyecto ya comprobado y un build nuevo, reiniciando el servidor en puerto 3000.

### Persistencia y formulario

`spec-12-final-browser-check.js` pasó mediante Playwright MCP, con Auth/base reales y credenciales temporales únicamente en memoria:

- Aceptación de cuenta nueva y existente; dos vínculos y una invitación pendiente preparados sin enviar correo.
- Los dos familiares y la invitación pendiente siguen visibles tras recargar, cerrar sesión explícitamente y volver a iniciar sesión desde el formulario de login.
- Invitación a una cuenta staff temporal: rechazo real del servidor antes de enviar correo. Nombre, email y Tutor/a se conservan; el aviso recibe el foco.
- Cerrar el formulario descarta los valores; al reabrir, nombre/email vacíos y Mamá seleccionada.
- Completar otro borrador y cerrarlo no produce ningún POST. Consulta posterior: exactamente tres invitaciones (dos aceptadas y una pendiente), dos vínculos y cero invitaciones de los formularios rechazado/cancelado.
- Modal móvil sin overflow y acceso parent al portal de personal denegado.
- Cero correos reales enviados en esta revisión. No se usó ni modificó la cuenta permanente del destinatario.

La primera ejecución se detuvo por un selector de prueba que buscaba un botón «Cancelar» inexistente; se corrigió al botón real «Cerrar vinculación de padre». La ejecución completa posterior pasó. No fue un fallo de la aplicación.

### Límites comprobados

`supabase/tests/parent-invitations.test.sql` pasó ampliado, inicialmente con rollback:

- Creación: 60 comandos válidos (incluyendo reintentos idempotentes), comando 61 rechazado con `rate` y sin insertar la invitación solicitada.
- Aceptación: 60 repeticiones válidas, comando 61 rechazado con `rate`, sin duplicar vínculos.
- Renovación: comando 60 permitido y 61 rechazado aunque el cooldown ya esté vencido. La renovación bloqueada no cambia hash ni versión.
- Ventana horaria vencida: vuelve a permitir renovar. Cooldown de un minuto comprobado por el test previo del mismo archivo.
- Solo se adelantaron tiempos/contadores de fixtures de prueba. Los límites son por comando interno: 60/hora por actor para gestión y 60/hora por hash para inspección/preparación/aceptación, no 60 correos ni 60 formularios completos.

### Regresión final

Todos estos comandos terminaron con código 0:

```text
npm run build
npx next typegen
npx tsc --noEmit
npx eslint app utils/supabase proxy.ts .playwright-mcp/spec-12-*.cjs .playwright-mcp/spec-12-*.js .playwright-mcp/spec-12-resend/default.js .playwright-mcp/supabase-ssr-check.cjs
node .playwright-mcp/supabase-ssr-check.cjs
node .playwright-mcp/spec-12-email-check.cjs
node --env-file=.env --env-file=.env.local .playwright-mcp/spec-12-actions-check.cjs
node --env-file=.env --env-file=.env.local .playwright-mcp/spec-12-races.cjs prepare
node --env-file=.env --env-file=.env.local .playwright-mcp/spec-12-races.cjs run
node --env-file=.env --env-file=.env.local .playwright-mcp/spec-12-activation-failures.cjs
```

- SQL comprobó aislamiento, permisos, ciclo de vida y privacidad, además de los límites ampliados. No se afirma una auditoría nueva de rendimiento.
- Acciones: Auth/RLS/RPC reales con creación concurrente e idempotente, cancelación y conservación ante error de correo.
- Carreras: cuatro invitaciones, aceptación contra cancelación/renovación con clientes independientes; exactamente una operación gana.
- Fallos parciales: pérdida de respuesta tras crear cuenta Auth y tras aceptar; recuperación con la misma contraseña.
- Resend: simulación local Postman existente en puerto 4903, clave sintética. Se verificaron eventos HTTP POST `/emails`: éxito, 503 JSON, 500 HTML, 403, timeout y respuesta perdida; sin reintentos automáticos y recuperación manual idempotente. No equivale a reenviar un correo real; la recepción real previa sigue documentada arriba.
- El script SQL se ejecutó después con fixtures confirmadas exclusivamente para repetir carreras y fallos parciales; esas fixtures se eliminaron al terminar.
- Lint limitado a aplicación, helpers y pruebas afectadas; no se presenta como ejecución del lint global de referencias generadas.
- `git diff --check` pasó; solo avisos de conversión LF/CRLF.

### Limpieza final

Invitaciones, vínculos, envíos privados, límites, niños/salas y cuentas temporales de esta revisión eliminados. La cuenta parent permanente se conservó sin cambios.

Consulta final: cinco cuentas Auth, cinco perfiles, cinco guarderías, una sala, cero niños, invitaciones, vínculos y envíos. Mismo estado persistente que antes de revisar. Los servidores auxiliares de fixtures y simulación se detuvieron; la aplicación queda disponible en puerto 3000.

## Avisos fuera del cierre del checklist

- Build, tipos y lint afectado pasan; `git diff --check` correcto.
- Advisors detectó la FK de `requested_by` sin índice; corregida mediante la segunda migración.
- RLS sin políticas en tablas privadas es intencional: denegación por defecto, sin permisos directos. [Explicación del aviso](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy).
- Permanecen avisos previos de [función ejecutable por anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [función ejecutable por authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) y [protección de contraseñas filtradas](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- Envío real aceptado por Resend, recepción confirmada por el usuario y aceptación verificada en base de datos.
- Carreras y pérdidas de respuesta verificadas con los módulos/servicios reales como se detalla arriba; no se afirma que esas inyecciones fueran una prueba de navegador.
- Recepción y limpieza manual completadas. No se añaden webhooks ni seguimiento automático de entrega; quedan fuera del alcance.
