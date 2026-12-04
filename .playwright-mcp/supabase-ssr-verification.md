# Configuración de clientes Supabase SSR

Fecha: 2026-12-04.

## Cambios

- Dependencias fijadas: `@supabase/supabase-js` 2.120.0 y `@supabase/ssr` 0.12.7.
- `.env.local` ignorado por Git, con URL y clave publicable contrastadas con el proyecto MCP. No se modificaron las credenciales privadas existentes.
- Nombres de las dos variables públicas añadidos a `.env.template` sin valores.
- Clientes de navegador y servidor en `utils/supabase/`; configuración pública centralizada sin fallback a claves privilegiadas.
- El helper de servidor se usa con `await createClient()` y obtiene las cookies internamente.
- `proxy.ts`, según la convención vigente de Next.js, renueva sesiones mediante `getClaims()` sin proteger rutas ni añadir redirecciones.
- `setAll` propaga cookies a petición y respuesta, junto con las cabeceras ant caché. Varias escrituras conservan las cookies y cabeceras anteriores.
- No se modificaron páginas, formularios, esquemas, políticas ni cuentas remotas. No se creó una tabla `todos` ni se sustituyó el feed.
- Las skills de Supabase ya estaban instaladas; no se reinstalaron.

## Verificación

- `npm run build`: correcto; el build reconoce el Proxy.
- `npx next typegen` y después `npx tsc --noEmit`: correctos.
- `npx eslint app utils/supabase proxy.ts`: correcto.
- `node .playwright-mcp/supabase-ssr-check.cjs`: correcto. Comprueba configuración, uso de clave publicable, propagación de cookies y opciones, cabeceras ant caché tras varias escrituras, aislamiento entre peticiones, ausencia de redirecciones y adaptación de cookies del servidor.
- El script usa adaptadores de SDK sustituidos y clases reales `NextRequest`/`NextResponse`; no demuestra un refresh exitoso de una cuenta real.
- Smoke HTTP sobre un build de producción en puerto 3220: `/`, `/ninos`, `/nino/mateo-fernandez`, `/login` y `/activar-cuenta` responden 200 sin redirecciones ni cookies de sesión para visitantes.
- Las rutas con navegación mantienen «Guardería Soles». Login y activación mantienen su presentación sin ese nombre.
- Petición real a `/login` con una cookie de sesión ficticia expirada y refresh token inválido: HTTP 200, cookie eliminada con `Max-Age=0` y respuesta con `Cache-Control` que incluye `no-store`.
- `.env.local` permanece ignorado por Git.

## Límites y avisos

- Login y activación siguen siendo demos, sin envío de credenciales a Auth.
- Los helpers no cambian los permisos existentes de las tablas.
- No se repitieron pruebas visuales exhaustivas ni se probó un refresh exitoso de una sesión real.
- `npm audit` reporta ocho vulnerabilidades: siete moderadas y una crítica transitiva en `cross-spawn`. No se aplicó `npm audit fix` ni se actualizaron dependencias ajenas a la solicitud.
- Sin commits automáticos.
