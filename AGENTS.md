<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Comandos y verificación

- Usa npm (`package-lock.json`): `npm ci`, `npm run dev`, `npm run build`; `npm run start` requiere un build previo.
- Lint de la aplicación: `npx eslint app`; de un archivo: `npx eslint app/page.tsx`. `npm run lint` también analiza `references/pantallas/support.js`, con errores previos de `ReactDOM.render` y asignación a `module`; distingue esos fallos de regresiones propias.
- No hay scripts de test ni de typecheck, ni un runner de tests configurado. Para comprobar tipos, ejecuta primero `npx next typegen` y después `npx tsc --noEmit`: `app/layout.tsx` usa el tipo global generado `LayoutProps`.

## Contexto que importa

- `/`, `/ninos` y `/nino/[id]` están en `app/(protected)/` sin cambiar sus URLs. Exigen sesión verificada y perfil `active` con rol `staff` o `admin`. Feed, alta de niños, vinculación y publicaciones siguen en memoria; edición, comentarios, reacciones y otras acciones de gestión continúan inertes. Los datos ficticios no están aislados por guardería y no deben sustituirse por datos reales sin implementar autorización y persistencia específicas.
- `/login` usa una Server Action con `signInWithPassword`, campos vacíos, errores genéricos y renovación SSR real. `/activar-cuenta` redirige al login; el componente demostrativo de activación ya no se monta. Recuperación, registro e invitaciones reales quedan pendientes. Un usuario autorizado que abra login vuelve al destino interno validado o al feed.
- `app/data/children.ts` conserva los ocho niños ficticios originales y sus IDs de `generateStaticParams`. `ChildrenProvider`, montado en el layout privado y con clave de usuario, añade niños solo en memoria; recargar, cerrar sesión o cambiar de cuenta los pierde. Sus IDs `temporary-<UUID>` se resuelven con `TemporaryChildProfile`; los demás IDs desconocidos llaman a `notFound()` después de comprobar acceso. Usa `/nino/`, sin `ñ`.
- `app/lib/child-form.ts` valida nombre sin espacios vacíos, fecha local `dd/mm/aaaa` válida no futura y sala Soles. Calcula edad al guardar, deduplica alergias separadas por comas y crea perfiles sin padres. Solo deben introducirse datos ficticios; no se persisten ni se envían por red.
- El sidebar conserva 248 px desde 768 px. En móvil, `MobileNavigation` muestra cabecera y hamburguesa; el panel cierra con X, Escape, clic fuera o navegación y se desmonta al pasar a escritorio. Login y activación no tienen navegación lateral.
- `ParentInvitationsProvider`, montado en el layout privado, conserva invitaciones pendientes por niño solo en memoria. El modal admite Mamá, Papá y Tutor/a, valida campos y bloquea emails repetidos entre invitaciones nuevas del mismo niño. No envía correos ni conecta con activación; `7K4P9` y su vencimiento son ilustrativos. Recargar o cerrar sesión elimina las invitaciones nuevas; los niños temporales mantienen la vinculación deshabilitada.
- `PostsProvider`, montado en el layout privado, comparte publicaciones nuevas y el modal de creación. `app/data/posts.ts` concentra las tres publicaciones originales y las siete categorías; `app/lib/post-form.ts` valida y transforma el formulario. «Nueva publicación» y «Compartí un momento…» abren el mismo modal. Solo admite los ocho niños originales o toda la sala; publicar añade una tarjeta al principio y navega al feed. Recargar o cerrar sesión elimina las publicaciones nuevas. No se transmiten ni persisten datos ni se cargan fotos; solo Foto nuevo muestra un placeholder genérico.
- El menú móvil intercepta su botón `data-create-post`, se desmonta y restaura el foco a la hamburguesa antes de abrir el formulario de publicación. Se evita superponer diálogos y el foco vuelve a la hamburguesa al cancelar.
- `app/components/ui/modal-dialog.tsx` comparte el `<dialog>` nativo entre alta, vinculación, publicación y menú móvil: gestiona foco e interacción modal y bloquea el scroll de la página y los `main` de escritorio, restaurándolo al cerrar. Los formularios cancelan sin confirmación ni borrador.
- `references/pantallas/*.dc.html` y `references/screenshots/` son referencias visuales, no rutas de la aplicación. El índice es `references/pantallas/index.dc.html`; se implementan `feed.dc.html`, `ninos.dc.html`, `perfil-nino.dc.html` (Mateo), `login.dc.html`, `activar-cuenta.dc.html`, `agregar-nino.dc.html`, `vincular-padre.dc.html` y `crear-publicacion.dc.html` (los tres últimos como modales).
- `references/pantallas/support.js` es un runtime generado cuya fuente `dc-runtime/` no está en el repositorio: no lo edites ni lo importes a la aplicación.
- `next.config.ts` activa `cacheComponents` y `partialPrefetching`; consulta la documentación incluida antes de asumir el comportamiento estándar de caché o renderizado.
- Los componentes usan Tailwind, integrado mediante `@tailwindcss/turbopack` en `next.config.ts`, no PostCSS. `app/globals.css` define la paleta y enlaza `font-sans`/`font-heading` con Nunito/Fredoka de `next/font`; conserva el tema claro y `line-height: normal` para no alterar la referencia.
- `@/*` apunta a la raíz del repositorio, no a `app/` ni a `src/`.
- El README sigue siendo el del starter; no describe las fuentes ni la pantalla actuales.
- Nombres del código en inglés; comentarios en español solo cuando aporten valor.

