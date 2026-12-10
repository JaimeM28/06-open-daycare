const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { randomUUID, createHash } = require("node:crypto");
const fs = require("node:fs");
const http = require("node:http");
const state = { operations: [], paths: [], rooms: [], children: [] };
const clients = [];

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  assert.equal(url, "https://wedsjbooobwsizvxzbnu.supabase.co");
  const accounts = {};
  for (const label of ["admin", "staff", "otherAdmin", "parent", "pending"]) {
    const fixture = await (await fetch(`http://127.0.0.1:3198/${label}`)).json();
    assert(fixture.id);
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false },
      global: { headers: { "x-post-storage-key": process.env.POST_STORAGE_KEY } } });
    const signedIn = await client.auth.signInWithPassword({ email: fixture.email, password: fixture.password });
    assert.equal(signedIn.error, null);
    accounts[label] = { ...fixture, client };
    clients.push(client);
  }
  const own = accounts.admin;
  for (const label of ["admin", "otherAdmin"]) {
    const account = accounts[label];
    const { data, error } = await account.client.from("rooms").insert({ daycare_id: account.daycareId, name: `SPEC10 SPEC13 ${label}` }).select("id").single();
    assert.equal(error, null);
    state.rooms.push(data.id);
    account.roomId = data.id;
    const result = await account.client.from("children").insert({ room_id: data.id, full_name: "SPEC13 Synthetic child", birth_date: "2020-01-01", enrolled_at: "2020-01-01", photo_consent: true }).select("id").single();
    assert.equal(result.error, null);
    state.children.push(result.data.id);
    account.childId = result.data.id;
  }
  const command = async (client, operation, id, payload = {}) => {
    const { data, error } = await client.rpc("post_command", { p_command: operation, p_id: id, p_payload: payload });
    assert.equal(error, null, error?.message);
    return data;
  };
  const payload = { mode: "children", roomId: null, childIds: [own.childId], type: "activity", text: "SPEC13 real integration text", photos: [] };
  const textId = randomUUID(); state.operations.push(textId);
  assert((await command(accounts.staff.client, "prepare", textId, payload)).ok);
  const duplicate = await Promise.all(Array.from({ length: 4 }, () => command(accounts.staff.client, "publish", textId)));
  assert(duplicate.every((result) => result.published));
  assert.equal((await own.client.from("posts").select("id").eq("id", textId)).data.length, 1);
  for (const label of ["parent", "otherAdmin"]) {
    const result = await command(accounts[label].client, "prepare", randomUUID(), payload);
    assert.equal(result.ok, false);
    assert.equal((await accounts[label].client.from("posts").select("id").eq("id", textId)).data.length, 0);
  }
  const bytes = fs.readFileSync(".playwright-mcp/spec-13-fixture.png");
  const photoPayload = { ...payload, mode: "room", childIds: [], roomId: own.roomId, text: "SPEC13 real integration private image",
    photos: [{ mimeType: "image/png", sourceHash: createHash("sha256").update(bytes).digest("hex") }] };
  const photoId = randomUUID(); state.operations.push(photoId);
  const prepared = await command(own.client, "prepare", photoId, photoPayload); assert(prepared.ok);
  const slotId = prepared.uploads[0].id;
  const slot = await command(own.client, "upload", photoId, { uploadId: slotId }); assert(slot.ok);
  state.paths.push(slot.path);
  const uploaded = await own.client.storage.from("post-photos").upload(slot.path, bytes, { contentType: "image/png", cacheControl: "0" });
  assert.equal(uploaded.error, null, uploaded.error?.message);
  assert((await command(own.client, "verify", photoId, { uploadId: slotId, size: bytes.length })).ok);
  assert((await command(own.client, "publish", photoId)).published);
  const image = await own.client.storage.from("post-photos").download(slot.path);
  assert.equal(image.error, null, image.error?.message);
  assert.deepEqual(Buffer.from(await image.data.arrayBuffer()), bytes);
  const plain = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const fixture = accounts.admin;
  assert.equal((await plain.auth.signInWithPassword({ email: fixture.email, password: fixture.password })).error, null);
  clients.push(plain);
  assert((await plain.storage.from("post-photos").download(slot.path)).error);
  assert((await plain.storage.from("post-photos").createSignedUrl(slot.path, 60)).error);
  const other = await accounts.otherAdmin.client.storage.from("post-photos").download(slot.path);
  assert(other.error);
  const feed = await accounts.staff.client.rpc("post_feed"); assert.equal(feed.error, null);
  assert(feed.data.items.some((post) => post.id === photoId && post.authorName === "SPEC10 admin"));
  console.log("SPEC13 live: real Auth/RLS/RPC/Storage, private PNG bytes, blocked direct URLs, cross-daycare access and concurrent idempotent publication passed");
  state.photoId = photoId; state.photoSlotId = slotId;
  http.createServer(async (request, response) => {
    response.setHeader("Content-Type", "application/json"); response.setHeader("Cache-Control", "no-store");
    if (request.url === "/state") return response.end(JSON.stringify(state));
    if (request.url === "/revocation") {
      const result = await own.client.storage.from("post-photos").download(slot.path);
      const posts = await own.client.from("posts").select("id").eq("id", photoId);
      response.end(JSON.stringify({ denied: !!result.error, textVisible: posts.data?.length === 1 })); return;
    }
    if (request.url === "/remove-objects" && request.method === "POST") {
      const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
      const { error } = await admin.storage.from("post-photos").remove(state.paths);
      response.statusCode = error ? 500 : 200; response.end(JSON.stringify({ removed: !error })); return;
    }
    if (request.url === "/signout" && request.method === "POST") {
      for (const client of clients) await client.auth.signOut({ scope: "local" });
      response.end('{"signedOut":true}'); return;
    }
    response.writeHead(404).end("{}");
  }).listen(3196, "127.0.0.1", () => console.log("SPEC13 live verification state ready on loopback; no credentials exposed"));
}
main().catch((error) => { console.error(`SPEC13 live check failed: ${error.message}`); console.log(JSON.stringify({ cleanupRequired: state })); process.exitCode = 1; });
