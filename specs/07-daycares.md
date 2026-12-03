# SPEC 07 — Guarderías en Supabase

> **Estado:** Aprobado
> **Dependencias:** SPEC 01, SPEC 04
> **Fecha:** 2026-11-27
> **Objetivo:** Crear cinco guarderías en Supabase y mostrar la seleccionada en la navegación mediante una consulta desde el servidor.

## Alcance

**Incluye:**

- Crear `public.daycares` mediante una migración SQL guardada en el repositorio y aplicada por MCP.
- Insertar cinco guarderías ficticias.
- Mostrar la guardería indicada por `DAYCARE_ID` en el sidebar, cabecera móvil y menú móvil.
- Consultar los datos en cada recarga.
- Conservar «Sala Soles» mientras carga, falta configuración o falla la consulta.

**Fuera de alcance:**

- Autenticación, usuarios, salas y demás tablas.
- Selector, alta, edición o eliminación de guarderías desde la interfaz.
- Cambios en login, activación, metadatos o datos demostrativos existentes.

## Modelo de datos

| Campo | Tipo | Restricciones |
| --- | --- | --- |
| `id` | `uuid` | PK, default `gen_random_uuid()` |
| `name` | `text` | Obligatorio, no vacío ni compuesto solo por espacios |
| `created_at` | `timestamptz` | Obligatorio, default `now()` |

Los nombres repetidos están permitidos.
No se añade `updated_at`: la tabla de referencia solo define `created_at`.

**Registros iniciales:**

1. Guardería Soles.
2. Guardería Estrellitas.
3. Guardería Arcoíris.
4. Guardería Pequeños Pasos.
5. Guardería Luna.

Los nombres propios pueden estar en español.
Los nombres de tablas, columnas y variables permanecen en inglés.

## Seguridad e integración

