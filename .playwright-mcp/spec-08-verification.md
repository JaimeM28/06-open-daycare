# SPEC 08 — Evidencia de verificación

Fecha: 2026-12-03.

## Inspección y despliegue

- Proyecto MCP contrastado con `SUPABASE_URL` local, sin registrar credenciales.
- Estado inicial: cinco guarderías, cero cuentas de Auth, sin perfiles, enums ni triggers de alta existentes.
- Migración generada con Supabase CLI y aplicada por MCP como `20261203205057_create_users`.
- Archivo local renombrado a la versión realmente registrada por MCP para no duplicar la migración al desplegar.
- SQL local y SQL del historial remoto coinciden al normalizar espacios: MD5 `d68c5a0aab7220aa6c60a222ffb2866f`.
- Docker instalado pero daemon no disponible. No se inició un stack local ni se ejecutaron pruebas locales de base de datos.

## Pruebas de base de datos

Se ejecutó completo `supabase/tests/users.test.sql` mediante MCP en una única conexión, con `BEGIN` y `ROLLBACK`.

Resultado: `users schema, triggers, metadata validation, permissions and cleanup passed`.

Cobertura:

- Valores de enums, nombres de columnas, RLS sin políticas e índice no único de guardería.
- Ausencia de permisos de tabla, esquema privado y ejecución de funciones para `anon` y `authenticated`.
- Perfil automático con UUID de Auth y datos administrativos de `raw_app_meta_data`.
- Nombre recortado y defaults de estado, avatar, preferencias y timestamps.
- Metadatos editables con rol, guardería y estado falsificados no modifican la autorización.
- Dos perfiles en la misma guardería.
- Actualización automática de `updated_at`, incluso si se intenta asignar una fecha antigua, sin cambiar `created_at`.
- Cambios posteriores de metadatos de Auth no sincronizan perfiles.
- Once casos de alta inválida: metadatos administrativos ausentes, rol ausente, guardería ausente, nombre ausente, nulo, numérico, vacío o solo espacios, rol inválido, UUID inválido y guardería inexistente.
- Cada alta inválida deja inexistentes tanto la cuenta Auth como el perfil.
- Restricción de borrado de guardería, rechazo de perfil sin cuenta Auth, guardería obligatoria y nombre no vacío.
- Borrado de Auth elimina perfiles en cascada.
- Limpieza de registros ficticios y rollback final.

Inspección posterior de columnas confirmó tipos, nulabilidad y defaults de los diez campos acordados.
Estado final: cero cuentas Auth, cero perfiles, cero cuentas sin perfil y las cinco guarderías originales.

Las primeras ejecuciones detectaron errores en las aserciones del propio test (conteo de columnas y nombre ambiguo de variable), corregidos antes de ejecutar satisfactoriamente el archivo completo. No requirieron modificar la migración aplicada.

## Seguridad, rendimiento y salud

- Rendimiento y salud: sin avisos antes ni después del cambio.
- RLS sin políticas en `users`: aviso informativo esperado por el bloqueo de clientes acordado, igual que `daycares`.
- Se mantienen dos avisos previos de ejecución de `public.rls_auto_enable()` por `anon` y `authenticated`. No pertenecen a esta migración y no se modificaron.
- Referencias: [RLS sin políticas](https://supabase.com/docs/guides/database/database-linter?lint=0008_rls_enabled_no_policy), [ejecución anónima de SECURITY DEFINER](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [ejecución autenticada de SECURITY DEFINER](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable).

## Aplicación

- `npm run build`: correcto.
- `npx next typegen`: correcto.
- `npx tsc --noEmit`: correcto, después de generar tipos.
- `npx eslint app`: correcto.
- Smoke HTTP sobre el build de producción en puerto 3217: `/`, `/ninos`, `/nino/mateo-fernandez`, `/login` y `/activar-cuenta` responden 200 con HTML completo.
- Las tres rutas con navegación conservan «Guardería Soles». Login y activación no incluyen ese nombre.
- El puerto 3111 ya estaba ocupado; no se detuvo ese servidor y se utilizó otro puerto para la comprobación.
- No se modificaron componentes ni formularios. No se repitieron pruebas visuales ni interactivas exhaustivas.

## Revisión

Sin commits automáticos. Estado de la spec conservado como `Aprobado` para revisión humana.

## Corrección del flujo real de Auth

- Una posterior alta administrativa detectó un fallo no cubierto por las primeras pruebas: Auth inserta la cuenta y después actualiza `app_metadata` dentro de la misma transacción. El trigger inmediato rechazaba el INSERT prematuramente.
- Logs de Auth y Postgres confirmaron el rechazo por metadatos obligatorios ausentes. El código oficial de `adminUserCreate` confirmó el orden de operaciones.
- Corrección autorizada por el usuario: `20261203210054_defer_user_profile_creation.sql`, aplicada mediante MCP. La migración inicial no se reescribió.
- El constraint trigger ahora es `DEFERRABLE INITIALLY DEFERRED` y consulta la versión actual de la fila al commit. Conserva validación estricta, aislamiento de funciones y permisos existentes.
- Pruebas SQL ampliadas y ejecutadas satisfactoriamente: INSERT sin metadatos administrativos seguido de UPDATE y validación explícita; once altas inválidas al forzar los eventos diferidos; eliminación de la cuenta antes de ejecutar el trigger.
- API administrativa real: alta temporal válida con metadatos administrativos aceptada; alta temporal con autorización solo en metadatos editables rechazada con HTTP 500 al commit. La API administrativa devuelve un error genérico para excepciones del trigger.
- Las cuentas temporales se eliminaron por la API. Antes del alta solicitada, la consulta final confirmó cero cuentas temporales y cero perfiles.
- Después se creó por la API la cuenta staff solicitada por el usuario, con email confirmado y perfil activo en Guardería Soles. Se verificó mediante join de Auth, perfil y guardería. Sus credenciales no se guardaron en archivos del repositorio.
- Avisos posteriores: se mantienen los avisos documentados y aparece `auth_leaked_password_protection` (protección de contraseñas filtradas deshabilitada). No se modificó la configuración de Auth: [recomendación de seguridad](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- Esta cuenta de prueba fue solicitada explícitamente tras la implementación; no forma parte del seed ni de las migraciones.
