# SPEC 13 — Publicaciones persistentes con imágenes opcionales

> **Estado:** Aprobado
> **Dependencias:** SPEC 01, SPEC 06, SPEC 09, SPEC 10, SPEC 11
> **Fecha:** 2026-12-09
> **Objetivo:** Permitir que staff y admin creen y consulten publicaciones persistentes para niños o salas de su guardería, con texto obligatorio e imágenes privadas opcionales sujetas al consentimiento vigente.

## Contexto

SPEC 06 creó un flujo demostrativo en memoria y sin subida de archivos.
Esta spec sustituye ese flujo por publicaciones reales, sin importar las fixtures.
El esquema de referencia es documentación de diseño, no evidencia del estado remoto.
Antes de implementar se deben inspeccionar las tablas, permisos y almacenamiento del proyecto destino.

## Alcance

**Incluye:**

- Crear publicaciones como staff/admin activo de la propia guardería.
- Seleccionar uno o varios niños activos, incluso de distintas salas, o una sala completa.
- Mantener las siete categorías actuales.
- Exigir una descripción de hasta 3.000 caracteres.
- Adjuntar de cero a cinco imágenes privadas con previsualización y eliminación previa al envío.
- Validar consentimiento al publicar y al acceder posteriormente a las imágenes.
- Consultar el feed real de la guardería con autor, fecha y paginación.
- Persistencia tras recarga, navegación y nuevo inicio de sesión.
- Estados de carga, progreso, error y resultado incierto.
- Retirar del flujo real las publicaciones y los destinatarios ficticios.

**Fuera de alcance:**

- Editar o eliminar publicaciones publicadas.
- Editar niños, cambiar su consentimiento o gestionar su archivo desde esta interfaz.
- Portal familiar y acceso de usuarios parent a publicaciones o imágenes.
- Comentarios, reacciones, notificaciones y correos de publicaciones.
- Borradores persistentes y publicación programada.
- Editor de imágenes, recorte, reordenación manual y visor ampliado.
- Vídeo, GIF, SVG, HEIC y otros formatos no admitidos.
- Reconocimiento de personas o comprobación automática de quién aparece en una imagen.
- Filtros, búsqueda del feed y sincronización en tiempo real.
- Mostrar publicaciones reales dentro de perfiles de niños.
- Importar fixtures o modificar las referencias visuales.

## Modelo de datos

Los nombres siguientes definen el modelo objetivo.
Conciliarlo con el esquema inspeccionado antes de crear migraciones nuevas.
No repetir migraciones existentes ni modificar tablas remotas durante la redacción de esta spec.

### Categorías

Conservar los códigos actuales en inglés:

| Código | Etiqueta |
| --- | --- |
| `food` | Comida |
| `nap` | Siesta |
| `activity` | Actividad |
| `achievement` | Logro |
| `mood` | Ánimo |
| `photo` | Foto |
| `announcement` | Anuncio |

Todas las categorías admiten imágenes opcionales.
Foto no obliga a adjuntar imágenes.
El código `meal` del documento de referencia no sustituye a `food` del flujo actual.

### `public.posts`

| Campo | Definición |
| --- | --- |
| `id` | UUID, clave primaria |
| `daycare_id` | Guardería obtenida del contexto verificado |
| `author_id` | Referencia al usuario autenticado que publica |
| `type` | Uno de los siete códigos admitidos |
| `text` | Texto obligatorio, recortado en extremos y de 1–3.000 caracteres |
| `recipient_mode` | `children` o `room` |
| `room_id` | Sala de origen para modo `room`; nulo para selección individual |
| `created_at` | Fecha y hora reales asignadas en servidor |

- Una selección múltiple produce una sola publicación.
- Guardería, autor y fecha no se aceptan como autoridad desde el formulario.
- Conservar saltos de línea y representar el contenido como texto, nunca como HTML del usuario.
- La referencia a sala no determina dinámicamente los destinatarios históricos.
- No permitir que eliminar una sala borre publicaciones o destinatarios en cascada.
- Indexar la consulta por guardería y orden estable de fecha e identificador.

### `public.post_children`

