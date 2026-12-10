# SPEC 13 — Contrato HTTP de publicaciones

Contrato local derivado de `specs/13-persistent-posts.md` y de las rutas implementadas.
No hay documentación ni mocks publicados fuera del repositorio.

## Acceso y respuestas comunes

- Sesión SSR por cookies; perfil staff/admin activo. No se aceptan guardería, autor ni fecha como autoridad del cliente.
- Las escrituras exigen `Origin` igual al origen de `APP_URL`.
- Respuestas privadas con `Cache-Control: private, no-store`.
- Errores de rutas: `{ "error": "mensaje seguro", "uncertain": false }`.
- Un fallo de transporte o resultado incierto usa `uncertain: true`; no se debe repetir automáticamente una escritura.
- `400`: entrada o condición de negocio rechazada; `401`: falta sesión; `403`: permiso/origen rechazado; `404`: imagen no disponible; `408`: tiempo de recepción agotado; `413`: cuerpo demasiado grande; `503`: acceso/dependencia o resultado no confirmado.
- Las operaciones SQL internas no se confunden con el estado HTTP: sus rechazos se traducen en rutas antes de responder al navegador.

## Lecturas

### `GET /api/posts`

Primera página sin parámetros. Las siguientes envían `before` e `id` exactamente como los devuelve `nextCursor`.
No convertir la fecha a otra precisión ni reconstruirla con `Date.toISOString()`.

Respuesta: `{ "items": [...], "nextCursor": { "createdAt": "...", "id": "UUID" } | null }`.

Cada entrada contiene `id`, `type`, `text`, `createdAt`, `authorName`, `mode`, `recipients`, `photos` y `photosHidden`.
`photos` incluye únicamente `id` y `position`; no devuelve rutas de Storage ni URLs firmadas.
Máximo 20 entradas por página, por fecha e identificador descendentes.
El cursor utiliza la fecha original con su precisión completa.

### `GET /api/posts/recipients`

Respuesta: `{ "rooms": [{ "id", "name" }], "children": [{ "id", "name", "roomId", "photoConsent" }] }`.
Solo niños activos y salas de la guardería verificada; nombres de sala diferenciados según SPEC 10.
No incluye notas médicas, fechas de nacimiento ni otros datos del perfil.

### `GET /api/posts/photos/{id}`

Devuelve bytes de la imagen, no una redirección ni un enlace de descarga.
Comprueba permisos y consentimiento actual, también dentro de Storage.
Un ID antiguo no elude la retirada de consentimiento.
No usar esta ruta mediante un optimizador/CDN con caché compartida.
El bloqueo afecta a solicitudes nuevas, no a bytes previamente descargados.

## Publicación en tres fases

### `POST /api/posts`

Cuerpo JSON de hasta 50.000 bytes:

```json
{
  "id": "UUID estable de la operación",
  "payload": {
    "type": "activity",
    "text": "Texto obligatorio",
    "mode": "children",
    "roomId": null,
    "childIds": ["UUID del niño"],
    "photos": [{ "mimeType": "image/png", "sourceHash": "SHA-256 hexadecimal del archivo original" }]
  }
}
```

Para sala: `mode: "room"`, `roomId` obligatorio y `childIds: []`.
Para texto solo: `photos: []`.
Texto recortado, no vacío, de hasta 3.000 caracteres; hasta cinco descriptores de fotos.
Respuesta: `{ "id": "UUID", "uploads": [{ "id": "UUID", "position": 0 }], "published": false }`.
Repetir exactamente la misma operación preparada no crea slots adicionales.
Reutilizar su UUID con otros valores se rechaza.
No se crea todavía ninguna publicación visible.

### `POST /api/posts/operations/{id}/uploads/{uploadId}`

Cuerpo binario: un solo archivo original de hasta 5.000.000 bytes, sin multipart.
El cliente envía el MIME declarado; el servidor valida contenido y huella frente al descriptor reservado.
Decodificación completa de JPG/PNG/WebP con Sharp, máximo 40 megapíxeles y límite de evaluación de 10 segundos.
Recodifica sin metadatos privados; conserva formato y corrige orientación de imágenes estáticas.
Se rechaza también un resultado recodificado que exceda 5 MB.
Respuesta tras carga y verificación: `{ "ok": true }`.
Ninguna imagen se sube al seleccionarla en el formulario.