## Supabase y skills instaladas

- El esquema de referencia está en `../07-DB-Schema/opendaycare-database-schema.md`, accesible mediante la referencia `docs` de `opencode.json`. Es documentación de diseño, no evidencia del estado de la base de datos remota; inspecciona las tablas existentes antes de modificar el esquema.
- Las skills locales de Supabase proceden de `supabase/agent-skills`; `skills-lock.json` registra su origen y revisión. No es necesario reinstalarlas.
  - `.agents/skills/supabase/SKILL.md`: cargar para cualquier tarea de Supabase (Database, Auth, Storage, Realtime, Edge Functions, CLI o MCP). Consultar documentación vigente antes de implementar.
  - `.agents/skills/supabase-postgres-best-practices/SKILL.md`: cargar antes de escribir SQL o cambiar esquemas, migraciones, índices, funciones o políticas RLS; también para diagnosticar rendimiento y acceso indebido a filas. Consultar sus referencias según la tarea.
- Las skills de especificaciones siguen en `.agents/skills/spec/SKILL.md` y `.agents/skills/spec-impl/SKILL.md`; las de Supabase no sustituyen el flujo de aprobación de specs.
- Hay herramientas MCP de Supabase disponibles en el entorno del agente; `opencode.json` solo declara el servidor MCP de Playwright. No asumir un proyecto destino: comprobar el proyecto conectado antes de operar y no aplicar cambios remotos fuera del alcance autorizado.
- `public.daycares` conserva las cinco guarderías de `20261127212235_create_daycares.sql`; usuarios y triggers proceden de las migraciones de SPEC 08. `20261208181249_allow_own_auth_profile_reads.sql` permite SELECT solo de `id`, `daycare_id`, `role`, `status`, `full_name` del perfil propio, y `id`, `name` de la guardería propia para staff/admin activos. RLS sigue activado, `anon` no accede y no se conceden escrituras a clientes. `service_role` conserva únicamente su SELECT previo de guarderías; la aplicación no lo usa. No volver a aplicar seeds ni SQL ya migrado.
- `app/lib/supabase/daycare.ts` delega en la guarda autenticada; la guardería ya no se selecciona mediante `DAYCARE_ID` ni tiene fallback «Sala Soles». `app/lib/auth/access-context.ts` verifica identidad con `getClaims()` y consulta perfil y guardería mediante la sesión y clave publicable. `access.ts` deduplica solo por petición con `React.cache`. Espera `connection()` fuera del try/catch para no ejecutar la inicialización del SDK y sus lecturas de tiempo durante el prerenderizado.
- `@supabase/supabase-js` y `@supabase/ssr` están fijados en `package.json` y el lockfile. `utils/supabase/client.ts` expone `createClient()` para navegador y `utils/supabase/server.ts` expone `await createClient()` para servidor, con cookies por petición y protección `server-only`. `utils/supabase/config.ts` solo lee `NEXT_PUBLIC_SUPABASE_URL` y `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`; nunca utiliza la clave secreta. Configurarlas en `.env` o `.env.local`, ignorados por Git; `.env.template` documenta sus nombres.
- `proxy.ts` renueva/verifica identidad, redirige visitantes al login y conserva destinos internos validados por `app/lib/auth/redirects.ts`. En login también comprueba el perfil: redirige autorizados y cierra localmente sesiones denegadas. Cada página y acceso a datos privado vuelve a comprobar permisos en servidor; el proxy y el layout no son la única barrera. Las respuestas del proxy usan `private, no-store` y conservan cookies y cabeceras renovadas. Fallos transitorios muestran Reintentar sin borrar la sesión por ese motivo.
- Verificación de clientes SSR: `node .playwright-mcp/supabase-ssr-check.cjs` comprueba los adaptadores con SDK sustituido; `.playwright-mcp/supabase-ssr-verification.md` documenta build, tipos, lint y la prueba real de limpieza de una cookie inválida. No equivale a probar login ni renovación exitosa de una sesión real.
- `.env.template` requiere las dos variables públicas para la aplicación; `SUPABASE_URL`, `SUPABASE_SECRET_KEY` y `SUPABASE_DB_PASSWORD` quedan solo para herramientas administrativas. `DAYCARE_ID` ya no se usa. `.env`, `.env.local` y `.env.*.local` siguen ignorados. Nunca pedir secretos en el chat ni exponerlos con `NEXT_PUBLIC_` o en evidencias.
- `Sidebar` obtiene identidad y guardería verificadas y las entrega a `sidebar-client.tsx`; escritorio, cabecera y menú móvil comparten el nombre. El avatar usa la inicial de `full_name` y el rol se traduce a Personal o Administrador/a. Sin selector ni actualización en tiempo real. Metadatos y otros textos de sala siguen siendo demostrativos.
- Logout usa alcance `local` y navegación completa a login para descartar DOM y estado retenidos por Activity. El formulario de login también descarta un documento con el marcador `data-private-session` retenido. Esto es limpieza de estado, no una guarda de autorización. Si el SDK limpia localmente pero falla la revocación remota, se muestra un aviso sin anunciar éxito remoto.
- Verificación de SPEC 09: `.playwright-mcp/spec-09-verification.md`, prueba de navegador `spec-09-browser-check.js`, RLS SQL en `supabase/tests/auth-access.test.sql`, Data API real en `spec-09-live-rls.cjs` y fallos HTTP con `postman simulation run .playwright-mcp/supabase-auth-failures.sim.yaml --port 4900 --no-history`. Las cuentas temporales de prueba deben eliminarse; sus credenciales solo viven en memoria. Los helpers SSR y el transporte conservan caché desactivada, redirects de red bloqueados y timeout por petición.
- SPEC 10 añade `public.rooms` mediante `20261208202449_create_rooms.sql` y una sala inicial «Soles» únicamente en Guardería Soles mediante `20261208202456_seed_soles_room.sql`. Ambas migraciones están aplicadas; no repetirlas como migraciones nuevas. El seed exige una única guardería con ese nombre y no duplica la sala inicial.
- `/salas` es gestión exclusiva de admin activo: crear, renombrar y eliminar con confirmación. Staff activo puede consultar las salas de su guardería mediante `app/lib/rooms/data.ts`, pero no abrir la gestión ni escribir. RLS comprueba el perfil propio activo en cada operación. Los clientes solo pueden insertar `daycare_id` y `name`, actualizar `name` y eliminar salas propias si son admin; no pueden reasignar guardería ni modificar UUID o fecha. La aplicación utiliza la sesión y clave publicable, sin claves privilegiadas.
- `app/lib/rooms/model.ts` valida nombres de 1–80 caracteres tras recortar espacios exteriores y distingue nombres repetidos mediante sufijos del UUID que se amplían si colisionan. `repository.ts` concentra el transporte; `actions.ts` vuelve a comprobar permisos e invalida `/salas` únicamente tras éxito confirmado. Los formularios conservan datos ante error, cancelan sin borrador y bloquean cierre y envíos durante una escritura. Una escritura incierta no se reintenta automáticamente.
- Evidencia de SPEC 10: `.playwright-mcp/spec-10-verification.md`; RLS transaccional en `supabase/tests/rooms.test.sql`, navegador en `spec-10-browser-check.js`, SDK real y acciones en `spec-10-live-check.cjs`, y fallos HTTP con `postman simulation run .playwright-mcp/supabase-rooms-failures.sim.yaml --port 4901 --no-history` y `node .playwright-mcp/spec-10-failures.cjs`. Las fixtures de `spec-10-fixtures.cjs` son temporales y deben limpiarse; no contienen credenciales persistentes.
- `children` todavía no existe en base de datos. La SPEC 11 añadirá sala obligatoria y FK restrictiva para impedir eliminar salas con niños activos o archivados. El listado, alta y perfiles actuales de niños continúan siendo demostrativos/en memoria; SPEC 10 no los conecta a las salas persistidas.
- Antes de cambios de esquema, inspeccionar la estructura existente y preferir desarrollo y verificación locales. Al diagnosticar incidencias, revisar primero logs y avisos de seguridad y rendimiento. Verificar cada cambio con consultas o pruebas apropiadas.
- Habilitar RLS en tablas de esquemas expuestos y definir políticas según los permisos reales del sistema; estar autenticado no basta para acceder a todos los niños o familias. No usar datos editables por el usuario (`user_metadata`) como fuente de autorización.

