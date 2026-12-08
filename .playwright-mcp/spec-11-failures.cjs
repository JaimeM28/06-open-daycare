/* eslint-disable @typescript-eslint/no-require-imports -- SDK real contra un simulador HTTP local. */
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { loadModule } = require("./supabase-ssr-check.cjs");
const { loadChildrenModules } = require("./spec-11-model-check.cjs");

async function main() {
  const url = "http://127.0.0.1:4902/supabase";
  const mode = async (value) => { await fetch(`${url}/__mode/${value}`); };
  const stats = async () => (await fetch(`${url}/__stats`)).json();
  await mode("success");
  const { repository } = loadChildrenModules();
  const access = loadModule("app/lib/auth/access-context.ts");
  const transport = loadModule("utils/supabase/fetch.ts");
  const client = createClient(url, "sb_publishable_simulation", {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: transport.supabaseFetch },
  });
  const userId = "c1000000-0000-4000-8000-000000000001";
  const daycareId = "c2000000-0000-4000-8000-000000000001";
  const roomId = "c3000000-0000-4000-8000-000000000001";
  const childId = "c4000000-0000-4000-8000-000000000001";
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 })}.synthetic-signature`;
  await client.auth.setSession({ access_token: token, refresh_token: "synthetic-refresh" });
  let invalidations = 0;
  const actions = loadModule("app/lib/children/actions.ts", {
    "next/cache": { revalidatePath: (path) => { assert.equal(path, "/ninos"); invalidations += 1; } },
    "@/app/lib/auth/access": { getAccess: () => access.readAccess(client) },
    "@/utils/supabase/server": { createClient: async () => client }, "./repository": repository,
  });
  const input = { name: "Synthetic child", birthDate: "29/02/2020", enrollmentDate: "01/03/2020", roomId, allergies: ["milk"], notes: "", photoConsent: false };
  assert.equal((await repository.readChildren(client, daycareId)).length, 1);
  assert.equal((await repository.readChild(client, daycareId, childId)).id, childId);
  assert.equal((await actions.saveChild(input)).success, true);
  assert.equal(invalidations, 1);
  for (const failure of ["json-error", "html-error", "timeout"]) {
    await mode(failure);
    await assert.rejects(() => repository.readChildren(client, daycareId), /No pudimos cargar/);
    const result = await actions.saveChild(input);
    assert.equal(result.success, false);
    assert.match(result.error, /Revisá el listado antes de reintentar/);
    assert.equal((await stats()).writes, 1, "Uncertain write was retried");
    assert.equal(invalidations, 1, "Failure announced success");
  }
  await mode("write-lost");
  assert.match((await actions.saveChild(input)).error, /Revisá el listado/);
  const lost = await stats();
  assert.equal(lost.writes, 1);
  assert.equal(lost.committed, 1, "Lost-response scenario did not commit");
  for (const [failure, message] of [["deleted-room", /ya no está disponible/], ["invalid-data", /Revisá las fechas/], ["forbidden", /No tenés permiso/], ["missing-room", /ya no está disponible/]]) {
    await mode(failure);
    assert.match((await actions.saveChild(input)).error, message);
    assert.equal(invalidations, 1);
  }
  assert.equal((await stats()).writes, 0, "Missing room reached insertion");
  for (const failure of ["parent", "pending"]) {
    await mode(failure);
    assert.match((await actions.saveChild(input)).error, /No tenés permiso/);
    assert.equal((await stats()).writes, 0);
  }
  await mode("success");
  const invalid = await actions.saveChild({ ...input, birthDate: "29/02/2023" });
  assert.ok(invalid.fields.birthDate);
  assert.equal((await stats()).writes, 0);
  assert.equal(await repository.readChild(client, daycareId, "mateo-fernandez"), null);
  await client.auth.signOut({ scope: "local" });
  console.log("SPEC11 HTTP simulation: reads, writes, JSON/HTML failures, timeout, lost response without retry, missing/deleted rooms, validation and revoked access passed");
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
