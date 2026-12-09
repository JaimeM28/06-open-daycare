# SPEC 12 — Vinculación de familiares por invitación

> **Estado:** Aprobado
> **Dependencias:** SPEC 05, SPEC 08, SPEC 09, SPEC 11
> **Fecha:** 2026-12-08
> **Objetivo:** Permitir que staff y admin inviten familiares por correo mediante Resend y que estos acepten para quedar vinculados a un niño de su guardería.

## Alcance

**Incluye:**

- Activar «Vincular padre» y «Vincular otro padre» en perfiles persistentes.
- Introducir nombre, email y parentesco: Mamá, Papá o Tutor/a.
- Guardar invitaciones y enviar correos mediante Resend.
- Aceptar mediante un enlace seguro válido durante siete días.
- Crear contraseña para cuentas nuevas.
- Autenticar cuentas existentes sin cambiar su contraseña.
- Mostrar familiares vinculados e invitaciones pendientes.
- Reenviar, renovar invitaciones vencidas y cancelar las no aceptadas.
- Confirmar la vinculación al familiar sin habilitar todavía un portal de padres.

**Fuera de alcance:**

- Portal y feed de padres.
- Desvincular familiares ya aceptados o editar su parentesco.
- Pertenencia de un familiar a varias guarderías.
- Recuperación de contraseña.
- Notificaciones de publicaciones.
- Seguimiento de entrega, apertura o rebotes mediante webhooks.
- Importación de familiares o invitaciones ficticias.

## Modelo de datos

### Enumeraciones

- `public.relationship_type`: `mother`, `father`, `guardian`.
- `public.invitation_status`: `pending`, `accepted`, `expired`, `cancelled`.
- Etiquetas visibles en español; valores persistidos en inglés.

### `public.parent_children`

| Campo | Definición |
| --- | --- |
| `id` | UUID, clave primaria, generado automáticamente |
| `parent_id` | Obligatorio; referencia a `public.users` |
| `child_id` | Obligatorio; referencia a `public.children` |
| `relationship` | Obligatorio; valor de `public.relationship_type` |
| `created_at` | Fecha y hora automáticas |

- Unicidad del par `parent_id`, `child_id`.
- Indexar las claves de acceso por familiar y niño.
- Admitir varios familiares por niño.
- Admitir varios niños por familiar dentro de la misma guardería.
- La guardería del niño se determina mediante su sala.
- Comprobar que el familiar tiene rol `parent` y pertenece a esa guardería.
- Los clientes no pueden insertar vínculos arbitrarios, reasignarlos ni eliminarlos directamente.

### `public.invitations`

| Campo | Definición |
| --- | --- |
| `id` | UUID, clave primaria, generado automáticamente |
| `child_id` | Obligatorio; referencia al niño persistente |
| `invited_by` | Obligatorio; usuario verificado que creó la invitación |
| `full_name` | Nombre del familiar; obligatorio y no vacío tras recortar espacios exteriores |
| `email` | Email obligatorio, validado y normalizado |
| `relationship` | Obligatorio; valor de `public.relationship_type` |
| `status` | Obligatorio; inicialmente `pending` |
| `token_hash` | Hash del token vigente; no exponer mediante lecturas de cliente |
| `token_version` | Versión del enlace, incrementada al renovarlo |
| `expires_at` | Vencimiento real, siete días después de emitir o renovar el enlace |
| `accepted_at` | Fecha de aceptación; nula antes de aceptar |
| `accepted_by` | Usuario que aceptó; nulo antes de aceptar |
| `created_at` / `updated_at` | Automáticos |

- Normalizar emails recortando espacios exteriores y sin distinguir mayúsculas.
- Impedir invitaciones pendientes duplicadas para el mismo email y niño.
- Permitir invitar al mismo email para distintos niños de la misma guardería.
- No crear otra vinculación cuando el familiar ya está vinculado al niño.
- El vencimiento se comprueba en cada operación; no depender de que se ejecute una tarea programada.
- Conservar el historial de invitaciones aceptadas, vencidas y canceladas.