### `POST /api/posts/operations/{id}`

Cuerpo `{ "command": "publish" }`.
Vuelve a comprobar permisos, integrantes, estado, consentimiento y archivos confirmados.
Confirma una publicación, todos sus destinatarios y todas sus imágenes en una transacción.
Respuesta: `{ "published": true, "abandoned": false, "id": "UUID" }`.
Repetir la confirmación de esa operación devuelve la misma publicación, no otra.

Cuerpo alternativo `{ "command": "abort" }`.
Una operación pendiente se abandona y se intenta limpiar sus archivos.
Si ya estaba publicada, devuelve `published: true` y no elimina nada.
Si nunca llegó a prepararse, el abandono es idempotente.
Después de un resultado incierto, el usuario revisa primero el feed y confirma esta comprobación explícitamente.

## Frontera de almacenamiento

`POST_STORAGE_KEY` es una clave adicional de servidor de 32 bytes hexadecimales, distinta de las claves de invitaciones y de Supabase.
La base solo guarda su SHA-256 en una tabla privada.
El transporte de servidor añade `x-post-storage-key` a Storage y a la operación RPC; nunca lo devuelve al navegador.
Storage exige simultáneamente esa clave, sesión y permisos vigentes.
Sin la clave, un cliente con sesión tampoco puede subir archivos sin validar ni crear URLs firmadas directamente.
El cliente administrativo de invitaciones no se utiliza para el feed, cargas o lectura de fotografías.

Las operaciones administrativas `configure_post_storage_key` y `post_cleanup_candidates` están reservadas a `service_role` y solo se usan desde la herramienta administrativa, no desde la aplicación.

## Puesta en marcha y limpieza

1. Revisar y aplicar las dos migraciones de SPEC 13 en el proyecto expresamente autorizado; no repetir las previas.
2. Ejecutar `node scripts/post-storage-admin.cjs generate-key` para crear una clave nueva en `.env.local` sin imprimirla. No sobrescribe una clave existente.
3. Configurar la misma variable secreta en el entorno de servidor de destino.
4. Registrar su hash con `node --env-file=.env --env-file=.env.local scripts/post-storage-admin.cjs configure` desde el entorno administrativo autorizado.
5. Reiniciar/reconstruir el servidor usado para verificar y comprobar Auth, RPC, Storage y revocación con fixtures sintéticas.
6. Ejecutar periódicamente `node --env-file=.env --env-file=.env.local scripts/post-storage-admin.cjs cleanup` desde un entorno administrativo seguro; frecuencia recomendada: cada hora.

Actualización 2026-12-10: el usuario autorizó la activación real. Las migraciones y la configuración administrativa ya están aplicadas al proyecto conectado; consultar `spec-13-verification.md` para el historial definitivo y no repetirlas.
Los intentos incompletos vencen a las 24 horas. La limpieza marca primero abandono y luego elimina objetos exclusivamente de operaciones abandonadas.
La confirmación y el abandono serializan su acceso al registro; una operación publicada no puede pasar a abandonada.
Los slots se conservan para volver a limpiar cargas tardías o respuestas perdidas. Repetir la limpieza es seguro.
No eliminar filas de `storage.objects` mediante SQL para compensar archivos; usar la API de Storage.
No rotar la clave mientras existan intentos pendientes no vencidos; la configuración administrativa lo impide.

## Evidencia y simulación

- SQL: `supabase/tests/posts.test.sql` y `post-operations.test.sql`.
- Decodificación real: `.playwright-mcp/spec-13-images-check.cjs`.
- Navegador: `.playwright-mcp/spec-13-browser-check.js` y `spec-13-browser-errors.js`.
- Simulación local: `.playwright-mcp/spec-13-posts.sim.yaml`; subconjunto del contrato de Supabase, construido desde las llamadas de la aplicación y la documentación, no un mock oficial del proveedor.
- La simulación usa HTTP nativo para preservar bytes binarios; los métodos no modelados responden `501`.
- No publicar este simulador ni confundir sus credenciales ficticias con cuentas reales.
- La evidencia local y simulada no sustituye la prueba integrada sobre un stack real de Supabase ni las carreras entre conexiones de Postgres independientes.
