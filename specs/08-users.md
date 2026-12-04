# SPEC 08 — Usuarios y enumeraciones en Supabase

> **Estado:** Aprobado
> **Dependencias:** SPEC 07
> **Fecha:** 2026-12-03
> **Objetivo:** Crear perfiles de usuarios vinculados a una guardería y a Supabase Auth, con enumeraciones y creación automática segura.

## Alcance

**Incluye:**

- Crear `public.users`, `public.user_role` y `public.user_status`.
- Vincular cada usuario obligatoriamente a una guardería.
- Crear el perfil automáticamente al insertar una cuenta en Auth.
- Actualizar `updated_at` automáticamente.
- Activar RLS y bloquear el acceso directo de clientes.
- Guardar la migración y aplicarla por MCP al proyecto confirmado.

**Fuera de alcance:**

- Login, registro e integración con formularios.
- Invitaciones y otras tablas o enumeraciones.
- Usuarios de ejemplo y backfill de cuentas existentes.
- Edición de perfiles desde la aplicación.

## Modelo de datos

### Enumeraciones

| Tipo | Valores |
| --- | --- |
| `public.user_role` | `staff`, `parent`, `admin` |
| `public.user_status` | `pending`, `active` |

### `public.users`

| Campo | Tipo | Restricciones |
| --- | --- | --- |
| `id` | `uuid` | PK; FK a `auth.users(id)`, `ON DELETE CASCADE`; sin UUID independiente |
| `daycare_id` | `uuid` | Obligatorio; FK a `public.daycares(id)`, `ON DELETE RESTRICT` |
| `role` | `public.user_role` | Obligatorio, sin valor predeterminado |
| `status` | `public.user_status` | Obligatorio, default `active` |
| `full_name` | `text` | Obligatorio; rechazar vacío o solo espacios |
| `avatar_url` | `text` | Nullable |
| `notify_on_post` | `boolean` | Obligatorio, default `true` |
| `daily_summary_enabled` | `boolean` | Obligatorio, default `true` |
| `created_at` | `timestamptz` | Obligatorio, default `now()` |
| `updated_at` | `timestamptz` | Obligatorio, default `now()`; actualización automática |

Añadir un índice no único sobre `daycare_id`.
Una guardería puede tener muchos usuarios.
No duplicar email ni contraseña.

## Creación automática y seguridad

- El trigger `AFTER INSERT` de `auth.users` crea exactamente un perfil.
- El trigger es de restricción, `DEFERRABLE INITIALLY DEFERRED`: consulta la fila actual de Auth al finalizar la transacción, porque la API administrativa asigna `app_metadata` después del INSERT.
- Si la cuenta se elimina en esa misma transacción, no crea un perfil.
- Lee `role` y `daycare_id` exclusivamente de `raw_app_meta_data`.
- Lee `full_name` de `raw_user_meta_data` y recorta espacios exteriores.
- El perfil comienza con estado `active`, avatar nulo y preferencias predeterminadas.
- No acepta rol, guardería ni estado enviados mediante metadatos editables por el usuario.
- Datos obligatorios ausentes o inválidos abortan la creación de cuenta y perfil en la misma transacción.
- El aprovisionamiento requiere una vía administrativa confiable; implementarla queda fuera de alcance.
- Cambiar metadatos posteriormente no sincroniza el perfil.
- Las cuentas existentes permanecen intactas.
- Registrar cuántas cuentas existentes carecen de perfil, sin exponer datos personales.
- RLS queda activado sin políticas para clientes; revocar permisos de `anon` y `authenticated`.
- La función privilegiada del trigger queda en un esquema no expuesto, con referencias calificadas, `search_path` seguro y ejecución directa restringida.

## Organización de archivos

**Nuevos archivos:**

- `supabase/migrations/`: migración nueva con enums, tabla, restricciones, índice, funciones, triggers y permisos. Su nombre se generará durante la implementación.
- `supabase/tests/users.test.sql`: comprobaciones transaccionales con datos ficticios y limpieza mediante rollback.

**Archivos existentes:**

