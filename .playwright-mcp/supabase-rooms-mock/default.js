/* eslint-disable @typescript-eslint/no-require-imports -- Postman carga el handler como CommonJS. */
const http = require("node:http");
let mode = "success";
const userId = "b1000000-0000-4000-8000-000000000001";
const daycareId = "b2000000-0000-4000-8000-000000000001";
const room = { id: "b3000000-0000-4000-8000-000000000001", daycare_id: daycareId, name: "Simulated room", created_at: "2026-12-08T00:00:00Z" };

http.createServer((request, response) => {
  const path = new URL(request.url, "http://localhost").pathname;
  response.setHeader("Content-Type", "application/json");
  if (path.startsWith("/__mode/")) { mode = path.split("/").pop(); response.end("{}"); return; }
  if (path === "/auth/v1/user") {
    response.end(JSON.stringify({ id: userId, aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, identities: [], created_at: "2026-12-08T00:00:00Z" }));
  } else if (path === "/rest/v1/users") {
    response.end(JSON.stringify([{ id: userId, daycare_id: daycareId, role: mode === "staff" ? "staff" : "admin", status: mode === "pending" ? "pending" : "active", full_name: "Simulated admin" }]));
  } else if (path === "/rest/v1/daycares") {
    response.end(JSON.stringify([{ id: daycareId, name: "Simulated daycare" }]));
  } else if (path === "/rest/v1/rooms") {
    if (mode === "json-error") {
      response.statusCode = 503; response.end(JSON.stringify({ code: "PGRST000", message: "Unavailable" }));
    } else if (mode === "html-error") {
      response.statusCode = 500; response.setHeader("Content-Type", "text/html"); response.end("<html>Upstream unavailable</html>");
    } else if (mode === "occupied") {
      response.statusCode = 409; response.end(JSON.stringify({ code: "23503", message: "Foreign key violation" }));
    } else if (mode === "missing") {
      response.end(request.method === "GET" ? "[]" : "null");
    } else if (mode === "timeout") {
      setTimeout(() => response.end("[]"), 7000);
    } else {
      response.end(JSON.stringify(request.method === "GET" ? [room] : { id: room.id }));
    }
  } else {
    response.statusCode = 501; response.end('{"error":"Outside the tested contract"}');
  }
}).listen(process.env.PORT || 4501);
