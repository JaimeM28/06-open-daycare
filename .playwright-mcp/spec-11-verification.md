# SPEC 11 — Alta y consulta persistente de niños

Fecha: 2026-12-08.

## Resultado

Todos los pasos implementados en `spec-11-persistent-children`, sin commits automáticos. Se conserva `Aprobado` para revisión humana; los criterios se marcan según las evidencias siguientes. No se modificó el cambio ajeno de `.env.template`.

## Esquema e aislamiento

- Retomado el trabajo existente en `spec-11-persistent-children`, sin descartar cambios ni crear commits.
- Inspección remota: cinco guarderías, cuatro perfiles y una sala; `children` no existe. Historial de migraciones hasta los dos cambios de SPEC 10.
- Docker no está disponible: no se pudo comprobar una base local.
- La migración y `supabase/tests/children.test.sql` se ejecutaron juntas primero dentro de una única transacción remota terminada en rollback.
- Resultado SQL: `children: isolation, roles, constraints, consent, homonyms, timestamps and restrictive FK passed`.
- Pruebas: lectura y alta de staff/admin propios; aislamiento entre guarderías; rechazo de parent, pending, identidad ausente y perfil inexistente; retirada de permisos al cambiar rol o estado; denegación real de UPDATE y DELETE; denegación de SELECT e INSERT anónimos.
- Restricciones: sala obligatoria y propia; nombres no vacíos ni con espacios exteriores; fechas de calendario válidas, no futuras y ordenadas; rechazo de infinitos; catálogo de nueve alergias, códigos desconocidos, etiquetas traducidas y elementos nulos; consentimiento explícito o falso por defecto; homónimos permitidos; UUID, estado y timestamps no elegibles por clientes; actualización automática de timestamp.
- Eliminación de salas rechazada tanto con niños activos como archivados.
- Tras autorización explícita, se aplicó `supabase/migrations/20261208213743_create_children.sql`. Se alineó el nombre local con la versión asignada por MCP y se comparó el SQL con el historial remoto, normalizando espacios y separadores: coincide.
- Se repitió `supabase/tests/children.test.sql` satisfactoriamente sobre el esquema definitivo. Las fixtures se revirtieron; `public.children` permanece vacía.
- Advisors: sin avisos de salud ni nuevos avisos de seguridad. Persisten los avisos previos de [función ejecutable por anon](https://supabase.com/docs/guides/database/database-linter?lint=0028_anon_security_definer_function_executable), [función ejecutable por authenticated](https://supabase.com/docs/guides/database/database-linter?lint=0029_authenticated_security_definer_function_executable) y [protección de contraseñas filtradas deshabilitada](https://supabase.com/docs/guides/auth/password-security#password-strength-and-leaked-password-protection).
- Rendimiento: [índice todavía sin uso](https://supabase.com/docs/guides/database/database-linter?lint=0005_unused_index) para `children_room_id_idx`, recién creado sobre una tabla vacía. Se conserva el índice requerido por la SPEC.
- No se utilizaron datos personales reales en las pruebas.

## Implementación

- `app/lib/children/`: catálogo tipado, fechas de calendario, modelo, repositorio, consultas autenticadas y acción de alta. Se completó la integración parcial existente y se corrigieron sus siete errores de tipos.
- Validación compartida en navegador y servidor; la guardería nunca se toma del formulario, sino del perfil verificado. Se verifica pertenencia de la sala y RLS vuelve a comprobar permisos al escribir.
- Alergias seleccionables, almacenadas en inglés y traducidas al mostrarse; duplicados eliminados antes del INSERT. Edad calculada al consultar y nunca almacenada.
- Listado sin fixtures ni datos médicos innecesarios, agrupado por salas reales y con búsqueda sin distinguir acentos. Nombres repetidos de sala muestran el diferenciador de SPEC 10.
- Formulario con ingreso inicialmente «hoy» al abrirse, consentimiento desmarcado, bloqueo sin salas, confirmación, errores conservando valores y exclusión de dobles envíos/cierre mientras se guarda.
- Perfiles por UUID sin familiares ni publicaciones ficticias; vinculación deshabilitada. IDs antiguos, inválidos, temporales, inexistentes o ajenos no resuelven fixtures.
- Se retiraron el provider y el perfil temporal de niños y sus archivos, tras comprobar que no quedaban consumidores. El catálogo demostrativo del formulario de publicaciones permanece separado. El feed ya carecía de enlaces a perfiles de niños y se verificó que sigue así.
- Errores de carga de listado y perfil tienen una pantalla específica con Reintentar. Sin nuevos paquetes ni cambios de configuración de caché.

## Pruebas de modelo

```text
node .playwright-mcp/spec-11-model-check.cjs
```

Correcto: calendario, bisiestos, años mínimos, fechas inválidas/futuras/ingreso anterior, edad, catálogo y payloads mal tipados. Comprobados los dos lados de las 03:00 UTC que separan días en Buenos Aires y el comportamiento con distintas zonas horarias del proceso.

## Data API y acciones reales

```text
node --env-file=.env .playwright-mcp/spec-10-fixtures.cjs
node --env-file=.env .playwright-mcp/spec-11-live-check.cjs
```

Se reutilizó el helper existente para cinco cuentas temporales: admin, staff, otherAdmin, parent y pending. Las contraseñas solo viven en memoria y se consumen por loopback; no están en archivos ni evidencias. Se marcó únicamente la fixture pending como pendiente antes de probarla.

El navegador preparó dos salas ficticias propias de nombres iguales. La prueba del SDK real confirmó:

- Altas de staff/admin, homónimos con UUID diferentes, recorte de nombre, fechas sin desplazamiento, notas vacías como null, consentimiento falso/verdadero y deduplicación de alergias.
- Acción real con `readAccess` real en cada llamada; únicamente los adaptadores de contexto Next.js y la invalidación se sustituyen en esta prueba de Node. El flujo completo de Server Actions se prueba además en navegador.
- Un `daycare_id` falsificado en el payload se ignora; salas ajenas o inexistentes no permiten alta.
- Lecturas aisladas y perfiles ajenos invisibles; parent y pending no pueden crear ni consultar niños. Anon no tiene permisos de lectura ni alta.
- API directa rechaza códigos desconocidos, fechas inválidas/futuras/ingreso anterior, sala nula o ajena y selección de estado. UPDATE y DELETE no están concedidos; eliminar una sala con niños falla con 23503.

## Navegador contra servicios reales

Build de producción final reconstruido y reiniciado en `http://localhost:3221` tras los cambios de código.

`spec-11-browser-check.js` pasó íntegramente:

- Visitante redirigido en listado/perfil, estado inicial sin fixtures y bloqueo de alta sin salas.
- Creación de salas repetidas con opciones diferenciadas, validación de campos, consentimiento inicialmente desmarcado y fechas visibles `dd/mm/aaaa`.
- Escritura real de niños por admin y staff; cierre, confirmación y listado actualizado. Persistencia tras recargar y tras cerrar/volver a iniciar sesión.
- Agrupación en dos salas y búsqueda `ambar` que encuentra `Ámbar`.
- Cancelar no escribe, reabrir no conserva borrador; una petición retenida bloquea Guardar, Cancelar y Escape, y un segundo submit no envía otra petición.
- Perfil UUID con alergias/notas reales, sin publicaciones ni familiares ficticios y vinculación deshabilitada.
- Cambio de cuenta sin datos de la otra guardería. Perfil ajeno, slug anterior, UUID inexistente, identificador temporal e ID inválido muestran 404 después de autorización.
- Parent y pending permanecen en login sin acceso. Feed demostrativo sin enlaces `/nino/`.
- Viewports 1440 × 900 y 375 × 812, sin desbordamiento horizontal; modal móvil desplazable y cierre con Escape.

`spec-11-browser-errors.js` pasó: otra pestaña elimina la sala después de abrir el formulario; el alta se rechaza, conserva datos y enfoca el error. Cambiar a una sala disponible y reintentar guarda correctamente. Se comprobó también la zona inferior del formulario móvil.

Prueba adicional con el formulario abierto: se cambió exclusivamente el rol de la fixture admin a parent mediante MCP. La siguiente acción rechazó el alta, conservó el nombre y enfocó el error. Restaurado el rol a admin, reintentar guardó. El cambio inmediato de estado a pending se cubre con SQL y simulación HTTP.

Se comprobó además que el ingreso inicial coincide exactamente con el día de Buenos Aires al abrir el modal.

## Comparación visual

Referencias HTML de listado, perfil y alta servidas localmente, con capturas a ambos viewports después de `document.fonts.ready` y scroll inicial. Se conservaron paleta, fuentes, ancho lateral, tarjetas, cabeceras y modal. Las diferencias de contenido son intencionadas: salas reales, estados vacíos, catálogo múltiple, ingreso/consentimiento y familiares deshabilitados.

Capturas en `.playwright-mcp/`:

- `spec-11-desktop.png`, `spec-11-profile-desktop.png`.
- `spec-11-mobile.png`, `spec-11-mobile-bottom.png`, `spec-11-profile-mobile.png`.
- `spec-11-reference-{ninos,perfil-nino,agregar-nino}-{1440,375}.png`.

No se modificaron las referencias ni su runtime generado. Las capturas solo contienen datos ficticios.

## Fallos HTTP simulados

```text
postman simulation run .playwright-mcp/supabase-children-failures.sim.yaml --port 4902 --output ndjson --no-history
node .playwright-mcp/spec-11-failures.cjs
```

Correcto, con repositorio, autorización, acción y SDK reales sobre HTTP:

- Lectura de listado/perfil y alta correctas.
- Errores JSON 503, HTML 500 y timeout de cinco segundos no anuncian éxito ni invalidan el listado.
- Respuesta perdida después de registrar una escritura: se devuelve aviso para revisar el listado, con exactamente un POST y un registro confirmado por el simulador; sin reintento automático.
- Sala eliminada 23503, datos rechazados 23514 y permiso retirado 42501 devuelven errores seguros. Sala inexistente no llega al INSERT.
- Parent/pending bloquean la acción y los campos inválidos no llegan a una escritura.

Se inspeccionó el log NDJSON: llamadas reales a Auth, perfiles, guarderías, salas y niños; POST de alta observado en los escenarios correspondientes. Las lecturas 503 pueden reintentarse por el SDK dentro del límite temporal; las escrituras no se reintentan.

Mock local propio del subconjunto de Auth/Data API utilizado, basado en las llamadas y respuestas reales comprobadas. No se buscó un mock de terceros ni se publicó un workspace: no ayudaría a esta prueba local específica de fallos. No sustituye las pruebas RLS reales. No se guardaron headers de autenticación, tokens ni cuerpos con datos médicos reales.

## Verificación final y limpieza

- `npm run build`: correcto.
- `npx next typegen` y `npx tsc --noEmit`: correctos.
- `npx eslint app utils/supabase proxy.ts` y lint de los nuevos scripts/mock: correctos.
- `node .playwright-mcp/supabase-ssr-check.cjs`: correcto.
- `npm run lint`: conserva los dos errores previos de `references/pantallas/support.js` y nueve warnings previos; sin errores nuevos en el alcance.
- Se eliminaron por SQL únicamente los niños ficticios de las salas registradas para estas pruebas; el helper limpió después sus salas y las cinco cuentas temporales.
- Estado remoto confirmado: cinco guarderías, una sala, cero niños, cuatro perfiles y cuatro cuentas Auth; cero salas/cuentas de prueba. Las cuentas permanentes no se modificaron.
- Sin commits, cambios de estado del spec ni datos reales añadidos como seed.
