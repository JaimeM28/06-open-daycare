const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");
const { load } = require("./spec-13-load.cjs");

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  assert.equal(url, "https://wedsjbooobwsizvxzbnu.supabase.co");
  const fixture = await (await fetch("http://127.0.0.1:3198/admin")).json();
  const client = createClient(url, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { "x-post-storage-key": process.env.POST_STORAGE_KEY } },
  });
  assert.equal((await client.auth.signInWithPassword({ email: fixture.email, password: fixture.password })).error, null);
  try {
    const abandonedId = "065e4838-f5bc-469d-9e6e-ae470b4632d9";
    const { data, error } = await client.rpc("post_command", { p_command: "abort", p_id: abandonedId, p_payload: {} });
    assert.equal(error, null); assert(data.abandoned);
    const repository = load("app/lib/posts/repository.ts");
    await repository.cleanupOwnPostUploads(client);
    await repository.cleanupOwnPostUploads(client);
    const { data: posts, error: readError } = await client.from("posts").select("id");
    assert.equal(readError, null); assert.equal(posts.length, 3);
    const admin = createClient(url, process.env.SUPABASE_SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } });
    const abandoned = await admin.storage.from("post-photos").list(`${fixture.daycareId}/${abandonedId}`);
    assert.equal(abandoned.error, null); assert.equal(abandoned.data.length, 0);
    const live = await admin.storage.from("post-photos").list(`${fixture.daycareId}/ca42a732-e1c7-4ebc-9c3c-52ea5b4a75da`);
    assert.equal(live.error, null); assert.equal(live.data.length, 1);
    console.log("SPEC13 real cleanup: abandoned physical file removed twice safely; three published posts and their objects preserved");
    if (process.argv.includes("--remove-test-images")) {
      const paths = [
        `${fixture.daycareId}/ca42a732-e1c7-4ebc-9c3c-52ea5b4a75da/b876b72e-44d8-4f3c-ae12-9afdc23707c1.png`,
        `${fixture.daycareId}/5527536f-95c5-4a2b-823e-b60b2075a358/3460171c-d090-4bdc-9121-1bc8a8720d63.png`,
      ];
      assert.equal((await admin.storage.from("post-photos").remove(paths)).error, null);
      console.log("Only the two explicitly registered synthetic published images were removed for fixture cleanup");
    }
  } finally { await client.auth.signOut({ scope: "local" }); }
}
main().catch((error) => { console.error(`Live cleanup check failed: ${error.message}`); process.exitCode = 1; });
