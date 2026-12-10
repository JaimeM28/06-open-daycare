const http = require("node:http");
const { randomUUID } = require("node:crypto");
const userId = "f1000000-0000-4000-8000-000000000001";
const daycareId = "f2000000-0000-4000-8000-000000000001";
const roomId = "f3000000-0000-4000-8000-000000000001";
const childId = "f4000000-0000-4000-8000-000000000001";
let mode = "success";
let writes = 0;
let uploads = 0;
let posts = [];
const operations = new Map();
const objects = new Map();
const profile = () => ({ id: userId, daycare_id: daycareId, role: mode === "parent" ? "parent" : "staff", status: mode === "pending" ? "pending" : "active", full_name: "SPEC13 Personal ficticio" });
const user = () => ({ id: userId, aud: "authenticated", role: "authenticated", email: "spec13@example.invalid", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-01-01T00:00:00Z" });
const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
const token = () => `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, aud: "authenticated", role: "authenticated", exp: Math.floor(Date.now() / 1000) + 3600 })}.synthetic-signature`;
const json = (response, value, status = 200) => { response.statusCode = status; response.setHeader("Content-Type", "application/json"); response.end(JSON.stringify(value)); };

async function handle(request, response) {
  const url = new URL(request.url, "http://localhost");
  const path = url.pathname;
  if (path.startsWith("/__mode/")) { mode = path.split("/").pop(); return json(response, {}); }
  if (path === "/__reset") { mode = "success"; writes = 0; uploads = 0; posts = []; operations.clear(); objects.clear(); return json(response, {}); }
  if (path === "/__stats") return json(response, { writes, uploads, posts: posts.length, objects: objects.size });
  const chunks = [];
  if (request.body === undefined) for await (const chunk of request) chunks.push(chunk);
  const bytes = request.body === undefined ? Buffer.concat(chunks) : Buffer.isBuffer(request.body) ? request.body :
    typeof request.body === "string" ? Buffer.from(request.body) : Buffer.from(request.body?.data ?? []);
  const body = request.headers["content-type"]?.includes("application/json") ?
    (request.body && typeof request.body === "object" && !Buffer.isBuffer(request.body) ? request.body : bytes.length ? JSON.parse(bytes) : {}) : {};
  if (path === "/auth/v1/token") return json(response, { access_token: token(), token_type: "bearer", expires_in: 3600, refresh_token: "synthetic-refresh", user: user() });
  if (path === "/auth/v1/user") return json(response, user());
  if (path === "/auth/v1/logout") return json(response, {});
  if (path === "/rest/v1/users") return json(response, [profile()]);
  if (path === "/rest/v1/daycares") return json(response, [{ id: daycareId, name: "SPEC13 Guardería ficticia" }]);
  if (path === "/rest/v1/rooms") return json(response, [{ id: roomId, daycare_id: daycareId, name: "Sala de prueba", created_at: "2026-01-01T00:00:00Z" }]);
  if (path === "/rest/v1/children") return json(response, mode === "empty" ? [] : [{ id: childId, room_id: roomId, full_name: "Niño ficticio", photo_consent: mode !== "consent", rooms: { daycare_id: daycareId } }]);
  if (path === "/rest/v1/rpc/post_feed") {
    if (mode === "json-error") return json(response, { message: "Synthetic failure" }, 503);
    if (mode === "html-error") { response.statusCode = 500; response.setHeader("Content-Type", "text/html"); response.end("<html>Unavailable</html>"); return; }
    if (mode === "timeout") { setTimeout(() => json(response, { items: [], nextCursor: null }), 7000); return; }
    const ordered = [...posts].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
      .filter((post) => !body.p_before || post.createdAt < body.p_before || (post.createdAt === body.p_before && post.id < body.p_before_id));
    const items = ordered.slice(0, 20).map((post) => mode === "consent" && post.photos.length ? { ...post, photos: [], photosHidden: true } : post);
    const last = items.at(-1);
    return json(response, { items, nextCursor: ordered.length > 20 ? { id: last.id, createdAt: last.createdAt } : null });
  }
  if (path === "/rest/v1/rpc/post_command") {
    const { p_command: command, p_id: id, p_payload: payload } = body;
    if (command === "cleanup") return json(response, { ok: true, paths: [...operations.values()].filter((operation) => operation.abandoned).flatMap((operation) => operation.uploads.map((upload) => upload.path)) });
    let operation = operations.get(id);
    if (command === "prepare") {
      if (mode === "json-error") return json(response, { message: "Synthetic rejection" }, 503);
      if (operation && JSON.stringify(operation.payload) !== JSON.stringify(payload)) return json(response, { ok: false, code: "invalid" });
      if (!operation) {
        operation = { payload, uploads: payload.photos.map((photo, position) => ({ id: randomUUID(), position, path: `${daycareId}/${id}/${randomUUID()}.${photo.mimeType === "image/png" ? "png" : photo.mimeType === "image/webp" ? "webp" : "jpg"}`, ...photo, verified: false })) };
        operations.set(id, operation);
      }
      return json(response, { ok: true, id, published: operation.published ?? false, uploads: operation.uploads.map(({ id, position }) => ({ id, position })) });
    }
    if (!operation) return json(response, { ok: false, code: "invalid" });
    if (operation.published) return json(response, { ok: true, published: true, id });
    if (command === "abort") { operation.abandoned = true; return json(response, { ok: true, abandoned: true }); }
    if (operation.abandoned) return json(response, { ok: false, code: "closed" });
    if (command === "upload" || command === "verify") {
      const upload = operation.uploads.find((upload) => upload.id === payload.uploadId);
      if (!upload) return json(response, { ok: false, code: "invalid" });
      if (command === "verify") { upload.verified = true; return json(response, { ok: true }); }
      return json(response, { ok: true, ...upload });
    }
    if (command === "publish") {
      writes += 1;
      if (mode === "consent" && operation.uploads.length) return json(response, { ok: false, code: "consent" });
      if (operation.uploads.some((upload) => !upload.verified)) return json(response, { ok: false, code: "upload" });
      operation.published = true;
      posts.push({ id, type: operation.payload.type, text: operation.payload.text, createdAt: new Date().toISOString(), authorName: profile().full_name,
        mode: operation.payload.mode, recipients: ["Niño ficticio"], photos: operation.uploads.map(({ id, position }) => ({ id, position })), photosHidden: false });
      if (mode === "lost") { request.socket.destroy(); return; }
      return json(response, { ok: true, published: true, id });
    }
  }
  if (path === "/rest/v1/post_photos") {
    const id = url.searchParams.get("id")?.replace(/^eq\./, "");
    const operation = [...operations.values()].find((operation) => operation.published && operation.uploads.some((upload) => upload.id === id));
    const upload = operation?.uploads.find((upload) => upload.id === id);
    return json(response, upload && mode !== "consent" ? [{ storage_path: upload.path, mime_type: upload.mimeType }] : []);
  }
  if (path.startsWith("/storage/v1/object/")) {
    if (request.headers["x-post-storage-key"] !== "f".repeat(64)) return json(response, { message: "Access denied" }, 403);
    if (request.method === "DELETE") {
      for (const prefix of body.prefixes ?? []) objects.delete(prefix);
      return json(response, (body.prefixes ?? []).map((name) => ({ name })));
    }
    const filePath = path.replace(/^\/storage\/v1\/object\/(authenticated\/)?post-photos\//, "");
    if (request.method === "POST") {
      uploads += 1;
      if (mode === "upload-error") return json(response, { message: "Storage unavailable" }, 500);
      if (objects.has(filePath)) return json(response, { message: "Already exists" }, 409);
      objects.set(filePath, { bytes, type: request.headers["content-type"] });
      return json(response, { Id: randomUUID(), Key: `post-photos/${filePath}` });
    }
    const object = objects.get(filePath);
    if (!object || mode === "consent") return json(response, { message: "Not found" }, 404);
    response.setHeader("Content-Type", object.type); response.end(object.bytes); return;
  }
  return json(response, { error: "Outside the tested contract" }, 501);
}

http.createServer((request, response) => { handle(request, response).catch(() => json(response, { error: "Synthetic mock failure" }, 500)); }).listen(process.env.PORT || 4504);