- `AGENTS.md`: documentar creación de perfiles, permisos y limitaciones.

No modificar componentes, formularios ni la migración existente de guarderías.

## Plan de implementación

1. Confirmar el proyecto conectado e inspeccionar tablas, enums, triggers, permisos e historial de migraciones.
2. Consultar documentación vigente y preparar las comprobaciones del esquema y seguridad.
3. Crear la migración completa con tabla, enumeraciones y ambos triggers.
4. Verificar localmente cuando el entorno esté disponible, incluyendo altas válidas e inválidas.
5. Aplicar por MCP la misma migración al proyecto confirmado y comprobar estructura, permisos y comportamiento mediante operaciones transaccionales.
6. Actualizar `AGENTS.md` con el contrato de aprovisionamiento y sus límites.

Cada paso mantiene la aplicación ejecutable.
Si no hay entorno local disponible, dejar constancia explícita.
No realizar commits automáticos.

## Criterios de aceptación

- [x] Ambos enums contienen exactamente los valores acordados.
- [x] `users` contiene los campos, tipos y defaults especificados.
- [x] Un usuario no puede existir sin cuenta de Auth ni guardería válida.
- [x] Varios usuarios pueden pertenecer a la misma guardería.
- [x] No puede borrarse una guardería con usuarios asociados.
- [x] Borrar una cuenta de Auth elimina su perfil.
- [x] Un alta válida crea exactamente un perfil con el mismo UUID.
- [x] La API administrativa real crea una cuenta y su perfil cuando asigna metadatos después del INSERT; un alta incompleta se rechaza al commit.
- [x] Datos obligatorios ausentes o inválidos rechazan íntegramente el alta.
- [x] Metadatos editables no permiten elegir rol, guardería ni estado.
- [x] `updated_at` cambia automáticamente al modificar el perfil.
- [x] `anon` y `authenticated` no pueden leer ni escribir perfiles directamente.
- [x] Las funciones internas no pueden invocarse directamente desde clientes.
- [x] Las cuentas existentes no se modifican y se registra cuántas carecen de perfil sin exponer datos personales.
- [x] No quedan usuarios ficticios tras las comprobaciones.
- [x] La migración remota coincide con el archivo versionado.
- [x] Se revisan los avisos de seguridad derivados del cambio.
- [x] La aplicación conserva su comportamiento y supera build, tipos y lint de `app`.

### Evidencia de implementación

- Comprobaciones y límites de verificación: `.playwright-mcp/spec-08-verification.md`.
- Pruebas SQL transaccionales: `supabase/tests/users.test.sql`, ejecutadas satisfactoriamente por MCP.
- Docker no disponible: sin verificación local de base de datos.
- Regresión de aplicación comprobada mediante build, tipos, lint y smoke HTTP de las cinco rutas principales; sin repetir pruebas interactivas exhaustivas.
- Estado `Aprobado` conservado para revisión humana; sin commits automáticos.
- Corrección autorizada el 2026-12-03: migración adicional `20261203210054_defer_user_profile_creation.sql`, conservando intacta la migración original y validando el flujo administrativo real.

## Decisiones

- **Sí:** una guardería obligatoria por usuario, sin tabla intermedia.
- **Sí:** `app_metadata` como fuente administrativa de rol y guardería.
- **No:** confiar en `user_metadata` para autorización, aunque la referencia lo sugiera.
- **Sí:** rechazar altas incompletas para evitar cuentas nuevas sin perfil.
- **Sí:** bloquear clientes hasta definir autenticación y permisos en otra spec.
- **No:** completar cuentas existentes ni crear datos iniciales.

## Riesgos

- Un fallo del trigger puede impedir altas de Auth; verificarlo antes del despliegue.
- El registro público sin metadatos administrativos será rechazado deliberadamente.
- La base remota puede diferir de la documentación; inspeccionarla antes de aplicar cambios.

## Qué no incluye esta especificación

- Autenticación en la interfaz y registro público funcional.
- Invitaciones y otras tablas o enumeraciones.
- Backfill de cuentas existentes y usuarios de ejemplo.
- Gestión de perfiles desde la aplicación.
