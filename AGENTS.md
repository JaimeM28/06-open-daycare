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

- `/` implementa el feed y permite crear publicaciones en memoria; `/ninos` lista niños, filtra por nombre y permite agregarlos mediante un modal; `/nino/[id]` muestra sus perfiles y permite vincular familiares a los ocho niños originales. Feed, Niños, las tarjetas y «Volver a Niños» navegan; edición, comentarios, reacciones y el resto de las acciones de gestión siguen inertes. Solo el nombre de la guardería se consulta en Supabase; no hay autenticación real ni persistencia de los formularios.
- `/login` y `/activar-cuenta` son demos navegables sin selector de rol ni sesión real. Usan validación nativa y envían al feed `/` sin transmitir ni persistir credenciales. El consentimiento de fotos es opcional y no se guarda; recuperación de contraseña permanece inerte. Ambas rutas omiten el sidebar y reutilizan `app/components/auth/`.
- `app/data/children.ts` conserva los ocho niños ficticios originales y sus IDs prerenderizados con `generateStaticParams`. `ChildrenProvider`, montado en el layout raíz, añade niños solo en memoria durante la navegación; recargar o abrir otra pestaña los pierde. Sus IDs `temporary-<UUID>` se resuelven con `TemporaryChildProfile` y muestran no encontrado si ya no existen; el resto de IDs desconocidos llama a `notFound()` en servidor. Usa `/nino/`, sin `ñ`.
- `app/lib/child-form.ts` valida nombre sin espacios vacíos, fecha local `dd/mm/aaaa` válida no futura y sala Soles. Calcula edad al guardar, deduplica alergias separadas por comas y crea perfiles sin padres. Solo deben introducirse datos ficticios; no se persisten ni se envían por red.
- El sidebar conserva 248 px desde 768 px. En móvil, `MobileNavigation` muestra cabecera y hamburguesa; el panel cierra con X, Escape, clic fuera o navegación y se desmonta al pasar a escritorio. Login y activación no tienen navegación lateral.
- `ParentInvitationsProvider`, montado en el layout raíz, conserva invitaciones pendientes por niño solo en memoria. El modal de vinculación admite Mamá, Papá y Tutor/a, valida campos y bloquea emails repetidos entre invitaciones nuevas del mismo niño. No envía correos ni conecta con activación; `7K4P9` y su vencimiento son ilustrativos. Recargar elimina las invitaciones nuevas y los niños temporales mantienen la vinculación deshabilitada.
- `PostsProvider`, montado en el layout raíz, comparte publicaciones nuevas y el modal de creación. `app/data/posts.ts` concentra las tres publicaciones originales, `FeedPost` y las siete categorías; `app/lib/post-form.ts` valida y transforma el formulario. «Nueva publicación» y «Compartí un momento…» abren el mismo modal. Solo admite los ocho niños originales o toda la sala, con descripción obligatoria; publicar añade una tarjeta al principio y navega al feed. Recargar elimina las publicaciones nuevas. No se transmiten ni persisten datos ni se cargan fotos; solo el tipo Foto nuevo muestra un placeholder genérico.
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
- `public.daycares` contiene cinco guarderías ficticias; `supabase/migrations/20261127212235_create_daycares.sql` coincide con la versión aplicada por MCP. Tiene UUID automático, nombre obligatorio no vacío y `created_at` automático. RLS está activado sin políticas para clientes; se revocan sus permisos y `service_role` solo recibe `SELECT`. Los despliegues deben respetar el historial de migraciones: no ejecutar el seed independientemente ni volver a aplicar el SQL como otra migración.
- `supabase/migrations/20261203205057_create_users.sql` crea `public.users`, `user_role` (`staff`, `parent`, `admin`) y `user_status` (`pending`, `active`), aplicada por MCP con la misma versión. Cada perfil comparte UUID con `auth.users` y pertenece obligatoriamente a una guardería; borrar Auth elimina el perfil y borrar una guardería con usuarios queda bloqueado. RLS no tiene políticas y se revocan permisos a `PUBLIC`, `anon`, `authenticated` y `service_role`.
- El trigger de alta usa `private.create_user_profile()` (`SECURITY DEFINER`, `search_path` vacío y ejecución directa revocada). Requiere `role` y `daycare_id` como strings en `raw_app_meta_data`, asignados por administración confiable, y `full_name` como string no vacío en `raw_user_meta_data`. Recorta espacios exteriores del nombre. Datos incompletos o inválidos abortan el alta completa; el signup público sin aprovisionamiento administrativo no funciona deliberadamente. No tomar rol, guardería ni estado de metadatos editables. El perfil comienza `active`, sin avatar y con ambas preferencias activadas.
- `20261203210054_defer_user_profile_creation.sql` corrige el alta con un constraint trigger `DEFERRABLE INITIALLY DEFERRED`: relee la fila actual de Auth al commit porque la API administrativa asigna `app_metadata` después del INSERT. No crea perfiles de cuentas eliminadas en la misma transacción. En pruebas SQL, usar `SET CONSTRAINTS auth.on_auth_user_created IMMEDIATE` para forzar la validación antes del rollback. Las altas válidas e inválidas también se comprobaron contra la API administrativa real, no solo mediante INSERT directo.
- No hay sincronización posterior de metadatos, backfill ni usuarios iniciales. `private.set_user_updated_at()` actualiza el timestamp con `clock_timestamp()` en cada UPDATE. `supabase/tests/users.test.sql` verifica esquema, metadatos, permisos, relaciones y triggers dentro de una transacción con rollback; no requiere pgTAP. Ejecutar todo el archivo en una misma conexión administrativa. La verificación de SPEC 08 se documenta en `.playwright-mcp/spec-08-verification.md`; Docker no estaba disponible y se verificó remotamente sin dejar datos ficticios.
- `app/lib/supabase/daycare.ts`, protegido con `server-only`, usa `fetch` nativo contra la Data API. No hay SDK de Supabase ni nuevas dependencias. Solo selecciona `name` por `DAYCARE_ID`, con límite de una fila, sin caché persistente, sin redirecciones y con timeout de cinco segundos. La clave secreta se envía en el header `apikey`, no como Bearer JWT.
- `.env.template` documenta `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `DAYCARE_ID` y la contraseña administrativa `SUPABASE_DB_PASSWORD`. Las tres primeras configuran la lectura; la contraseña de base de datos no la sustituye. Configurar la clave secreta localmente desde el panel del proyecto, nunca solicitar que se pegue en el chat. `.env`, `.env.local` y `.env.*.local` están ignorados. Mantener secretos fuera del repositorio, logs y respuestas; nunca exponerlos con `NEXT_PUBLIC_` ni en código cliente.
- `app/components/feed/sidebar.tsx` conserva la interfaz `Sidebar` y compone el componente cliente `sidebar-client.tsx`. Solo el nombre usa `Suspense` y `connection()` para resolverse en cada nueva petición sin desmontar el menú mientras carga. Escritorio, cabecera móvil y panel comparten el nombre; falta de configuración, UUID inválido, fila ausente, respuesta inválida o error conservan «Sala Soles». El nombre mostrado es público aunque la tabla no sea accesible directamente. No hay selector ni actualización en tiempo real.
- `app/page.tsx` es servidor y `app/components/feed/feed-content.tsx` conserva la interacción del feed en cliente. Las publicaciones siguen en memoria. Login y activación no montan el sidebar ni consultan Supabase; tampoco se modifican metadatos ni los demás textos de sala.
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