| Campo | Definición |
| --- | --- |
| `post_id` | Referencia a la publicación |
| `child_id` | Referencia al niño destinatario |

- El par `post_id`, `child_id` es único.
- Cada publicación confirmada tiene al menos un destinatario.
- Todos pertenecen a la guardería verificada y están activos al publicar.
- Para modo `room`, resolver integrantes y guardar los vínculos al confirmar la publicación.
- Cambios posteriores de sala o altas nuevas no alteran los vínculos guardados.
- Mantener los vínculos históricos aunque un niño se archive después.
- Indexar accesos por publicación y por niño.

### `public.post_photos`

| Campo | Definición |
| --- | --- |
| `id` | UUID, clave primaria |
| `post_id` | Referencia a la publicación |
| `storage_path` | Identificador interno de un archivo privado; no URL pública |
| `position` | Orden de selección, entre 0 y 4 |
| `mime_type` | `image/jpeg`, `image/png` o `image/webp` |
| `size_bytes` | Tamaño real validado, máximo 5.000.000 bytes |
| `created_at` | Fecha y hora automáticas |

- De cero a cinco imágenes por publicación.
- Posición única por publicación y ruta única por archivo.
- Rechazar archivos vacíos, corruptos o cuyo contenido no corresponde al formato admitido.
- No confiar únicamente en nombre, extensión o MIME enviado por el navegador.
- No utilizar nombres originales de archivos como rutas públicas ni como identificadores confiables.
- No almacenar URLs firmadas en las filas.

### Archivos y operaciones incompletas

- Usar almacenamiento privado, propuesto como bucket `post-photos`.
- Asociar cada archivo a una operación autorizada y a su publicación prevista.
- Las cargas preparatorias no son publicaciones visibles ni borradores de usuario.
- Publicación, destinatarios y metadatos de las imágenes se confirman conjuntamente en base de datos.
- No asumir una transacción distribuida entre la base de datos y el almacenamiento.
- No publicar si falta alguna imagen seleccionada.
- Identificar cargas incompletas para su limpieza segura.
- Documentar y verificar un procedimiento de recuperación y limpieza antes de dar la funcionalidad por terminada.
- Una limpieza solo puede eliminar objetos de operaciones fallidas confirmadas o abandonadas verificadas; nunca archivos de una publicación confirmada.

## Seguridad y consentimiento

### Autorización

- Todo staff/admin activo puede consultar todas las publicaciones de su guardería.
- Visitantes, parent, perfiles pendientes o inactivos y personal ajeno no pueden crear ni consultar.
- Verificar identidad, rol, estado y guardería en cada lectura, escritura y solicitud de imagen.
- No depender únicamente del proxy, del layout ni de controles deshabilitados en cliente.
- No usar `user_metadata` como fuente de autorización.
- Aplicar RLS, permisos mínimos y restricciones a publicaciones, destinatarios, imágenes y archivos.
- Impedir escrituras directas que permitan falsificar autor, cambiar guardería o saltar validaciones.
- No conceder edición o borrado general de publicaciones ni reemplazo de fotos ya publicadas.
- Usar la sesión del usuario para consultas y operaciones normales; no ampliar el cliente administrativo de invitaciones para el feed.
- Los cambios de rol o estado se comprueban en la siguiente operación.
- Cerrar sesión o cambiar de cuenta descarta datos privados retenidos, previsualizaciones y estado de paginación.
- No registrar textos, imágenes, credenciales ni URLs de acceso sensible en logs o evidencias.

### Consentimiento al publicar

- Publicar solo texto no requiere consentimiento fotográfico.
- Adjuntar imágenes requiere `photo_consent = true` de todos los destinatarios.
- Para una sala completa, comprobar todos sus integrantes activos al confirmar.
- Revalidar guardería, estado, destinatarios y consentimiento en la operación final de guardado.
- Proteger esa comprobación frente a cambios concurrentes; no basta con consultar antes de subir archivos.
- Si falla una condición, rechazar el guardado y conservar el formulario con una explicación.
- No quitar imágenes, excluir niños ni convertir una publicación en solo texto silenciosamente.
- Avisar que el sistema comprueba permisos de destinatarios, no las personas que aparecen en las fotografías.

