const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const projectRoot = path.resolve(__dirname, "..");
const packageDirectory = process.env.SPEC13_PGLITE_MODULE || path.join(
  process.env.LOCALAPPDATA, "Temp", "opencode", "spec-13-db-check", "node_modules", "@electric-sql", "pglite",
);
const { PGlite } = require(packageDirectory);

async function main() {
  const database = new PGlite();
  try {
    const version = await database.query("select current_setting('server_version_num')::int as version");
    assert(version.rows[0].version >= 170000 && version.rows[0].version < 180000, "Use PGlite 0.3.6 with PostgreSQL 17");
    console.log(`local PostgreSQL version: ${version.rows[0].version}`);
    // Solo se sustituyen las estructuras de Auth necesarias para ejecutar las migraciones locales.
    await database.exec(`
      create role anon nologin;
      create role authenticated nologin;
      create role service_role nologin bypassrls;
      create schema auth;
      grant usage on schema auth, public to anon, authenticated, service_role;
      create table auth.users (
        id uuid primary key,
        email text,
        email_confirmed_at timestamptz,
        raw_app_meta_data jsonb not null default '{}',
        raw_user_meta_data jsonb not null default '{}'
      );
      create function auth.uid() returns uuid language sql stable as $$
        select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
      $$;
      create schema storage;
      grant usage on schema storage to anon, authenticated, service_role;
      create table storage.buckets (
        id text primary key, name text not null, public boolean not null default false,
        file_size_limit bigint, allowed_mime_types text[]
      );
      create table storage.objects (
        id uuid primary key default gen_random_uuid(), bucket_id text references storage.buckets(id),
        name text not null, metadata jsonb, unique(bucket_id, name)
      );
      alter table storage.objects enable row level security;
      grant select, insert, update, delete on storage.objects to authenticated;
    `);

    const migrationsDirectory = path.join(projectRoot, "supabase", "migrations");
    const migrations = fs.readdirSync(migrationsDirectory).filter((name) => name.endsWith(".sql")).sort();
    for (const name of migrations) {
      await database.exec(fs.readFileSync(path.join(migrationsDirectory, name), "utf8"));
      console.log(`migration passed: ${name}`);
    }

    for (const name of ["auth-access.test.sql", "rooms.test.sql", "children.test.sql", "parent-invitations.test.sql", "posts.test.sql", "post-operations.test.sql"]) {
      await database.exec(fs.readFileSync(path.join(projectRoot, "supabase", "tests", name), "utf8"));
      console.log(`transactional test passed: ${name}`);
    }

    const { rows } = await database.query(`
      select (select count(*) from public.posts)::int as posts,
        (select count(*) from public.post_children)::int as recipients,
        (select count(*) from public.post_photos)::int as photos,
        (select count(*) from public.children)::int as children,
        (select count(*) from auth.users)::int as accounts,
        (select count(*) from private.post_operations)::int as operations,
        (select count(*) from private.post_uploads)::int as uploads,
        (select count(*) from storage.objects)::int as objects;
    `);
    assert.deepEqual(rows[0], { posts: 0, recipients: 0, photos: 0, children: 0, accounts: 0, operations: 0, uploads: 0, objects: 0 });
    console.log("SPEC 13: local migrations, SQL integrity, RLS, operations and rollback passed; no hosted writes");
  } finally {
    await database.close();
  }
}

main().catch((error) => {
  console.error(`Local SQL verification failed (${error.code || "assertion"}): ${error.message}`);
  process.exitCode = 1;
});
