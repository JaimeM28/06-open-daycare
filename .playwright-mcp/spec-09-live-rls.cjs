/* eslint-disable @typescript-eslint/no-require-imports -- Script CommonJS ejecutado directamente por Node. */
const assert = require("node:assert/strict");
const { createClient } = require("@supabase/supabase-js");

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  const fixtures = await (await fetch("http://127.0.0.1:3198/status")).json();
  for (const label of ["staff", "admin"]) {
    const fixture = await (await fetch(`http://127.0.0.1:3198/${label}`)).json();
    const other = fixtures.find((item) => item.label === (label === "staff" ? "admin" : "staff"));
    const client = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
    try {
      const signedIn = await client.auth.signInWithPassword({ email: fixture.email, password: fixture.password });
      assert.equal(signedIn.error, null);
      const own = await client.from("users").select("id,daycare_id,role,status,full_name");
      assert.equal(own.error, null);
      assert.equal(own.data.length, 1);
      assert.equal(own.data[0].id, fixture.id);
      const denied = await client.from("users").select("id").eq("id", other.id);
      assert.equal(denied.data.length, 0);
      const daycares = await client.from("daycares").select("id,name");
      assert.equal(daycares.error, null);
      assert.equal(daycares.data.length, 1);
      assert.equal(daycares.data[0].id, fixture.daycareId);
      const otherDaycare = await client.from("daycares").select("id").eq("id", other.daycareId);
      assert.equal(otherDaycare.data.length, 0);
      assert.ok((await client.from("users").select("avatar_url")).error);
      assert.ok((await client.from("users").update({ role: "admin" }).eq("id", fixture.id)).error);
      assert.ok((await client.from("daycares").update({ name: "Must not change" }).eq("id", fixture.daycareId)).error);
    } finally {
      await client.auth.signOut({ scope: "local" });
    }
  }
  const anonymous = createClient(url, key, { auth: { persistSession: false } });
  assert.ok((await anonymous.from("users").select("id")).error);
  assert.ok((await anonymous.from("daycares").select("id,name")).error);
  console.log("Live Data API: own profile/daycare only, cross-tenant reads blocked, writes and excess columns denied, anonymous access denied");
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