### Consentimiento posterior y entrega de imágenes

- Cada nuevo acceso a una imagen comprueba el consentimiento actual de todos los destinatarios históricos de su publicación.
- Si alguno deja de consentir, bloquear todas las imágenes de esa publicación y mantener visible su texto.
- Conservar la relación histórica, también para publicaciones de sala.
- Mostrar un aviso comprensible cuando las imágenes no están disponibles por consentimiento.
- No conceder acceso conociendo únicamente una ruta o un identificador.
- No entregar al navegador URLs públicas ni URLs firmadas reutilizables que eludan comprobaciones posteriores.
- Servir las imágenes mediante una ruta autenticada de la aplicación o un mecanismo equivalente que compruebe permisos vigentes en cada solicitud.
- Deshabilitar cachés compartidas y evitar cachés de imágenes o transformaciones que permitan omitir la autorización.
- Un bloqueo afecta a nuevas solicitudes; no puede retirar copias descargadas ni bytes ya entregados.
- No incorporar una interfaz para retirar consentimiento en esta spec; verificar el comportamiento mediante fixtures controladas.

## Interfaz y estados

### Formulario

- Reutilizar «Nueva publicación», «Compartí un momento…» y el modal existente.
- Sin destinatarios, texto ni imágenes preseleccionados; conservar Actividad como categoría inicial.
- Mostrar niños activos persistentes con su sala y distinguir homónimos sin fusionarlos.
- Permitir seleccionar niños de distintas salas.
- Selección individual y sala completa son mutuamente excluyentes.
- Para sala completa, exigir una sala real y no vacía de la propia guardería.
- Reutilizar el diferenciador de nombres de sala de SPEC 10.
- Sin niños activos, explicar el motivo y bloquear Publicar.
- Descripción obligatoria y distinta de espacios; máximo 3.000 caracteres.
- Permitir seleccionar imágenes desde cualquier categoría.
- Mostrar previsualizaciones en orden de selección y permitir quitar cada imagen antes de enviar.
- Mostrar errores accesibles de formato, cantidad, tamaño, texto o destinatarios.
- No subir archivos al seleccionarlos; cancelar antes de publicar no provoca escrituras remotas.
- Cancelar o cerrar fuera de una escritura descarta valores y previsualizaciones, sin confirmación ni borrador.
- Liberar recursos de previsualización al quitar imágenes o desmontar el formulario.

### Envío y recuperación

- Mostrar el progreso de envío y guardado sin inventar porcentajes cuando no puedan medirse.
- Bloquear Publicar, controles de edición, Cancelar y cierre por Escape o fondo durante la escritura.
- Todas las operaciones tienen un desenlace acotado; un fallo de red no debe dejar el modal bloqueado indefinidamente.
- Impedir dobles envíos de una misma operación, también en servidor.
- Ante rechazo confirmado, conservar texto, destinatarios, categoría y archivos seleccionados mientras el formulario siga abierto.
- Permitir corregir, quitar imágenes o reintentar manualmente después de un rechazo confirmado.
- Si falla una imagen, no publicar parcialmente ni anunciar éxito.
- Ante respuesta incierta, no reintentar automáticamente ni afirmar que falló el guardado.
- Pedir revisar el feed antes de iniciar otro intento y mantener una identidad de operación que evite confirmar dos veces el mismo envío.
- Tras éxito confirmado, cerrar, mostrar confirmación y navegar a `/` si corresponde.
- Actualizar el feed y desplazar su contenedor al inicio para mostrar la nueva entrada.
- Un fallo al refrescar el feed después de confirmar el guardado no convierte la publicación en fallida ni provoca otro envío.

### Feed

