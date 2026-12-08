# SPEC 10 — Gestión de salas

> **Estado:** Aprobado
> **Dependencias:** SPEC 07, SPEC 08, SPEC 09
> **Fecha:** 2026-12-08
> **Objetivo:** Permitir que admin gestione las salas de su guardería y que staff las consulte para asignar niños.

## Alcance

**Incluye:**

- Página `/salas` y enlace exclusivo para admin en escritorio y móvil.
- Crear, renombrar y eliminar salas vacías, con confirmación de eliminación.
- Sala inicial «Soles» únicamente en Guardería Soles.
- Lectura de salas propias para staff/admin activos.
- Validación, permisos en servidor y RLS por guardería.

**Fuera de alcance:**

- Archivo de salas.
- Traslado de niños.
- Gestión de otras guarderías.
- Alta y consulta de niños, definidas en SPEC 11.

## Modelo de datos

### `public.rooms`

| Campo | Definición |
| --- | --- |
| `id` | UUID, clave primaria, generado automáticamente |
| `daycare_id` | Obligatorio, referencia a `public.daycares`; impedir borrar una guardería con salas |
| `name` | Obligatorio, entre 1 y 80 caracteres después de recortar espacios exteriores |
| `created_at` | Fecha y hora automáticas |

- Permitir nombres repetidos.
- Indexar `daycare_id`.
- Cuando coincidan nombres, mostrar un sufijo del UUID suficientemente largo para distinguirlos.
- No permitir cambiar `daycare_id` mediante la gestión.
- La SPEC 11 añadirá la restricción que impide eliminar salas con niños, incluidos archivados.

## Seguridad y comportamiento

- Admin activo crea, renombra y elimina únicamente salas propias.
- Staff activo solo consulta salas propias; no accede a la página de gestión.
- Visitantes, parent y perfiles pendientes no acceden.
- Obtener guardería y permisos del perfil verificado, nunca del formulario.
- Revalidar permisos en cada operación.
- Los errores conservan el formulario.
- Cancelar descarta sin confirmación ni borrador.
- Bloquear envíos repetidos durante las peticiones.
- Mostrar carga, listado vacío y errores con opción de reintentar.

## Organización de archivos

**Nuevos archivos:**

- `supabase/migrations/`: esquema, permisos y sala inicial; el nombre se generará durante la implementación.
- `supabase/tests/rooms.test.sql`.
- `app/(protected)/salas/page.tsx`.
- `app/components/rooms/`: listado y modales.
- `app/lib/rooms/`: validación, consultas y acciones.

**Archivos existentes:**

- `app/components/feed/sidebar-client.tsx`: navegación exclusiva de admin y sección activa.
- `app/lib/auth/redirects.ts`: incorporar `/salas` como destino interno válido.
- `AGENTS.md`: documentar contrato y límites.

## Plan de implementación

1. Confirmar proyecto conectado e inspeccionar estructura, permisos y migraciones existentes.
2. Crear y verificar la migración de salas y permisos.
3. Aprovisionar «Soles» identificando inequívocamente Guardería Soles, sin duplicar el seed.
4. Añadir consultas y operaciones autenticadas.
5. Incorporar `/salas`, sus modales y estados.
6. Integrar navegación exclusiva de admin y retorno seguro tras login.
7. Documentar contrato, permisos y evidencias.

Cada paso mantiene la aplicación ejecutable.
Preferir verificación local antes de aplicar cambios remotos y documentar si no está disponible.
No realizar commits automáticos.

## Criterios de aceptación

- [x] Admin puede crear, renombrar y eliminar salas vacías propias.
- [x] Staff puede consultar salas propias, pero no modificarlas ni acceder a la gestión.
- [x] No existe acceso entre guarderías ni acceso anónimo.
- [x] Parent y perfiles pendientes no pueden consultar ni gestionar salas.
- [x] Cambiar rol o estado invalida permisos en la siguiente operación.
- [x] No se puede cambiar la guardería de una sala mediante las operaciones de gestión.
- [x] Se admiten nombres repetidos y se distinguen visualmente.
- [x] Se rechazan nombres vacíos o de más de 80 caracteres.
- [x] Existe una sala inicial «Soles» en Guardería Soles.
- [x] El aprovisionamiento no modifica otras guarderías ni duplica el seed.
- [x] Eliminar exige confirmación; cancelar no elimina.
- [x] Cancelar un formulario no guarda y los errores conservan los valores.
- [x] Las peticiones en curso bloquean acciones repetidas.
- [x] `/salas` funciona como destino interno tras login sin permitir redirecciones externas.
- [x] Interfaz utilizable a 1440 × 900 y 375 × 812.
- [x] Pruebas de permisos, build, tipos y lint afectado pasan.

### Evidencia de implementación

- `.playwright-mcp/spec-10-verification.md`: resultados, comandos, capturas y límites.
- Migraciones aplicadas y contrastadas con el historial remoto; pruebas SQL con rollback.
- Navegador contra servicios reales: CRUD, roles, aislamiento, validación, cancelación y carga.
- Data API real y simulación HTTP de errores, timeout y cambios de permisos.
- Estado `Aprobado` conservado para revisión humana; sin commits automáticos.

## Decisiones

- **Sí:** gestión visual por admin y lectura por staff.
- **Sí:** eliminación confirmada; sin borrado en cascada de niños.
- **Sí:** crear «Soles» únicamente en Guardería Soles.
- **No:** unicidad del nombre, por decisión del usuario.
- **Sí:** distinguir nombres repetidos mediante un sufijo del UUID.
- **No:** archivo de salas ni traslado de niños en esta etapa.

## Riesgos

- La base remota puede diferir del esquema de referencia; inspeccionarla antes de modificarla.
- Eliminar una sala mientras se incorpora un niño requiere integridad referencial; la SPEC 11 añadirá la restricción correspondiente.
- Los nombres repetidos pueden provocar asignaciones incorrectas; mostrar identificadores diferenciadores.

## Qué no incluye esta especificación

- Gestión de niños, familias ni publicaciones.
- Archivo de salas, traslado de niños ni gestión de otras guarderías.
