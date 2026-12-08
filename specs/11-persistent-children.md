# SPEC 11 — Alta y consulta persistente de niños

> **Estado:** Aprobado
> **Dependencias:** SPEC 02, SPEC 04, SPEC 09, SPEC 10
> **Fecha:** 2026-12-08
> **Objetivo:** Permitir que staff y admin registren y consulten niños persistentes de su guardería, asignados obligatoriamente a una sala.

## Alcance

**Incluye:**

- Guardado real desde «Agregar niño».
- Listado persistente agrupado por sala y búsqueda por nombre.
- Perfiles persistentes por UUID.
- Sustituir las fixtures en listado y perfiles, sin importarlas.
- Selector de salas, alergias, fecha de ingreso y consentimiento de fotos.
- Autorización por guardería, validación y estados de error.
- Separar los enlaces demostrativos de los perfiles reales.

**Fuera de alcance:**

- Edición, archivo y eliminación de niños.
- Familiares e invitaciones persistentes.
- Carga de fotos y publicaciones reales.
- Importación de niños ficticios.

## Modelo de datos

### Enumeración

`public.child_status`: `active`, `archived`.

### `public.children`

| Campo | Definición |
| --- | --- |
| `id` | UUID, clave primaria, generado automáticamente |
| `room_id` | Obligatorio; referencia a `public.rooms`, con eliminación restringida |
| `full_name` | Obligatorio, no vacío tras recortar espacios exteriores |
| `birth_date` | Fecha válida, no futura |
| `enrolled_at` | Fecha válida, no futura ni anterior al nacimiento |
| `medical_notes` | Texto opcional |
| `allergy_tags` | Array de códigos del catálogo; vacío si no hay selecciones |
| `photo_consent` | Booleano obligatorio, default `false` |
| `status` | Obligatorio, default `active` |
| `created_at` / `updated_at` | Automáticos; actualización de `updated_at` al modificar |

- Indexar `room_id`.
- La guardería se determina exclusivamente mediante la sala.
- Permitir homónimos, incluso con igual fecha de nacimiento.
- Calcular edad al consultar; no almacenarla.
- Usar `America/Argentina/Buenos_Aires` para determinar «hoy».
- Guardar fechas de calendario sin desplazamientos horarios.
- La restricción de eliminación de salas incluye niños activos y archivados.

### Catálogo de alergias

| Código almacenado | Etiqueta visible |
| --- | --- |
| `peanut` | Maní |
| `tree_nuts` | Frutos secos |
| `milk` | Leche |
| `lactose` | Lactosa |
| `egg` | Huevo |
| `gluten` | Gluten |
| `soy` | Soja |
| `fish` | Pescado |
| `shellfish` | Mariscos |

Permitir varias selecciones o ninguna.
Otras alergias se describen en notas médicas.
No crear tablas adicionales de alergias.

## Seguridad y comportamiento

### Autorización

- Staff/admin activos crean y consultan únicamente niños de salas propias.
- Validar también las escrituras directas a la base de datos mediante restricciones y RLS.
- No conceder actualización ni eliminación a clientes.
- Visitantes, parent y perfiles pendientes no acceden.
- Obtener identidad, rol, estado y guardería del perfil verificado.
- Rechazar salas ajenas, inexistentes o eliminadas durante el formulario.
- Revalidar permisos en cada operación.

### Formulario y guardado

- Sin salas, bloquear el alta y explicar que admin debe crear una.
- Mostrar nombres de salas repetidos con el diferenciador acordado en SPEC 10.
- Consentimiento de fotos inicialmente desmarcado.
- Fecha de ingreso inicialmente «hoy», editable.
- Conservar el formato visible `dd/mm/aaaa` para introducir fechas.
- Al guardar correctamente, cerrar modal, confirmar y actualizar `/ninos`.
- Ante errores, conservar valores y permitir reintentar.
- No reintentar automáticamente una escritura de resultado incierto; indicar que se revise el listado antes de repetir.
- Cancelar descarta sin confirmación ni borrador.
- Bloquear dobles envíos mientras se guarda.

### Listado, perfiles y demostraciones

- Listar los niños persistidos de la guardería, agrupados por sala.
- Mostrar una sección por cada sala que tenga niños y conservar la búsqueda por nombre.
- Sustituir el encabezado fijo «SALA SOLES» por las salas reales.
- No importar los ocho niños ficticios; el listado comienza vacío.
- Consultar perfiles mediante UUID, sin resolver fixtures ni IDs temporales como niños reales.
- IDs inválidos, antiguos o ajenos muestran no encontrado después de comprobar acceso.
- Los perfiles reales empiezan sin familiares y con vinculación deshabilitada.
- No mostrar publicaciones ficticias en perfiles reales.
- Mantener el feed demostrativo separado, sin enlaces que presenten sus fixtures como niños persistidos.
- No sustituir el catálogo demostrativo del formulario de publicaciones por datos reales en esta spec.

## Organización de archivos

**Nuevos archivos:**

- `supabase/migrations/`: enum, tabla, restricciones, índices, permisos y actualización automática; el nombre se generará durante la implementación.
- `supabase/tests/children.test.sql`.
- `app/lib/children/`: modelo, catálogo, consultas y acciones.

**Archivos existentes:**

