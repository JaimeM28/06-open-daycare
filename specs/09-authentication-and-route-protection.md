# SPEC 09 — Autenticación y protección de rutas

> **Estado:** Aprobado
> **Dependencias:** SPEC 03, SPEC 07, SPEC 08
> **Fecha:** 2026-12-08
> **Objetivo:** Autenticar mediante email y contraseña a usuarios staff y admin activos, protegiendo las rutas y mostrando su identidad y guardería.

## Alcance

**Incluye:**

- Login real con cuentas existentes de Supabase Auth.
- Sesión persistente mediante las cookies y renovación ya configuradas.
- Acceso exclusivo para perfiles `active` con rol `staff` o `admin`.
- Protección del feed, listado de niños y perfiles.
- Retorno seguro a la ruta solicitada después del login.
- Logout en escritorio y menú móvil.
- Nombre, inicial, rol y guardería del usuario autenticado.
- Lectura del perfil propio y su guardería mediante permisos mínimos y RLS.
- Limpieza del estado demostrativo al salir o cambiar de usuario.
- Estados de carga, errores y verificación automatizada.

**Fuera de alcance:**

- Registro, invitaciones, activación y recuperación de contraseña.
- OAuth, enlaces mágicos y autenticación multifactor.
- Acceso de padres y diferencias funcionales entre staff y admin.
- Persistencia o aislamiento real por guardería de niños y publicaciones.
- Edición de perfiles y administración de usuarios.

El registro tendrá una especificación posterior: un admin autenticado creará cuentas de su propia guardería, sin alta pública de personal.

## Modelo de datos

No se crean tablas ni enumeraciones.

Se reutilizan:

| Fuente | Datos utilizados |
| --- | --- |
| Supabase Auth | Identidad verificada y sesión |
| `public.users` | `id`, `daycare_id`, `role`, `status`, `full_name` |
| `public.daycares` | `id`, `name` |

### Permisos y RLS

- `authenticated` puede consultar únicamente las columnas necesarias de su propio perfil.
- La política de perfiles exige `auth.uid() = id`.
- Solo un perfil activo autorizado puede consultar su guardería asociada.
- No se permite consultar perfiles o guarderías de terceros.
- No se conceden escrituras a clientes.
- Se conserva el bloqueo de `anon`.
- La aplicación no utiliza claves privilegiadas para estas lecturas.
- Rol, estado y guardería se obtienen del perfil; no de metadatos editables ni campos del formulario.

## Autenticación y navegación

### Login

- Conservar el diseño de `/login`.
- Email y contraseña inicialmente vacíos.
- Permitir autocompletado con `email` y `current-password`.
- Validar también en servidor.
- Recortar espacios exteriores del email; no modificar la contraseña.
- Ejecutar `signInWithPassword` desde una Server Action.
- Comprobar el perfil antes de permitir acceso.
- Bloquear envíos duplicados y comunicar el estado de carga.
- Credenciales incorrectas muestran un mensaje genérico que no revela si existe el email.
- Tras un error, conservar el email y limpiar la contraseña.
- Nunca devolver contraseñas o tokens en el estado del formulario, URLs o logs.

### Destino

- Guardar el destino interno solicitado al enviar al usuario al login.
- Aceptar únicamente destinos internos permitidos de la aplicación.
- Rechazar URLs externas, variantes con doble barra y destinos que provoquen bucles.
- Validar el destino nuevamente en servidor antes de redirigir.
- Sin destino válido, navegar a `/`.
- Un usuario autorizado que abra `/login` se redirige al destino válido o al feed.

### Activación

- `/activar-cuenta` redirige a `/login`.
- No ejecuta el formulario demostrativo ni crea cuentas.
- Recuperación de contraseña sigue deshabilitada.

## Protección en servidor

La estrategia sigue la documentación consultada mediante Context7:

1. **Proxy:** renovar y verificar la sesión; redirigir visitantes sin sesión.
2. **Guarda compartida de servidor:** validar identidad y consultar el perfil propio.
3. **Páginas y acciones:** comprobar acceso antes de entregar contenido protegido o ejecutar operaciones.

No se considera suficiente ocultar controles, comprobar solo en cliente o depender exclusivamente del layout.

### Reglas