- Retirar las tres publicaciones originales del feed real sin importarlas a la base de datos.
- No usar los ocho niños ficticios como destinatarios del formulario real.
- Mostrar autor derivado del usuario registrado, destinatarios, categoría, texto y fecha/hora reales.
- Mostrar fechas de forma consistente con `America/Argentina/Buenos_Aires`.
- Sustituir «PUBLICADO HOY» por un encabezado que no presente entradas antiguas como actuales.
- Ordenar por fecha descendente y desempatar por identificador con orden estable.
- Consultar inicialmente hasta 20 publicaciones y ofrecer «Cargar más» mientras queden resultados.
- La paginación no repite ni omite registros por empates de fecha en un conjunto sin modificaciones.
- Mostrar estado vacío sin fixtures cuando no haya publicaciones.
- Diferenciar vacío, carga fallida y falta de autorización.
- Un error de «Cargar más» conserva las entradas ya mostradas y permite reintentar la lectura.
- Mostrar imágenes en cuadrícula y en orden de selección, sin editor ni visor ampliado.
- Una imagen que no carga no elimina el texto ni bloquea el resto del feed.
- No mostrar contadores ficticios ni presentar comentarios o reacciones como acciones funcionales.
- Mantener tema, fuentes, navegación móvil, foco accesible y bloqueo de scroll del modal.

## Organización de archivos

**Nuevos archivos:**

- `supabase/migrations/`: modelo persistente, restricciones, operaciones de publicación, permisos, índices y almacenamiento privado; generar nombres durante la implementación.
- `supabase/tests/posts.test.sql`: autorización, integridad, consentimiento y concurrencia.
- `app/lib/posts/`: modelo, validación, repositorio, consultas, acciones y coordinación de cargas.
- `app/components/feed/post-images.tsx`: cuadrícula y estados de imágenes.
- `app/api/posts/photos/[id]/route.ts`: entrega autenticada con comprobación de consentimiento vigente, si se adopta la ruta propuesta.
- `.playwright-mcp/spec-13-verification.md` y comprobaciones asociadas: evidencias y limpieza de fixtures.

**Archivos existentes:**

- `app/(protected)/page.tsx`: carga autenticada del feed persistente.
- `app/(protected)/layout.tsx`: adaptar el proveedor sin perder el modal compartido ni la limpieza entre cuentas.
- `app/components/feed/posts-provider.tsx`: dejar de almacenar publicaciones como fuente de verdad y coordinar apertura del modal.
- `app/components/feed/create-post-modal.tsx`, `post-form.tsx` y `post-composer.tsx`: destinatarios reales, archivos y estados de escritura.
- `app/components/feed/feed-content.tsx` y `post-card.tsx`: datos reales, paginación, autor, fechas y fotografías.
- `app/components/feed/feed-header.tsx`: retirar metadatos demostrativos incompatibles con el feed real.
- `app/lib/post-form.ts`: adaptar o trasladar validación sin mantener dos contratos divergentes.
- `app/data/posts.ts`: conservar categorías necesarias y retirar fixtures del consumo real; eliminar datos solo si no quedan consumidores.
- `app/data/children.ts`: retirar su uso en publicaciones; no borrar datos todavía usados por otros flujos.
- `app/lib/children/` y `app/lib/rooms/`: reutilizar consultas autorizadas o añadir las proyecciones mínimas para destinatarios.
- `app/components/ui/modal-dialog.tsx`: reutilizar su contrato; ajustar únicamente si el bloqueo de cierre durante escrituras lo exige.
- `AGENTS.md`: documentar el flujo persistente y sus límites tras implementar.

## Plan de implementación

1. Inspeccionar el proyecto destino, esquema, permisos y almacenamiento existentes; consultar documentación vigente y guías locales de Next.js antes de escribir código.
2. Crear y verificar el modelo persistente y sus restricciones de autor, guardería, destinatarios y categorías, sin sustituir todavía el feed.
3. Incorporar almacenamiento privado y operaciones de carga, confirmación conjunta y limpieza de intentos fallidos.
4. Añadir comprobaciones de consentimiento concurrentes y entrega de imágenes autenticada sin accesos reutilizables que eludan la autorización.
5. Añadir consultas, paginación estable y acciones de publicación con sesión verificada y protección frente a envíos duplicados.
6. Conectar el formulario existente a destinatarios reales, validación de archivos, previsualizaciones y estados de guardado.
7. Sustituir el feed en memoria por lecturas persistentes con autor, fecha, cuadrícula, estados vacíos y «Cargar más».
8. Retirar consumidores de fixtures y estado demostrativo sin romper el modal compartido, navegación ni otros flujos.
9. Documentar configuración, limpieza, límites de revocación y evidencias de aceptación.