- `app/lib/child-form.ts`: validación y sustitución de la creación temporal.
- `app/components/children/child-form.tsx` y `add-child-modal.tsx`: alta persistente y estados.
- `app/components/children/children-directory.tsx` y `child-card.tsx`: listado y agrupación.
- `app/components/children/child-profile.tsx` y `linked-parents.tsx`: perfil real y vinculación deshabilitada.
- `app/(protected)/ninos/page.tsx`: lectura autenticada del listado.
- `app/(protected)/nino/[id]/page.tsx`: consulta autenticada por UUID y retirada de perfiles estáticos ficticios.
- `app/(protected)/layout.tsx`: retirar el estado temporal de niños.
- `app/components/children/children-provider.tsx` y `temporary-child-profile.tsx`: retirar del flujo persistente; eliminar únicamente si no quedan consumidores.
- Componentes del feed que enlacen a perfiles ficticios: separar esos enlaces de los perfiles reales.
- `app/data/children.ts`: conservar solo los usos demostrativos necesarios, sin utilizar fixtures para el listado real.
- `AGENTS.md`: documentar contrato y límites.

## Plan de implementación

1. Inspeccionar el estado resultante de SPEC 10.
2. Crear y verificar el esquema y aislamiento de niños.
3. Incorporar validación compartida, catálogo y tratamiento de fechas.
4. Añadir consultas y alta autenticadas.
5. Sustituir el listado temporal por datos persistidos agrupados por sala.
6. Conectar el formulario y sus estados de guardado.
7. Sustituir perfiles ficticios por consultas mediante UUID.
8. Retirar la integración temporal de niños y separar los enlaces demostrativos.
9. Documentar comportamiento y evidencias.

Cada paso mantiene la aplicación ejecutable.
Preferir verificación local antes de aplicar cambios remotos y documentar si no está disponible.
No realizar commits automáticos.

## Criterios de aceptación

- [x] Un niño guardado permanece tras recargar y volver a iniciar sesión.
- [x] Staff/admin solo pueden crear y leer niños de su guardería.
- [x] Visitantes, parent y perfiles pendientes no acceden.
- [x] Cambiar rol o estado invalida permisos en la siguiente operación.
- [x] No se puede asignar una sala ajena ni crear un niño sin sala.
- [x] No se puede eliminar una sala con niños activos o archivados.
- [x] Los clientes no pueden actualizar ni eliminar niños directamente.
- [x] Fechas inválidas, futuras o ingreso anterior al nacimiento se rechazan.
- [x] La validación de «hoy» utiliza la zona horaria acordada.
- [x] Alergias se almacenan en inglés y se muestran en español.
- [x] Los códigos de alergias ajenos al catálogo se rechazan.
- [x] Consentimiento desmarcado guarda `false`; marcado guarda `true`.
- [x] Se permiten homónimos sin fusionar registros.
- [x] Listado y perfiles no incorporan niños ficticios.
- [x] Búsqueda y agrupación utilizan los registros persistidos.
- [x] Sin salas, el alta permanece bloqueada con explicación.
- [x] Guardar correctamente cierra el modal, confirma y actualiza el listado.
- [x] Errores conservan valores; cancelar no escribe.
- [x] Se bloquean envíos repetidos mientras la petición está en curso.
- [x] Una escritura de resultado incierto no se reintenta automáticamente.
- [x] IDs inválidos, antiguos o ajenos muestran no encontrado después de verificar acceso.
- [x] No aparecen familiares ni publicaciones ficticias en perfiles reales.
- [x] La vinculación de familiares permanece deshabilitada para niños reales.
- [x] Cambio de cuenta no conserva información de otra guardería.
- [x] El feed demostrativo no enlaza sus fixtures como perfiles persistidos.
- [x] Interfaz utilizable a 1440 × 900 y 375 × 812.
- [x] Pruebas de permisos, build, tipos y lint afectado pasan.

Evidencia: [verificación de SPEC 11](../.playwright-mcp/spec-11-verification.md).

## Decisiones

- **Sí:** sala obligatoria; se descarta añadir `daycare_id` al niño.
- **Sí:** consentimiento explícito; cambia el default `true` de la referencia a `false`.
- **Sí:** catálogo traducido, sin tablas adicionales de alergias.
- **Sí:** fecha de ingreso editable con valor inicial de hoy.
- **Sí:** nombres y fechas coincidentes no identifican una persona de forma única.
- **Sí:** cerrar y actualizar el listado después de guardar, sin navegar automáticamente al perfil.
- **Sí:** agrupar por sala y conservar búsqueda por nombre.
- **No:** importar fixtures ni persistir familias o publicaciones.
- **No:** reintentos automáticos de escrituras inciertas ni fusión automática de personas.

## Riesgos

- Altas concurrentes con eliminación de sala: proteger mediante integridad referencial y mostrar un error recuperable.
- Una respuesta perdida puede ocultar un alta ya confirmada: indicar que se revise el listado antes de repetir.
- Las fechas pueden desplazarse si se convierten indebidamente a timestamps: conservar fechas de calendario y la zona de negocio acordada.
- Los enlaces demostrativos antiguos pueden confundirse con perfiles reales: separar fixtures y consultas persistentes.
- Notas médicas y alergias son datos sensibles: comprobar aislamiento en servidor y base de datos, sin incluirlos en logs ni evidencias públicas.

## Qué no incluye esta especificación

- Edición, archivo ni eliminación de niños.
- Vinculación de familiares e invitaciones persistentes.
- Fotos ni publicaciones persistentes.
- Importación de datos demostrativos.
