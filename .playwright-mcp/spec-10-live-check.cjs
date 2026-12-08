/* eslint-disable @typescript-eslint/no-require-imports -- Comprobaciones locales CommonJS con SDK real. */
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { loadModule } = require("./supabase-ssr-check.cjs");

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const model = loadModule("app/lib/rooms/model.ts");
  const repository = loadModule("app/lib/rooms/repository.ts", { "./model": model });
  const context = loadModule("app/lib/auth/access-context.ts");
  const clients = [];
  try {
    const accounts = {};
    for (const label of ["admin", "otherAdmin", "staff", "parent", "pending"]) {
      const fixture = await (await fetch(`http://127.0.0.1:3198/${label}`)).json();
      const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
      clients.push(client);
      assert.equal((await client.auth.signInWithPassword({ email: fixture.email, password: fixture.password })).error, null);
      accounts[label] = { ...fixture, client };
    }
    const admin = accounts.admin;
    const actionsFor = (client) => loadModule("app/lib/rooms/actions.ts", {
      "next/cache": { revalidatePath: () => {} },
      "@/app/lib/auth/access": { getAccess: () => context.readAccess(client) },
      "@/utils/supabase/server": { createClient: async () => client },
      "./repository": repository,
    });
    assert.equal((await actionsFor(admin.client).saveRoom({ operation: "create", name: "  SPEC10 API  ", daycare_id: accounts.otherAdmin.daycareId })).success, true);
    const ownRooms = await repository.readRooms(admin.client, admin.daycareId);
    const room = ownRooms.find((item) => item.name === "SPEC10 API");
    assert.ok(room);
    assert.equal(room.daycare_id, admin.daycareId);

    for (const label of ["staff", "parent", "pending", "otherAdmin"]) {
      const account = accounts[label];
      const visible = await repository.readRooms(account.client, admin.daycareId);
      assert.equal(visible.length, label === "staff" ? ownRooms.length : 0);
      if (label !== "otherAdmin") {
        assert.equal((await actionsFor(account.client).saveRoom({ operation: "create", name: "SPEC10 Forbidden" })).success, false);
      }
      assert.equal((await repository.mutateRoom(account.client, admin.daycareId, { operation: "rename", id: room.id, name: "SPEC10 Forbidden" })).success, false);
      assert.equal((await repository.mutateRoom(account.client, admin.daycareId, { operation: "delete", id: room.id })).success, false);
      const inserted = await account.client.from("rooms").insert({ daycare_id: admin.daycareId, name: "SPEC10 Forbidden" });
      assert.ok(inserted.error, `${label} inserted into unauthorized daycare`);
    }
    const reassigned = await admin.client.from("rooms").update({ daycare_id: accounts.otherAdmin.daycareId }).eq("id", room.id);
    assert.ok(reassigned.error);
    for (const name of ["", " ", "A".repeat(81)]) {
      const invalid = await admin.client.from("rooms").insert({ daycare_id: admin.daycareId, name });
      assert.equal(invalid.error?.code, "23514");
    }
    assert.equal((await actionsFor(admin.client).saveRoom({ operation: "rename", id: room.id, name: "SPEC10 API Renamed" })).success, true);
    assert.equal((await actionsFor(admin.client).saveRoom({ operation: "delete", id: room.id })).success, true);
    const anonymous = createClient(url, key, { auth: { persistSession: false } });
    assert.ok((await anonymous.from("rooms").select("id")).error);
    assert.equal((await actionsFor(anonymous).saveRoom({ operation: "create", name: "SPEC10 Forbidden" })).success, false);

    const redirects = loadModule("app/lib/auth/redirects.ts");
    assert.equal(redirects.getSafeDestination("/salas"), "/salas");
    for (const destination of ["//evil.invalid/salas", "/salas/../login", "https://evil.invalid/salas", "/%2fsalas"]) {
      assert.equal(redirects.getSafeDestination(destination), "/");
    }
    assert.equal(model.validateRoomName("😀".repeat(80)), null);
    assert.ok(model.validateRoomName("😀".repeat(81)));
    const repeated = [
      { id: "11111111-1111-4111-8111-000000000001", name: "Same" },
      { id: "22222222-2222-4222-8222-000000000001", name: "Same" },
    ];
    const labels = model.getRoomLabels(repeated);
    assert.notEqual(labels.get(repeated[0].id), labels.get(repeated[1].id));
    console.log("SPEC10 live: SDK CRUD, server action authorization, tenant isolation, ignored forged daycare, immutable columns, role restrictions, validation and safe redirects passed");
  } finally {
    await Promise.all(clients.map((client) => client.auth.signOut({ scope: "local" })));
  }
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