### Registro privado de envíos

Mantener un registro interno de los intentos de envío con:

- Identificador del intento e invitación asociada.
- Versión del enlace.
- Clave de idempotencia.
- Estado del envío e identificador devuelto por Resend.
- Fechas del intento y código de error seguro cuando corresponda.

El estado de la invitación y el del envío son independientes.
Si es necesario conservar contenido para recuperar un envío incierto, almacenarlo cifrado.
No guardar tokens en texto plano ni permitir que clientes lean el contenido de envío, hashes o claves de idempotencia.

## Seguridad y comportamiento

### Autorización

- Staff/admin activos crean, consultan, reenvían y cancelan únicamente invitaciones de niños de su guardería.
- Obtener identidad, rol, estado y guardería del perfil verificado, nunca del formulario.
- Revalidar permisos en cada operación.
- Aplicar restricciones y RLS a invitaciones y vínculos.
- No permitir lecturas anónimas de invitaciones, familiares ni niños.
- Cualquier operación pública de aceptación debe limitarse a la invitación presentada y validar su token.
- No usar `user_metadata` como fuente de autorización.
- Limitar la frecuencia de creación, reenvío e intentos de aceptación para prevenir abuso.
- Las claves privilegiadas quedan exclusivamente en servidor y limitadas a las operaciones internas necesarias.
- No utilizarlas para sustituir la autorización normal de listados y perfiles.
- No registrar contraseñas, tokens, cuerpos de correo ni datos médicos en logs o evidencias.

### Enlaces y aceptación

- Usar tokens aleatorios, de un solo uso; no reutilizar el código demostrativo `7K4P9`.
- Vincular cada token a una invitación y su versión vigente.
- Abrir el enlace no acepta ni consume la invitación.
- Exigir una confirmación explícita para evitar que los escáneres de correo consuman el enlace.
- Revalidar token, versión, vencimiento, cancelación, identidad y guardería antes de vincular.
- No mostrar información del niño antes de validar el acceso al flujo de aceptación.
- Evitar que tokens terminen en logs de acceso, referencias de navegación o recursos de terceros.
- No aceptar redirecciones externas suministradas por el enlace o formulario.
- Enlaces vencidos, cancelados o sustituidos muestran un estado seguro y no crean vínculos.
- Repetir una aceptación confirmada no crea otro vínculo.
- Aceptar, cancelar y renovar concurrentemente no puede permitir el uso de un enlace invalidado.

### Cuentas nuevas y existentes

- Una cuenta nueva establece su contraseña durante la aceptación.
- Crear la cuenta únicamente después de validar la invitación y la prueba de acceso a su email.
- Asignar rol `parent` y guardería desde la invitación verificada mediante un proceso confiable de servidor.
- Para una cuenta existente, exigir autenticación con el email invitado.
- La cuenta existente debe tener rol `parent`, estado `active` y pertenecer a la misma guardería.
- No cambiar su contraseña, nombre, rol ni guardería al aceptar otra invitación.
- No activar automáticamente cuentas pendientes: requieren revisión administrativa fuera de este flujo.
- Rechazar cuentas staff/admin y cuentas de otra guardería sin modificarlas ni exponer detalles innecesarios.
- Confirmar aceptación y creación del vínculo en una misma operación transaccional de base de datos.
- No tratar Auth y base de datos como una única transacción distribuida.
- Si se crea la cuenta pero falla el vínculo, permitir recuperación sin duplicar cuentas, sobrescribir contraseñas ni conceder acceso al niño.
- No eliminar automáticamente una cuenta existente para compensar un fallo.
- Tras aceptar, mostrar confirmación de la vinculación.
- No conceder al familiar acceso a `/`, `/ninos`, `/nino/[id]` ni `/salas`: siguen reservadas al personal autorizado.
- Adaptar `/activar-cuenta` y el proxy sin ampliar las guardas actuales de staff/admin.

