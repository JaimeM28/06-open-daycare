/* eslint-disable @typescript-eslint/no-require-imports -- Herramienta local CommonJS de preparación y limpieza. */
const http = require("node:http");
const { randomUUID, randomBytes } = require("node:crypto");
const { createClient } = require("@supabase/supabase-js");

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const secret = process.env.SUPABASE_SECRET_KEY;
const fixtures = new Map();

async function admin(path, method = "GET", body) {
  const response = await fetch(`${url}/auth/v1/admin/users${path}`, {
    method, headers: { apikey: secret, "Content-Type": "application/json" },
    body: body ? JSON.stringify(body) : undefined, redirect: "error", signal: AbortSignal.timeout(15000),
  });
  if (!response.ok) throw new Error(`Fixture administration: HTTP ${response.status}`);
  return response.json();
}

async function cleanup() {
  for (const fixture of fixtures.values()) {
    if (!fixture.client) continue;
    const { error } = await fixture.client.from("rooms").delete().eq("daycare_id", fixture.daycareId).like("name", "SPEC10%");
    if (error) throw new Error("Fixture room cleanup failed");
    await fixture.client.auth.signOut({ scope: "local" });
  }
  for (const [label, fixture] of fixtures) {
    await admin(`/${fixture.id}`, "DELETE");
    fixtures.delete(label);
  }
}

async function main() {
  if (url !== "https://wedsjbooobwsizvxzbnu.supabase.co" || !secret) throw new Error("Unexpected project configuration");
  const response = await fetch(`${url}/rest/v1/daycares?select=id,name&order=name&limit=2`, { headers: { apikey: secret }, redirect: "error" });
  const daycares = await response.json();
  if (!response.ok || daycares.length !== 2) throw new Error("Two daycares required");
  try {
    for (const label of ["admin", "otherAdmin", "staff", "parent", "pending"]) {
      const daycare = daycares[label === "otherAdmin" ? 1 : 0];
      const role = ["otherAdmin", "pending"].includes(label) ? "admin" : label;
      const email = `spec10-${label.toLowerCase()}-${randomUUID()}@example.invalid`;
      const password = `${randomBytes(24).toString("base64url")}aA1!`;
      const user = await admin("", "POST", {
        email, password, email_confirm: true,
        app_metadata: { role, daycare_id: daycare.id }, user_metadata: { full_name: `SPEC10 ${label}` },
      });
      const fixture = { id: user.id, email, password, daycareId: daycare.id, daycareName: daycare.name };
      fixtures.set(label, fixture);
      if (label === "admin" || label === "otherAdmin") {
        fixture.client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
        const signedIn = await fixture.client.auth.signInWithPassword({ email, password });
        if (signedIn.error) throw new Error("Fixture sign-in failed");
      }
    }
  } catch (error) {
    await cleanup();
    throw error;
  }

  http.createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json");
    response.setHeader("Cache-Control", "no-store");
    try {
      if (request.url === "/cleanup" && request.method === "POST") {
        await cleanup(); response.end('{"cleaned":true}');
      } else if (request.url === "/status") {
        response.end(JSON.stringify([...fixtures].map(([label, { id, daycareId }]) => ({ label, id, daycareId }))));
      } else {
        const fixture = fixtures.get(request.url.slice(1));
        if (!fixture) { response.writeHead(404); response.end("{}"); return; }
        const { client, ...safeFixture } = fixture;
        void client;
        response.end(JSON.stringify(safeFixture));
      }
    } catch { response.writeHead(500); response.end('{"cleaned":false}'); }
  }).listen(3198, "127.0.0.1", () => console.log("SPEC10 temporary fixtures ready; credentials remain in memory"));
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
