/* eslint-disable @typescript-eslint/no-require-imports -- Prueba del SDK y acciones contra la Data API real. */
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { loadModule } = require("./supabase-ssr-check.cjs");
const { loadChildrenModules } = require("./spec-11-model-check.cjs");

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const { repository } = loadChildrenModules();
  const access = loadModule("app/lib/auth/access-context.ts");
  const transport = loadModule("utils/supabase/fetch.ts");
  const clients = [];
  try {
    const accounts = {};
    for (const label of ["admin", "staff", "otherAdmin", "parent", "pending"]) {
      const account = await (await fetch(`http://127.0.0.1:3198/${label}`)).json();
      const client = createClient(url, key, {
        auth: { persistSession: false, autoRefreshToken: false }, global: { fetch: transport.supabaseFetch },
      });
      clients.push(client);
      assert.equal((await client.auth.signInWithPassword({ email: account.email, password: account.password })).error, null);
      accounts[label] = { ...account, client };
    }
    const own = accounts.admin;
    const other = accounts.otherAdmin;
    const { data: rooms, error: roomError } = await own.client.from("rooms").select("id").eq("daycare_id", own.daycareId).eq("name", "SPEC10 SPEC11 Sala");
    assert.equal(roomError, null);
    assert.equal(rooms.length, 2);
    const { data: otherRoom, error: otherRoomError } = await other.client.from("rooms")
      .insert({ daycare_id: other.daycareId, name: "SPEC10 SPEC11 Other" }).select("id").single();
    assert.equal(otherRoomError, null);
    let invalidations = 0;
    const actionsFor = (client) => loadModule("app/lib/children/actions.ts", {
      "next/cache": { revalidatePath: (path) => { assert.equal(path, "/ninos"); invalidations += 1; } },
      "@/app/lib/auth/access": { getAccess: () => access.readAccess(client) },
      "@/utils/supabase/server": { createClient: async () => client }, "./repository": repository,
    });
    const input = { name: "  SPEC11 API Fictional  ", birthDate: "29/02/2020", enrollmentDate: "01/03/2020", roomId: rooms[0].id, allergies: ["milk", "milk", "egg"], notes: "", photoConsent: false };
    assert.equal((await actionsFor(own.client).saveChild({ ...input, daycare_id: other.daycareId })).success, true);
    assert.equal((await actionsFor(accounts.staff.client).saveChild(input)).success, true);
    const saved = (await repository.readChildren(own.client, own.daycareId)).filter((child) => child.full_name === input.name.trim());
    assert.equal(saved.length, 2, "Homonyms not preserved");
    assert.notEqual(saved[0].id, saved[1].id);
    const profile = await repository.readChild(own.client, own.daycareId, saved[0].id);
    assert.equal(profile.birth_date, "2020-02-29");
    assert.equal(profile.enrolled_at, "2020-03-01");
    assert.equal(profile.photo_consent, false);
    assert.equal(profile.medical_notes, null);
    assert.equal(profile.status, "active");
    assert.deepEqual(profile.allergy_tags, ["milk", "egg"]);
    assert.equal((await repository.readChildren(other.client, own.daycareId)).length, 0);
    assert.equal(await repository.readChild(other.client, own.daycareId, saved[0].id), null);
    assert.equal((await actionsFor(other.client).saveChild({ ...input, roomId: otherRoom.id, photoConsent: true })).success, true);
    const otherChildren = await repository.readChildren(other.client, other.daycareId);
    assert.equal(otherChildren.length, 1);
    assert.equal((await repository.readChild(other.client, other.daycareId, otherChildren[0].id)).photo_consent, true);

    for (const label of ["parent", "pending"]) {
      const account = accounts[label];
      assert.equal((await repository.readChildren(account.client, account.daycareId)).length, 0);
      assert.equal((await actionsFor(account.client).saveChild(input)).success, false);
    }
    const rejected = invalidations;
    assert.equal((await actionsFor(own.client).saveChild({ ...input, roomId: otherRoom.id })).success, false);
    assert.equal((await actionsFor(own.client).saveChild({ ...input, roomId: "00000000-0000-4000-8000-000000000099" })).success, false);
    assert.equal((await actionsFor(own.client).saveChild({ ...input, allergies: ["Maní"] })).success, false);
    assert.equal((await actionsFor(own.client).saveChild(null)).success, false);
    assert.equal(invalidations, rejected, "Rejected creation invalidated directory");

    const raw = { room_id: rooms[0].id, full_name: "SPEC11 Direct Fictional", birth_date: "2020-02-29", enrolled_at: "2020-03-01" };
    for (const label of ["parent", "pending", "otherAdmin"]) {
      assert.ok((await accounts[label].client.from("children").insert(raw)).error, "Direct unauthorized insert succeeded");
    }
    for (const values of [
      { ...raw, allergy_tags: ["unknown"] }, { ...raw, birth_date: "2023-02-29" },
      { ...raw, enrolled_at: "2999-01-01" }, { ...raw, enrolled_at: "2020-02-28" },
      { ...raw, status: "archived" }, { ...raw, room_id: otherRoom.id }, { ...raw, room_id: null },
    ]) assert.ok((await own.client.from("children").insert(values)).error, "Direct invalid insert succeeded");
    assert.ok((await own.client.from("children").update({ full_name: "Forbidden" }).eq("id", saved[0].id)).error);
    assert.ok((await own.client.from("children").delete().eq("id", saved[0].id)).error);
    assert.equal((await own.client.from("rooms").delete().eq("id", rooms[0].id)).error?.code, "23503");
    const anonymous = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    assert.ok((await anonymous.from("children").select("id")).error);
    assert.ok((await anonymous.from("children").insert(raw)).error);
    console.log("SPEC11 live Data API: staff/admin creation, homonyms, dates, consent, allergies, tenant isolation, denied roles, immutable rows and restrictive rooms FK passed");
  } finally {
    for (const client of clients) await client.auth.signOut({ scope: "local" });
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