## Correo y reenvío

### Configuración acordada

- Proveedor: Resend.
- Dominio: `mail.tu-oficio.jaime-miranda.com`.
- Remitente: `OpenDayCare <invitaciones@mail.tu-oficio.jaime-miranda.com>`.
- El usuario confirmó que el dominio está verificado en Resend y que añadió la API key.
- Comprobar la configuración durante la implementación sin mostrar valores secretos.
- Mantener la API key y cualquier clave de cifrado exclusivamente en servidor.
- Configurar un origen público confiable para los enlaces; no derivarlo de cabeceras de origen no verificadas.

### Contenido y resultados

- Incluir nombre del familiar, guardería, vencimiento y botón de aceptación.
- No incluir nombre del niño, notas médicas ni alergias.
- Preparar contenido HTML y alternativa de texto.
- Distinguir aceptación del envío por Resend de entrega efectiva al destinatario.
- Ante fallo o respuesta incierta, conservar la invitación pendiente y mostrar que el envío no se confirmó.
- Permitir un reintento manual seguro, conservando valores y sin afirmar que el correo llegó.
- Recuperar un intento incierto mediante idempotencia y el mismo contenido cuando corresponda.
- Respetar la ventana de idempotencia del proveedor; no asumir deduplicación indefinida.
- No reenviar automáticamente una escritura o un correo cuyo resultado sea incierto.

### Renovación y cancelación

- Un reenvío deliberado genera otro enlace e invalida el anterior.
- Renovar el vencimiento a siete días desde la nueva emisión.
- Permitir renovar invitaciones vencidas desde Reenviar, manteniendo su historial.
- Diferenciar recuperar un intento incierto de solicitar deliberadamente una nueva emisión.
- Cancelar invalida el enlace vigente.
- No reenviar invitaciones aceptadas ni reactivar las canceladas; una nueva invitación exige una operación explícita de creación.
- Cancelar una invitación no elimina cuentas ni vínculos aceptados.

## Interfaz y estados

- Reutilizar el modal de vinculación y la referencia `references/pantallas/vincular-padre.dc.html`.
- Nombre y email inicialmente vacíos; Mamá inicialmente seleccionada.
- Sustituir el código fijo y el vencimiento ilustrativo por información real del flujo.
- Retirar las advertencias de demostración del flujo persistente.
- Mostrar por separado familiares aceptados e invitaciones no aceptadas con su estado real.
- Ofrecer Reenviar o Cancelar únicamente cuando corresponda al estado.
- Los errores conservan los valores y enfocan un aviso accesible.
- Cancelar el formulario descarta sin escribir ni conservar borrador.
- Bloquear dobles envíos y cierre del modal durante una operación en curso.
- Actualizar el perfil tras resultados confirmados y conservar una recuperación explícita ante resultados inciertos.
- Mantener tema, fuentes, foco, desplazamiento modal y adaptación móvil existentes.

## Organización de archivos

**Nuevos archivos:**

- `supabase/migrations/`: enumeraciones, invitaciones, vínculos, registro privado, operaciones, permisos e índices; generar el nombre durante la implementación.
- `supabase/tests/parent-invitations.test.sql`.
- `app/lib/invitations/`: modelo, validación, consultas, gestión y aceptación.
- `app/lib/email/`: integración de servidor con Resend.
- `utils/supabase/admin.ts`: cliente exclusivamente de servidor para las operaciones privilegiadas necesarias.
- `app/components/auth/parent-activation-form.tsx`.
- `.playwright-mcp/`: comprobaciones, simulaciones, capturas y evidencias de SPEC 12.

**Archivos existentes:**

