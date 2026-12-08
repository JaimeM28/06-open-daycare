/* eslint-disable @typescript-eslint/no-require-imports -- Postman carga este subconjunto del contrato como CommonJS. */
const http = require("node:http");
let mode = "success";
let writes = 0;
let committed = 0;
const userId = "c1000000-0000-4000-8000-000000000001";
const daycareId = "c2000000-0000-4000-8000-000000000001";
const room = { id: "c3000000-0000-4000-8000-000000000001", daycare_id: daycareId, name: "Synthetic room", created_at: "2026-12-08T00:00:00Z" };
const child = {
  id: "c4000000-0000-4000-8000-000000000001", room_id: room.id, full_name: "Synthetic child",
  birth_date: "2020-02-29", enrolled_at: "2020-03-01", medical_notes: null, allergy_tags: ["milk"],
  photo_consent: false, status: "active", created_at: "2026-12-08T00:00:00Z", updated_at: "2026-12-08T00:00:00Z",
  rooms: { daycare_id: daycareId },
};

http.createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  response.setHeader("Content-Type", "application/json");
  if (path.startsWith("/__mode/")) {
    mode = path.split("/").pop(); writes = 0; committed = 0; response.end("{}"); return;
  }
  if (path === "/__stats") { response.end(JSON.stringify({ writes, committed })); return; }
  if (path === "/auth/v1/user") {
    response.end(JSON.stringify({ id: userId, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-12-08T00:00:00Z" }));
  } else if (path === "/rest/v1/users") {
    response.end(JSON.stringify([{ id: userId, daycare_id: daycareId, role: mode === "parent" ? "parent" : "staff", status: mode === "pending" ? "pending" : "active", full_name: "Synthetic staff" }]));
  } else if (path === "/rest/v1/daycares") {
    response.end(JSON.stringify([{ id: daycareId, name: "Synthetic daycare" }]));
  } else if (path === "/rest/v1/rooms") {
    response.end(JSON.stringify(mode === "missing-room" ? [] : [room]));
  } else if (path === "/rest/v1/children") {
    if (request.method === "POST") writes += 1;
    if (mode === "json-error") {
      response.statusCode = 503; response.end('{"code":"PGRST000","message":"Unavailable"}');
    } else if (mode === "html-error") {
      response.statusCode = 500; response.setHeader("Content-Type", "text/html"); response.end("<html>Unavailable</html>");
    } else if (mode === "timeout") {
      setTimeout(() => response.end("[]"), 7000);
    } else if (["deleted-room", "invalid-data", "forbidden"].includes(mode)) {
      response.statusCode = mode === "forbidden" ? 403 : 409;
      response.end(JSON.stringify({ code: { "deleted-room": "23503", "invalid-data": "23514", forbidden: "42501" }[mode], message: "Synthetic rejection" }));
    } else if (mode === "write-lost" && request.method === "POST") {
      committed += 1; request.socket.destroy();
    } else if (request.method === "POST") {
      committed += 1; response.statusCode = 201; response.end(JSON.stringify({ id: child.id }));
    } else {
      response.end(JSON.stringify([child]));
    }
  } else {
    response.statusCode = 501; response.end('{"error":"Outside the tested contract"}');
  }
}).listen(process.env.PORT || 4502);
