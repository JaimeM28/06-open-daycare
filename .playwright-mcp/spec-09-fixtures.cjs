/* eslint-disable @typescript-eslint/no-require-imports -- Script CommonJS ejecutado directamente por Node. */
const http = require("node:http");
const { randomUUID, randomBytes } = require("node:crypto");

const baseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const fixtures = new Map();

async function admin(path, method = "GET", body) {
  const response = await fetch(`${baseUrl}/auth/v1/admin/users${path}`, {
    method,
    headers: { apikey: secret, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined,
    redirect: "error",
    signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Fixture administration failed: HTTP ${response.status}`);
  return response.json();
}

async function cleanup() {
  for (const [label, fixture] of fixtures) {
    await admin(`/${fixture.id}`, "DELETE");
    fixtures.delete(label);
  }
}

async function main() {
  if (baseUrl !== "https://wedsjbooobwsizvxzbnu.supabase.co" || !secret) throw new Error("Unexpected project configuration");
  const response = await fetch(`${baseUrl}/rest/v1/daycares?select=id,name&order=name&limit=2`, {
    headers: { apikey: secret }, redirect: "error",
  });
  const daycares = await response.json();
  if (!response.ok || daycares.length !== 2) throw new Error("Two daycares required");

  try {
    for (const label of ["staff", "admin", "parent", "pending", "missing"]) {
      const daycare = daycares[label === "admin" ? 1 : 0];
      const role = ["pending", "missing"].includes(label) ? "staff" : label;
      const email = `spec09-${label}-${randomUUID()}@example.invalid`;
      const password = `${randomBytes(24).toString("base64url")}aA1!`;
      const fullName = `SPEC09 ${label}`;
      const user = await admin("", "POST", {
        email, password, email_confirm: true,
        app_metadata: { role, daycare_id: daycare.id }, user_metadata: { full_name: fullName },
      });
      fixtures.set(label, { id: user.id, email, password, fullName, daycareId: daycare.id, daycareName: daycare.name });
    }
  } catch (error) {
    await cleanup();
    throw error;
  }

  http.createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    if (request.url === "/cleanup" && request.method === "POST") {
      try { await cleanup(); response.end(JSON.stringify({ cleaned: true })); }
      catch { response.writeHead(500); response.end(JSON.stringify({ cleaned: false })); }
    } else if (request.url === "/status") {
      response.end(JSON.stringify([...fixtures.entries()].map(([label, { id, fullName, daycareId, daycareName }]) => ({ label, id, fullName, daycareId, daycareName }))));
    } else {
      const fixture = fixtures.get(request.url.slice(1));
      if (!fixture) { response.writeHead(404); response.end("{}"); return; }
      response.end(JSON.stringify(fixture));
    }
  }).listen(3198, "127.0.0.1", () => console.log("Temporary fixtures ready; credentials remain in process memory"));
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