- `app/components/children/link-parent-modal.tsx` y `parent-invitation-form.tsx`: flujo persistente y estados de envío.
- `app/components/children/linked-parents.tsx`: familiares, invitaciones y acciones.
- `app/components/children/child-profile.tsx` y `app/lib/children/data.ts`: datos autorizados del perfil.
- `app/lib/parent-invitations.ts` y `parent-invitations-provider.tsx`: sustituir la integración demostrativa; eliminar únicamente si no quedan consumidores.
- `app/(protected)/layout.tsx`: retirar el proveedor demostrativo cuando deje de utilizarse.
- `app/activar-cuenta/page.tsx`: aceptación pública controlada.
- `utils/supabase/proxy.ts` y helpers de autenticación afectados: permitir aceptación sin abrir las rutas privadas ni cambiar contraseñas de cuentas existentes.
- `.env.template`: documentar configuración sin valores secretos.
- `AGENTS.md`: actualizar contrato y límites.

## Plan de implementación

1. Inspeccionar esquema, permisos y aprovisionamiento Auth existentes; comprobar configuración del remitente sin exponer secretos.
2. Crear y verificar el modelo persistente, restricciones, RLS y operaciones transaccionales de invitación y vínculo.
3. Añadir consultas y gestión autenticadas para staff/admin.
4. Integrar Resend, registro de intentos y recuperación segura de envíos inciertos.
5. Conectar modal, familiares, estados, reenvío y cancelación en los perfiles.
6. Implementar activación y aceptación para cuentas nuevas y existentes, preservando las guardas del personal.
7. Verificar concurrencia, aislamiento, fallos parciales y experiencia móvil/escritorio.
8. Documentar configuración, contrato, limpieza y evidencias.

Cada paso mantiene la aplicación ejecutable.
Preferir desarrollo y verificación locales antes de aplicar cambios remotos.
No realizar commits automáticos.
No enviar correos de prueba a familias reales; utilizar simulaciones y destinatarios de prueba expresamente autorizados.

## Criterios de aceptación

- [x] Invitaciones y vínculos persisten después de recargar y volver a iniciar sesión.
- [x] Staff/admin activos solo gestionan invitaciones y familiares de niños de su guardería.
- [x] Visitantes, parent y perfiles pendientes no pueden utilizar las operaciones de gestión del personal.
- [x] Cambiar rol o estado invalida permisos en la siguiente operación.
- [x] No se duplican invitaciones pendientes ni vínculos ante doble envío o concurrencia.
- [x] Un mismo familiar puede vincularse a varios niños de su guardería sin duplicar su cuenta.
- [x] Una cuenta nueva puede establecer contraseña y aceptar una invitación válida.
- [x] Una cuenta existente válida acepta sin cambiar su contraseña ni sus datos de perfil.
- [x] Cuentas pendientes, de otro rol o guardería no se activan, modifican ni vinculan.
- [x] El email de la cuenta que acepta corresponde al email invitado.
- [x] La aceptación y el vínculo se confirman juntos en la base de datos.
- [x] Fallos entre Auth y base de datos permiten recuperación sin duplicar cuentas ni conceder acceso indebido.
- [x] Enlaces vencidos, cancelados, sustituidos o consumidos no crean vínculos nuevos.
- [x] La apertura automática del enlace no consume la invitación.
- [x] Reenviar genera otro enlace, invalida el anterior y renueva el plazo de siete días.
- [x] Una invitación vencida puede renovarse desde Reenviar conservando el historial.
- [x] Cancelar invalida el enlace sin afectar cuentas ni vínculos aceptados.
- [x] Carreras entre aceptación, renovación y cancelación no permiten aceptar un enlace invalidado.
- [x] El correo utiliza el remitente acordado y excluye nombre del niño, datos médicos y secretos.
- [x] Se distingue envío aceptado por Resend de entrega efectiva al destinatario.
- [x] Fallos de correo conservan la invitación y no anuncian resultados no confirmados.
- [x] Recuperar un envío incierto respeta la idempotencia del proveedor y no duplica automáticamente el correo.
- [x] Creación, reenvío y aceptación tienen límites de frecuencia comprobables.
- [x] Errores conservan valores; cancelar el formulario no escribe.
- [x] No se muestran familiares ni invitaciones ficticias en perfiles reales.
- [x] Los familiares no acceden a las rutas actuales de personal.
- [x] No se exponen tokens, hashes, claves ni contenido privado de envío mediante consultas de cliente o logs.
- [x] Interfaz utilizable a 1440 × 900 y 375 × 812.
- [x] Pruebas de permisos, concurrencia, fallos HTTP, build, tipos y lint afectado pasan.
- [x] Cuentas, invitaciones, vínculos y correos de prueba quedan identificados y sus datos temporales se limpian al terminar.