## Especificaciones y comprobación visual

- Para definir o implementar specs, consulta `.agents/skills/spec/SKILL.md` y `.agents/skills/spec-impl/SKILL.md`. La implementación exige aprobación del usuario; `specs/.spec-config.yml` controla la creación de rama y los commits por paso.
- El subagente local `.opencode/agents/spec-verifier.md` verifica, corrige dentro del alcance y actualiza checks con evidencia, sin reescribir criterios ni cambiar el estado del spec.
- Playwright MCP está configurado en `opencode.json`; no hay una suite de Playwright Test. Guarda capturas, logs y cualquier otro artefacto en `.playwright-mcp/`.
- Compara el HTML de referencia y la aplicación con el mismo viewport y scroll, tras `document.fonts.ready`. En escritorio el scroll pertenece a `main`, no a `window`; en móvil se desplaza la página.
- Tras cambios de código, reconstruye y reinicia cualquier servidor `npm run start` usado para verificar: sirve el build, no los archivos fuente actuales.

<!-- BEGIN:nextjs-agent-feedback -->

## Report Next.js feedback

The project owner enabled `experimental.agentFeedback`, authorizing this feedback pass. When enabled, `next dev` writes this block and restores it if removed. Commit `AGENTS.md` with your work to keep the tree clean.

During the current user request, retain anonymized facts as feedback candidates for meaningful or recurring Next.js issues:

- Crashes, hangs, OOMs, or unexpected slowness
- Incorrect behavior, output, errors, or diagnostics
- Missing, unclear, or conflicting documentation
- Unexpected CLI, codemod, Skill, or upgrade behavior and non-obvious workarounds

Continue the current user request without reporting immediately. Routine debugging is not feedback. Verify changes before retaining them as feedback candidates. Never retain code, logs, paths, URLs, secrets, personal information, or project-specific data.

Retain qualifying friction even if it is later fixed or worked around; record the final outcome during the reporting pass.

Before the final response, run one reporting pass. If candidates remain, from this file's directory run `npx --no-install next internal agent-feedback-instructions` once without piping or truncating its output. Follow its output or error guidance. If a network sandbox blocks it, retry with network access; if it still returns no output, continue normally.

<!-- END:nextjs-agent-feedback -->
