/* eslint-disable @typescript-eslint/no-require-imports -- Script CommonJS ejecutado directamente por Node. */
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { NextRequest } = require("next/server");
const { loadModule } = require("./supabase-ssr-check.cjs");

async function main() {
  const url = "http://127.0.0.1:4900/supabase";
  const config = { getSupabaseConfig: () => ({ url, publishableKey: "sb_publishable_simulation" }) };
  const accessContext = loadModule("app/lib/auth/access-context.ts");
  const redirects = loadModule("app/lib/auth/redirects.ts");
  const transport = loadModule("utils/supabase/fetch.ts");
  const proxy = loadModule("utils/supabase/proxy.ts", {
    "./config": config, "./fetch": transport,
    "@/app/lib/auth/access-context": accessContext,
    "@/app/lib/auth/redirects": redirects,
  });
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: "92000000-0000-4000-8000-000000000001", exp: Math.floor(Date.now() / 1000) + 3600 })}.simulation-signature`;
  const session = { access_token: token, refresh_token: "simulation-refresh", expires_at: Math.floor(Date.now() / 1000) + 3600, token_type: "bearer", user: { id: "92000000-0000-4000-8000-000000000001" } };
  const client = createClient(url, "sb_publishable_simulation", { auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: transport.supabaseFetch } });
  await client.auth.setSession({ access_token: token, refresh_token: session.refresh_token });

  const actions = loadModule("app/lib/auth/actions.ts", {
    "next/cache": { revalidatePath: () => {} },
    "@/utils/supabase/server": { createClient: async () => client },
    "./access-context": accessContext, "./redirects": redirects,
  });
  const failedLogout = await actions.logout();
  assert.ok(failedLogout.error, "Action announced successful remote signout");
  assert.equal(failedLogout.localCleared, true);
  await client.auth.setSession({ access_token: token, refresh_token: session.refresh_token });
  await fetch(`${url}/__mode/auth-error`);
  assert.equal((await actions.logout()).localCleared, false);
  assert.ok((await client.auth.getSession()).data.session, "Verification outage signed user out");
  await fetch(`${url}/__mode/profile-error`);

  const invalidForm = new FormData();
  invalidForm.set("email", "invalid");
  invalidForm.set("password", "synthetic-value");
  const invalidLogin = await actions.login({ email: "", error: "", attempt: 0 }, invalidForm);
  assert.ok(invalidLogin.error);
  assert.ok(!("password" in invalidLogin), "Action returned password in state");

  for (const mode of ["profile-error", "html-error", "auth-error"]) {
    await fetch(`${url}/__mode/${mode}`);
    assert.equal((await accessContext.readAccess(client)).status, "unavailable");
    assert.ok((await client.auth.getSession()).data.session, "Transient failure deleted session");
    const response = await proxy.updateSession(new NextRequest("http://localhost/login", {
      headers: { cookie: `sb-127-auth-token=base64-${encode(session)}` },
    }));
    assert.equal(response.status, 503);
    assert.match(await response.text(), /Reintentar/);
    assert.ok(!response.headers.has("set-cookie"), "Transient error clears auth cookies");
  }

  await fetch(`${url}/__mode/profile-error`);
  const signOut = await client.auth.signOut({ scope: "local" });
  assert.ok(signOut.error, "Signout failure reported success");
  assert.equal((await client.auth.getSession()).data.session, null, "Explicit local signout should clear this device");

  await client.auth.setSession({ access_token: token, refresh_token: session.refresh_token });

  for (const unsafe of ["https://evil.invalid", "//evil.invalid", "/\\evil.invalid", "/login", "/activar-cuenta", "/nino/%2f%2fevil.invalid", "javascript:alert(1)"]) {
    assert.equal(redirects.getSafeDestination(unsafe), "/");
  }
  assert.equal(redirects.getSafeDestination("/nino/mateo-fernandez"), "/nino/mateo-fernandez");
  assert.equal(redirects.getSafeDestination("/ninos?filter=mateo"), "/ninos?filter=mateo");

  const guard = loadModule("app/lib/auth/access.ts", {
    "next/server": { connection: async () => {} },
    "@/utils/supabase/server": { createClient: async () => client },
    "./access-context": accessContext, "./redirects": redirects,
  });
  await assert.rejects(() => guard.requireAccess(), /No pudimos verificar/);
  await fetch(`${url}/__mode/denied`);
  await assert.rejects(() => guard.requireAccess(), (error) => error.digest?.includes("/login?error=access-denied"));
  const guestClient = createClient(url, "sb_publishable_simulation", { auth: { persistSession: false, autoRefreshToken: false } });
  const guestGuard = loadModule("app/lib/auth/access.ts", {
    "next/server": { connection: async () => {} },
    "@/utils/supabase/server": { createClient: async () => guestClient },
    "./access-context": accessContext, "./redirects": redirects,
  });
  await assert.rejects(() => guestGuard.requireAccess("/ninos"), (error) => error.digest?.includes("/login?next=%2Fninos"));
  console.log("HTTP simulation: Auth/profile failures deny access without clearing sessions; failed revocation reports an error; guards work without proxy; unsafe redirects rejected");
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
