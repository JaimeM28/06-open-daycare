/* eslint-disable @typescript-eslint/no-require-imports -- El runtime local de Postman carga handlers CommonJS. */
const http = require("node:http");
let mode = "profile-error";

http.createServer((request, response) => {
  const pathname = new URL(request.url, "http://localhost").pathname;
  if (pathname.startsWith("/__mode/")) {
    mode = pathname.split("/").pop();
    response.end("ready");
    return;
  }
  response.setHeader("Content-Type", "application/json");
  if (pathname === "/auth/v1/user") {
    response.statusCode = mode === "auth-error" ? 503 : 200;
    response.end(JSON.stringify(mode === "auth-error" ? { code: "unexpected_failure", message: "Service unavailable" } : {
      id: "92000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated",
      app_metadata: { provider: "email", providers: ["email"] }, user_metadata: {}, identities: [], created_at: "2026-12-08T00:00:00Z",
    }));
  } else if (pathname === "/rest/v1/users") {
    if (mode === "denied") { response.end("[]"); return; }
    response.statusCode = mode === "html-error" ? 500 : 503;
    if (mode === "html-error") {
      response.setHeader("Content-Type", "text/html");
      response.end("<html>Upstream unavailable</html>");
    } else {
      response.end(JSON.stringify({ code: "PGRST000", message: "Service unavailable", details: null, hint: null }));
    }
  } else if (pathname === "/auth/v1/logout") {
    response.statusCode = 503;
    response.end(JSON.stringify({ code: "unexpected_failure", message: "Service unavailable" }));
  } else {
    response.statusCode = 501;
    response.end(JSON.stringify({ error: "Endpoint outside the tested contract" }));
  }
}).listen(process.env.PORT || 4500);
