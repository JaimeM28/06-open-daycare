/* eslint-disable @typescript-eslint/no-require-imports -- Verificación local de SDK real sobre HTTP. */
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { loadModule } = require("./supabase-ssr-check.cjs");

async function main() {
  const url = "http://127.0.0.1:4901/supabase";
  await fetch(`${url}/__mode/success`);
  const model = loadModule("app/lib/rooms/model.ts");
  const repository = loadModule("app/lib/rooms/repository.ts", { "./model": model });
  const access = loadModule("app/lib/auth/access-context.ts");
  const transport = loadModule("utils/supabase/fetch.ts");
  const client = createClient(url, "sb_publishable_simulation", {
    auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: transport.supabaseFetch },
  });
  const userId = "b1000000-0000-4000-8000-000000000001";
  const daycareId = "b2000000-0000-4000-8000-000000000001";
  const roomId = "b3000000-0000-4000-8000-000000000001";
  const encode = (value) => Buffer.from(JSON.stringify(value)).toString("base64url");
  const token = `${encode({ alg: "HS256", typ: "JWT" })}.${encode({ sub: userId, exp: Math.floor(Date.now() / 1000) + 3600 })}.synthetic-signature`;
  await client.auth.setSession({ access_token: token, refresh_token: "synthetic-refresh" });
  let invalidations = 0;
  const actions = loadModule("app/lib/rooms/actions.ts", {
    "next/cache": { revalidatePath: () => { invalidations += 1; } },
    "@/app/lib/auth/access": { getAccess: () => access.readAccess(client) },
    "@/utils/supabase/server": { createClient: async () => client },
    "./repository": repository,
  });
  const input = { operation: "create", name: "Synthetic room" };
  assert.equal((await repository.readRooms(client, daycareId)).length, 1);
  assert.equal((await actions.saveRoom(input)).success, true);
  assert.equal(invalidations, 1);

  for (const mode of ["json-error", "html-error", "timeout"]) {
    await fetch(`${url}/__mode/${mode}`);
    await assert.rejects(() => repository.readRooms(client, daycareId), /No pudimos cargar/);
    const result = await actions.saveRoom(input);
    assert.equal(result.success, false);
    assert.match(result.error, /Actualizá el listado/);
    assert.equal(invalidations, 1, "Failure announced success");
  }
  await fetch(`${url}/__mode/occupied`);
  const occupied = await actions.saveRoom({ operation: "delete", id: roomId });
  assert.match(occupied.error, /niños asociados/);
  await fetch(`${url}/__mode/missing`);
  assert.match((await actions.saveRoom({ operation: "rename", id: roomId, name: "New name" })).error, /ya no está disponible/);
  for (const mode of ["staff", "pending"]) {
    await fetch(`${url}/__mode/${mode}`);
    assert.match((await actions.saveRoom(input)).error, /No tenés permiso/);
  }
  assert.equal((await actions.saveRoom({ operation: "delete", id: "not-a-uuid" })).success, false);
  console.log("SPEC10 HTTP simulation: successful reads/writes, JSON/HTML errors, timeouts, occupied/missing room and changed role/status passed");
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