- Cada página privada utiliza una guarda compartida protegida con `server-only`.
- Cada nueva acción o acceso a datos protegido verifica sus permisos.
- No se confía en la mera existencia de una cookie ni en el usuario devuelto por `getSession()` sin validación.
- Las comprobaciones no usan caché persistente compartida entre usuarios.
- Se conservan `cacheComponents` y `partialPrefetching`.
- Las lecturas de sesión quedan detrás de fronteras `Suspense`.
- El shell y los fallbacks no incluyen contenido protegido antes de autorizar.
- Los redirects conservan las cookies y cabeceras ant caché necesarias.
- El servidor comprueba autorización antes de resolver el contenido de un perfil de niño, incluso para IDs inexistentes.

### Acceso denegado

Perfil ausente, estado `pending` o rol `parent`:

- No renderizar contenido protegido.
- Cerrar la sesión de este navegador.
- Mostrar en login: «Tu cuenta no tiene acceso a esta aplicación».
- No revelar el motivo interno.

El cierre se realiza en un contexto capaz de escribir cookies.
Para sesiones existentes, la llegada al login valida el perfil antes de cerrar la sesión o redirigir; un parámetro de URL no basta para provocar esa decisión.

### Indisponibilidad

Si falla la verificación de identidad o la lectura necesaria de perfil o guardería:

- Denegar acceso sin mostrar contenido protegido.
- Mostrar un estado neutro con Reintentar.
- No interpretar el fallo como credenciales incorrectas.
- No borrar una sesión únicamente por un fallo transitorio.
- No mostrar una guardería fija como alternativa.

## Identidad, sesión y logout

- Mostrar `full_name`, su inicial y el rol traducido al español.
- Mostrar la guardería indicada por `users.daycare_id`.
- Dejar de usar `DAYCARE_ID` para seleccionar la guardería de navegación.
- Mantener los demás textos y datos demostrativos fuera de este cambio.
- Conservar sesión al recargar y volver a abrir el navegador, sujeta a la configuración de Supabase.
- No añadir temporizador propio de inactividad.
- Logout afecta al navegador actual, vuelve a `/login` y limpia proveedores y caché de navegación pertinente.
- No anunciar éxito si el cierre no se completa.
- Una nueva cuenta no hereda niños, publicaciones o invitaciones creados en memoria por otra.
- No se promete revocación inmediata de tokens de otros navegadores ni sincronización instantánea entre pestañas.

## Organización de archivos

### Reorganización

Mover conservando las URLs:

- `app/page.tsx` → `app/(protected)/page.tsx`.
- `app/ninos/page.tsx` → `app/(protected)/ninos/page.tsx`.
- `app/nino/[id]/page.tsx` → `app/(protected)/nino/[id]/page.tsx`.

### Nuevos archivos

- `app/(protected)/layout.tsx`: proveedores privados, aislados por identidad.
- `app/(protected)/loading.tsx`: fallback sin contenido protegido.
- `app/(protected)/error.tsx`: error neutro con reintento.
- `app/lib/auth/access.ts`: comprobación compartida de identidad y perfil.
- `app/lib/auth/redirects.ts`: validación de destinos.
- `app/lib/auth/actions.ts`: login y logout.
- `app/components/auth/logout-button.tsx`: cierre accesible reutilizable.
- `supabase/migrations/`: permisos y políticas RLS; nombre generado durante la implementación.
- `supabase/tests/auth-access.test.sql`: pruebas de acceso entre usuarios y guarderías.

### Archivos modificados

- `app/layout.tsx`: retirar los proveedores que pasan al grupo privado.
- `app/login/page.tsx` y `app/components/auth/login-form.tsx`.
- `app/activar-cuenta/page.tsx`.
- `proxy.ts` y `utils/supabase/proxy.ts`.
- `app/lib/supabase/daycare.ts`.
- `app/components/feed/sidebar.tsx` y `sidebar-client.tsx`.
- `AGENTS.md` y `.env.template`: documentar integración y configuración vigente.
- Artefactos de prueba en `.playwright-mcp/`.

Reutilizar los helpers SSR, componentes y dependencias existentes.
No modificar el runtime de `references/`.

## Plan de implementación