- Activar RLS sin acceso directo para `anon` ni `authenticated`.
- Consultar exclusivamente desde servidor y limitar la lectura al ID configurado.
- Usar las variables privadas `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `DAYCARE_ID`.
- Mantener las credenciales fuera del repositorio, logs y respuestas.
- No utilizar prefijos `NEXT_PUBLIC_` para las credenciales.
- Transmitir al cliente únicamente el nombre necesario para la navegación.
- No aceptar un ID arbitrario enviado por el navegador.
- No utilizar caché persistente ni actualización en tiempo real.
- Mantener `cacheComponents` y `partialPrefetching`.
- Encapsular la lectura dinámica en una frontera `Suspense` con la navegación actual como fallback.
- Si faltan variables, el ID es inválido o inexistente, la respuesta no contiene un nombre válido o falla Supabase, conservar «Sala Soles».
- Mantener «OpenDayCare», «Maestra · Soles» y los demás textos ajenos al nombre de la guardería.
- No consultar Supabase desde login ni activación.

## Organización de archivos

**Nuevos archivos:**

- `supabase/migrations/`: migración de creación de tabla y carga inicial.
- `app/lib/supabase/daycare.ts`: consulta protegida de servidor.
- `app/components/feed/sidebar-client.tsx`: interacción actual de la navegación.

El nombre de la migración se generará durante la implementación siguiendo la skill de Supabase.

**Archivos existentes:**

- `app/components/feed/sidebar.tsx`: composición con lectura de servidor y fallback.
- `.env.template`: nombres de variables requeridas, sin credenciales.
- `AGENTS.md`: integración y límites.

Conservar la interfaz de uso de `Sidebar` en las páginas existentes.
Reutilizar `MobileNavigation` y los proveedores actuales.
No convertir el layout raíz completo en un componente cliente.

## Plan de implementación

1. Consultar las skills de Supabase, la documentación vigente y las guías locales de Next.js aplicables.
2. Inspeccionar el proyecto Supabase conectado y su esquema antes de preparar la migración SQL.
3. Guardar y aplicar la migración de `daycares`, con sus restricciones, RLS y cinco registros iniciales.
4. Documentar las variables privadas y configurar `DAYCARE_ID` con el UUID generado para Guardería Soles, sin guardar secretos en archivos versionados.
5. Implementar la consulta de servidor con validación de configuración y fallback.
6. Separar la composición de servidor de la interacción cliente e integrar el nombre en escritorio y móvil.
7. Actualizar `AGENTS.md` con las fuentes de datos, configuración y límites de esta integración.

Cada paso mantiene la aplicación ejecutable.
La migración no debe duplicar registros al volver a ejecutar el flujo de despliegue.
No realizar commits automáticos.

## Criterios de aceptación

- [x] `public.daycares` tiene únicamente `id`, `name` y `created_at`, con los tipos y defaults acordados.
- [x] La clave primaria se genera automáticamente y no admite duplicados.
- [x] `name` y `created_at` no admiten `NULL`.
- [x] Los nombres vacíos o compuestos solo por espacios son rechazados.
- [x] Existen exactamente los cinco registros iniciales acordados tras la migración.
- [x] RLS está activado y `anon` y `authenticated` no tienen acceso directo a la tabla.
- [x] La migración aplicada tiene una copia SQL en `supabase/migrations/`.
- [x] `DAYCARE_ID` corresponde al UUID generado para Guardería Soles.
- [x] El sidebar de escritorio, la cabecera móvil y el menú móvil muestran «Guardería Soles».
- [x] Las otras cuatro guarderías no se muestran ni tienen selector.
- [x] Cambiar el nombre seleccionado directamente en Supabase se refleja al recargar, sin reconstruir la aplicación.
- [x] Durante la carga se conserva «Sala Soles» sin bloquear el resto de la navegación.
- [x] Configuración ausente, ID inválido o inexistente, respuesta inválida o fallo de Supabase conserva «Sala Soles».
- [x] La consulta ocurre exclusivamente en servidor y solo busca el ID configurado.
- [x] Ninguna clave secreta aparece en archivos versionados, logs, respuestas o código cliente.
- [x] Login, activación, metadatos y demás textos demostrativos permanecen sin cambios.
- [x] El menú móvil conserva cierre, gestión de foco y coordinación con el modal de publicación.
- [x] A 1440 × 900 y 375 × 812 el nombre no provoca desbordamientos ni controles inaccesibles.
- [x] Feed, listado, perfiles y formularios existentes conservan su funcionamiento.
- [x] No aparecen errores de ejecución ni hidratación.
- [x] `npm run build` finaliza correctamente.
- [x] `npx next typegen` seguido de `npx tsc --noEmit` finaliza correctamente.
- [x] `npx eslint app` finaliza sin errores.
- [x] Se distinguen los fallos previos del lint global en `references/` de las regresiones propias.
- [x] Las evidencias de verificación se guardan en `.playwright-mcp/` sin secretos.

## Decisiones

- **Sí:** una guardería seleccionada por `DAYCARE_ID`, para evitar una selección implícita por orden de creación.
- **Sí:** cinco registros ficticios y Guardería Soles como selección inicial.
- **Sí:** nombres propios en español y nombres técnicos en inglés.
- **Sí:** lectura exclusivamente desde servidor para mantener bloqueado el acceso directo desde el navegador.
- **Sí:** consulta nueva en cada recarga, sin caché persistente ni suscripciones en tiempo real.
- **Sí:** mantener el texto actual como fallback para no bloquear la aplicación.
- **Sí:** migración guardada en Git y aplicada por MCP para mantener trazabilidad del esquema.
- **No:** selector ni gestión de guarderías desde la interfaz.
- **No:** conectar formularios ni crear las demás tablas en esta especificación.

## Riesgos

- La clave secreta de servidor puede omitir RLS. Debe quedar aislada del cliente y limitarse la consulta al ID configurado.
- El nombre se muestra en páginas sin autenticación. El bloqueo de acceso directo a la tabla no hace confidencial ese nombre.
- Las consultas sin caché dependen de la disponibilidad de Supabase. El fallback mantiene la navegación utilizable.
- La lectura dinámica con `cacheComponents` exige una frontera `Suspense` adecuada para conservar el build y el shell estático.
- La base remota puede haber cambiado desde la última inspección. Confirmar el proyecto y las tablas antes de aplicar la migración.

## Qué no incluye esta especificación

- Usuarios, autenticación, salas, niños ni otras tablas.
- Persistencia de los formularios existentes.
- Selector o gestión de guarderías.
- Actualización en tiempo real.
- Cambios en login, activación o metadatos.