Todos los criterios verificados el 2026-12-09. Evidencia: [verificación de SPEC 12](../.playwright-mcp/spec-12-verification.md). Estado conservado para cierre humano; sin commits automáticos.

## Decisiones

- **Sí:** flujo completo de invitación y aceptación; un correo sin aceptación no completa la vinculación.
- **Sí:** staff y admin activos pueden invitar dentro de su guardería.
- **Sí:** una guardería por familiar, coherente con el perfil actual.
- **Sí:** contraseña para cuentas nuevas y autenticación para cuentas existentes, sin sobrescribir contraseñas.
- **Sí:** siete días de validez, manteniendo el plazo de la referencia anterior.
- **Sí:** reenvío, renovación de vencidas y cancelación de invitaciones no aceptadas.
- **Sí:** una nueva emisión invalida enlaces anteriores.
- **Sí:** conservar invitaciones ante fallos de correo y permitir recuperación manual.
- **Sí:** correo sin nombre del niño para minimizar exposición de datos.
- **Sí:** remitente `OpenDayCare <invitaciones@mail.tu-oficio.jaime-miranda.com>`, con dominio confirmado como verificado por el usuario.
- **No:** activar automáticamente cuentas pendientes; requieren revisión administrativa.
- **No:** confiar en códigos cortos ilustrativos ni en metadatos editables para autorizar.
- **No:** portal de padres, desvinculación ni entrega confirmada mediante webhooks en esta etapa.

## Riesgos

- **Resultados parciales entre Auth, base de datos y Resend:** registrar estados independientes y permitir recuperación sin anunciar éxito antes de confirmar el vínculo.
- **Envío aceptado con respuesta perdida:** diferenciar recuperación idempotente de reenvío deliberado y respetar la ventana del proveedor.
- **Aceptaciones concurrentes o enlaces antiguos:** transacciones, unicidad y comprobación de la versión vigente antes de escribir.
- **Escáneres de correo:** no consumir tokens durante GET ni al cargar la página.
- **Filtración de enlaces:** no guardar tokens en texto plano ni exponerlos en logs o referencias; proteger cualquier contenido de envío retenido.
- **Cuentas preexistentes incompatibles:** no reasignar rol, guardería, contraseña ni estado para completar una invitación.
- **Acceso accidental al portal del personal:** mantener las guardas actuales y separar la aceptación pública del layout privado.
- **Abuso del envío de correos:** límites de frecuencia e idempotencia comprobados también con peticiones directas.
- **Cambios en datos durante la aceptación:** volver a comprobar invitación, niño, sala, cuenta y guardería antes de vincular.

## Qué no incluye esta especificación

- Portal de padres, feed familiar ni acceso de familiares a las pantallas del personal.
- Desvinculación o edición de familiares aceptados.
- Múltiples guarderías por cuenta.
- Recuperación de contraseña ni activación administrativa de cuentas pendientes.
- Notificaciones de publicaciones, campañas ni seguimiento de entrega mediante webhooks.
- Seeds o importación de familiares ficticios.