1. Revisar documentación vigente, guías locales y proyecto Supabase conectado; inspeccionar permisos, políticas y datos existentes.
2. Crear y verificar las migraciones mínimas de lectura propia, con pruebas positivas y negativas de RLS.
3. Implementar la comprobación de acceso y validación de destinos.
4. Conectar login real con validación, errores y estado de envío.
5. Reorganizar las páginas y proveedores privados, añadiendo guardas individuales y fallbacks seguros.
6. Completar redirects del proxy, tratamiento de sesiones denegadas y redirección de activación.
7. Integrar identidad y guardería del perfil en escritorio y móvil.
8. Implementar logout y limpieza del estado por usuario.
9. Actualizar la documentación y registrar las evidencias.

Verificar localmente cuando sea posible antes de aplicar las migraciones por MCP al proyecto confirmado.
Documentar cualquier limitación del entorno.
Sin commits automáticos.

## Criterios de aceptación

- [x] Staff y admin activos pueden iniciar sesión con email y contraseña válidos.
- [x] Credenciales incorrectas no crean acceso ni revelan si el email existe.
- [x] Perfil ausente, pending o parent termina sin sesión local y con el aviso acordado.
- [x] Sin sesión no se entrega contenido protegido en HTML ni en respuestas de navegación.
- [x] Cookie falsificada o sesión inválida no permite entrar.
- [x] La guarda protege cada página y acción, aunque se omita el control del proxy.
- [x] El destino solicitado se recupera tras login y no permite redirecciones externas.
- [x] Abrir login con una cuenta autorizada lleva al destino válido o al feed.
- [x] `/activar-cuenta` redirige al login sin crear cuentas.
- [x] La sesión sobrevive a recargas y se comprueba su renovación real.
- [x] Un fallo de servicio bloquea contenido y permite reintentar sin borrar la sesión por ese motivo.
- [x] Nombre, inicial, rol y guardería pertenecen al usuario autenticado.
- [x] Un usuario no puede consultar perfiles o guarderías de terceros ni escribirlos.
- [x] Logout funciona en escritorio y móvil y evita volver a contenido privado mediante navegación.
- [x] Cambiar de usuario no conserva estado demostrativo de la cuenta anterior.
- [x] Login comunica carga y errores accesiblemente y evita envíos duplicados.
- [x] A 1440 × 900 y 375 × 812 los controles siguen siendo utilizables.
- [x] Los formularios y navegación existentes conservan su comportamiento tras autenticarse.
- [x] Build, generación de tipos, TypeScript y lint de archivos afectados pasan.
- [x] Las pruebas temporales no modifican usuarios reales y se limpian al terminar.
- [x] No se guardan credenciales ni tokens en archivos versionados, evidencias o logs.

### Evidencia de implementación

- `.playwright-mcp/spec-09-verification.md`: resultados, escenarios, límites y avisos.
- Migración de permisos aplicada por MCP y pruebas SQL con rollback.
- Navegador contra Supabase real: login, renovación, logout, roles, estados, identidad y limpieza entre cuentas.
- Pruebas HTTP simuladas de indisponibilidad con SDK, helpers y acciones reales.
- Estado `Aprobado` conservado para revisión humana; sin commits automáticos.

## Decisiones

- **Sí:** separar registro y aprovisionamiento para no mezclar permisos administrativos con login.
- **Sí:** staff y admin activos; la interfaz actual es de gestión.
- **Sí:** perfil y guardería propios mediante RLS, sin claves privilegiadas.
- **Sí:** proxy más comprobaciones en servidor, no protección solo visual.
- **Sí:** grupo privado con proveedores aislados para limpiar estado al salir.
- **Sí:** errores genéricos y cierre local de cuentas sin acceso.
- **Sí:** cuentas ficticias temporales para probar roles, estados y dos guarderías.
- **No:** tratar los datos demostrativos actuales como datos reales aislados por guardería.
- **No:** nuevas dependencias salvo necesidad justificada durante la implementación.

## Riesgos

- La caché o el prerenderizado pueden filtrar contenido si la comprobación ocurre demasiado tarde.
- Los redirects pueden perder cookies renovadas si no se copian correctamente.
- Confundir indisponibilidad con falta de permisos puede causar cierres de sesión injustificados.
- La autenticación no vuelve confidenciales los datos ficticios incluidos en bundles públicos.
- Una migración de permisos demasiado amplia puede abrir datos de terceros; las pruebas RLS deben verificarlo expresamente.

## Qué no incluye esta especificación

Registro administrativo, activación, recuperación, acceso de padres, gestión de usuarios y persistencia o aislamiento real de los datos demostrativos.