Cada paso mantiene la aplicación ejecutable.
Preferir desarrollo y pruebas locales antes de aplicar cambios remotos.
No asumir un proyecto remoto ni aplicar migraciones durante la redacción o aprobación del spec.
No realizar commits automáticos.
Usar cuentas, niños y fotografías de prueba, nunca datos o imágenes reales de menores.

## Criterios de aceptación

Evidencia local, simulada y real: [verificación de SPEC 13](../.playwright-mcp/spec-13-verification.md).
El 2026-12-10 el usuario autorizó expresamente aplicar migraciones, configurar la clave y probar el proyecto Supabase conectado; esta autorización posterior habilita esas operaciones sin cambiar el alcance funcional.

- [x] Staff/admin activos pueden crear publicaciones solo en su guardería.
- [x] Todo staff/admin activo de la guardería puede consultar sus publicaciones.
- [x] Visitantes, parent, perfiles pendientes o inactivos y personal de otras guarderías no pueden acceder, tampoco mediante solicitudes directas.
- [x] Autor, guardería y fecha no se pueden falsificar con datos del formulario.
- [x] Cambiar rol o estado invalida permisos en la siguiente operación.
- [x] Publicaciones y fotografías permanecen tras recargar y cerrar/iniciar sesión.
- [x] Cambiar de cuenta no conserva publicaciones, imágenes ni selecciones de la cuenta anterior.
- [x] El formulario abre sin destinatarios y permite niños activos de distintas salas.
- [x] No se puede publicar para una sala ajena, inexistente o sin niños activos.
- [x] Una selección múltiple crea una sola publicación con destinatarios únicos.
- [x] Los destinatarios de sala corresponden a sus integrantes activos al confirmar.
- [x] Altas o cambios de sala posteriores no alteran los destinatarios históricos.
- [x] Las siete categorías funcionan con cero o más imágenes, incluida Foto sin imagen.
- [x] Texto vacío, espacios solos y más de 3.000 caracteres se rechazan en cliente y servidor.
- [x] Se conservan saltos de línea y el texto no se interpreta como HTML.
- [x] Se admiten hasta cinco imágenes JPG/PNG/WebP válidas de hasta 5.000.000 bytes cada una.
- [x] Se rechazan una sexta imagen, formatos no admitidos, archivos corruptos, vacíos y contenido incompatible con su MIME declarado.
- [x] Las previsualizaciones permiten quitar archivos y mantienen el orden de selección.
- [x] Seleccionar imágenes y cancelar no genera escrituras remotas ni conserva borrador.
- [x] Publicar solo texto funciona aunque algún destinatario no tenga consentimiento fotográfico.
- [x] Una publicación con imágenes se bloquea si algún destinatario carece de consentimiento, también en sala completa.
- [x] Permisos, estado y consentimiento se revalidan al confirmar, con pruebas de cambios concurrentes.
- [x] Un fallo de una imagen no produce una publicación parcial ni éxito aparente.
- [x] Progreso y bloqueo de cierre/doble envío funcionan hasta un desenlace confirmado o incierto acotado.
- [x] Los errores conservan los valores y archivos mientras el formulario permanezca abierto.
- [x] Respuestas perdidas no provocan reintentos automáticos ni duplican la misma operación.
- [x] Las cargas fallidas o abandonadas tienen recuperación/limpieza comprobada sin eliminar archivos de publicaciones confirmadas.
- [x] Éxito confirmado cierra el modal, confirma, vuelve al feed y muestra la nueva entrada al principio.
- [x] El feed no muestra publicaciones, destinatarios ni contadores ficticios.
- [x] El feed muestra autor, fecha, texto y destinatarios reales, con imágenes en orden.
- [x] Las entradas se ordenan de forma estable y «Cargar más» permite consultar más de 20 sin duplicados ni saltos por empates de fecha.
- [x] Vacío, error inicial y error de paginación tienen estados diferenciados y recuperación de lectura.
- [x] Conocer la ruta de una imagen no permite obtenerla sin autorización vigente.
- [x] Tras retirar consentimiento a un destinatario, nuevas solicitudes no entregan ninguna foto de las publicaciones que lo incluyen, pero su texto permanece accesible al personal autorizado.
- [x] El bloqueo anterior funciona con IDs y rutas obtenidos antes de retirar consentimiento y no se elude mediante cachés o URLs firmadas expuestas.
- [x] La prueba anterior incluye una publicación de sala cuyo destinatario cambió después de sala.
- [x] RLS y controles de almacenamiento impiden falsificar metadatos, acceder entre guarderías y editar/borrar publicaciones directamente.
- [x] No se incorporan edición, borrado, comentarios, reacciones ni acceso familiar funcionales.
- [x] Interfaz, modal, cuadrícula y paginación son utilizables a 1440 × 900 y 375 × 812.
- [x] Build, tipos, lint afectado y regresiones de autenticación, niños e invitaciones pasan.
- [x] Las pruebas documentan resultados reales, limitaciones del entorno y limpieza de todas sus fixtures.

## Decisiones

- **Sí:** staff y admin activos con visibilidad interna de toda su guardería; se descarta restringir por autor o por sala del personal.
- **Sí:** texto obligatorio y fotos opcionales; se descarta publicar únicamente imágenes.
- **Sí:** siete categorías actuales, incluido Ánimo y el código `food`, sin condicionar archivos por categoría.
- **Sí:** hasta cinco archivos y 5 MB decimales por archivo para acotar tamaño y complejidad inicial.
- **Sí:** texto plano de hasta 3.000 caracteres; se descarta formato enriquecido.
- **Sí:** selección explícita, sin Mateo ni otros destinatarios iniciales.
- **Sí:** snapshot de sala al confirmar, en lugar de resolver destinatarios según su pertenencia futura.
- **Sí:** consentimiento de todos los destinatarios; se descarta delegar la decisión de adjuntar imágenes en la identificación manual de quién aparece.
- **Sí:** retirada de consentimiento bloquea también accesos nuevos a fotos históricas; no elimina el texto.
- **Sí:** fotos privadas y autorización por solicitud; se descartan enlaces públicos y enlaces firmados expuestos que sobrevivan a la autorización.
- **Sí:** todo o nada visible al publicar, con compensación y limpieza para archivos incompletos.
- **Sí:** feed real de 20 entradas por página y carga manual; se descartan fixtures y scroll infinito inicial.
- **Sí:** cuadrícula en orden de selección; se descartan edición y visor ampliado.
- **No:** reintentos automáticos de escrituras inciertas, borradores persistentes o incorporación de datos reales de familias durante pruebas.

## Riesgos

- **Almacenamiento y base de datos no son una transacción única:** confirmar metadatos solo con archivos completos y verificar la limpieza de huérfanos.
- **Retirada de consentimiento y cachés:** comprobar permiso al entregar cada imagen y no exponer accesos que sigan siendo válidos por sí solos.
- **Copias ya entregadas:** no prometer revocación de descargas, capturas o bytes ya presentes en un navegador abierto.
- **Cambios durante la carga:** proteger la comprobación final frente a cambios de consentimiento, pertenencia y estado.
- **Respuesta perdida después de guardar:** identificar la operación, no duplicarla automáticamente y ofrecer revisión del feed.
- **Archivos manipulados y consumo de recursos:** validar contenido y tamaño en servidor con límites de procesamiento y transporte compatibles con cinco imágenes.
- **Diferencias con el esquema de referencia:** inspeccionar el estado real y documentar discrepancias antes de aplicar migraciones nuevas.
- **Datos sensibles de menores:** pruebas con fixtures sintéticas y sin imágenes, textos privados o credenciales en logs y artefactos compartidos.

## Qué **no** se hace en esta spec

- No implementar portal familiar, comentarios, reacciones ni notificaciones.
- No editar ni borrar publicaciones publicadas.
- No añadir gestión de consentimiento, archivo o edición de niños.
- No añadir editor, recorte, visor ampliado, filtros de feed ni tiempo real.
- No importar ejemplos ni conectar publicaciones al perfil del niño.
- No aplicar cambios de producción ni considerar aprobada esta spec por el solo hecho de crear el documento.
