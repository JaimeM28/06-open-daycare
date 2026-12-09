/* eslint-disable @typescript-eslint/no-require-imports -- El cargador de pruebas ejecuta módulos CommonJS en un sandbox. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const ts = require("typescript");
const { NextRequest } = require("next/server");

function loadModule(file, dependencies = {}, env = {}) {
  const loadedModule = { exports: {} };
  const code = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 },
  }).outputText;

  vm.runInNewContext(code, {
    module: loadedModule,
    exports: loadedModule.exports,
    require: (name) => {
      if (name === "server-only") return {};
      return dependencies[name] ?? require(name);
    },
    Headers,
    URL,
    URLSearchParams,
    AbortSignal,
    FormData,
    fetch,
    process: { env },
  }, { filename: file });

  return loadedModule.exports;
}

async function main() {
  const config = loadModule("utils/supabase/config.ts", {}, {
    NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_test",
    SUPABASE_SECRET_KEY: "must-never-be-used",
  });
  assert.throws(() => loadModule("utils/supabase/config.ts").getSupabaseConfig(), /Missing public/);

  const browser = loadModule("utils/supabase/client.ts", {
    "./config": config,
    "@supabase/ssr": {
      createBrowserClient(url, key) {
        assert.equal(url, "https://example.supabase.co");
        assert.equal(key, "sb_publishable_test");
        return { browser: true };
      },
    },
  });
  assert.equal(browser.createClient().browser, true);

  let cookieAdapter;
  const proxy = loadModule("utils/supabase/proxy.ts", {
    "./config": config,
    "./fetch": { supabaseFetch: fetch },
    "@/app/lib/auth/redirects": loadModule("app/lib/auth/redirects.ts"),
    "@/app/lib/auth/access-context": {
      readIdentity: async (client) => {
        const result = await client.auth.getClaims();
        return result ? { status: "verified", userId: "fictional" } : { status: "anonymous" };
      },
      readProfileAccess: async () => ({ status: "denied" }),
    },
    "@supabase/ssr": {
      createServerClient(url, key, options) {
        assert.equal(key, "sb_publishable_test");
        cookieAdapter = options.cookies;
        return {
          auth: {
            async getClaims() {
              if (!options.cookies.getAll().some((cookie) => cookie.name === "existing")) return;
              options.cookies.setAll([
                { name: "session", value: "renewed", options: { path: "/", sameSite: "lax" } },
              ], { "Cache-Control": "private, no-store", Pragma: "no-cache", Expires: "0" });
              options.cookies.setAll([
                { name: "session.1", value: "second-chunk", options: { path: "/" } },
              ], {});
              return true;
            },
          },
        };
      },
    },
  });

  const request = new NextRequest("http://localhost/ninos", { headers: { cookie: "existing=yes" } });
  const response = await proxy.updateSession(request);
  assert.equal(request.cookies.get("session").value, "renewed");
  assert.equal(response.cookies.get("session").value, "renewed");
  assert.equal(response.cookies.get("session").sameSite, "lax");
  assert.equal(response.cookies.get("session.1").value, "second-chunk");
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.equal(response.headers.get("pragma"), "no-cache");
  assert.equal(response.headers.get("expires"), "0");
  assert.match(response.headers.get("x-middleware-request-cookie"), /session=renewed/);
  assert.equal(cookieAdapter.getAll().length, 3);

  const guest = await proxy.updateSession(new NextRequest("http://localhost/login"));
  assert.equal(guest.cookies.getAll().length, 0);
  assert.equal(guest.headers.get("cache-control"), "private, no-store");
  assert.equal(guest.headers.get("location"), null);

  const activation = await proxy.updateSession(new NextRequest("http://localhost/activar-cuenta"));
  assert.equal(activation.headers.get("location"), null);
  assert.equal(activation.headers.get("cache-control"), "private, no-store");
  assert.equal(activation.headers.get("referrer-policy"), "no-referrer");
  assert.equal(activation.headers.get("x-robots-tag"), "noindex, nofollow");

  const writes = [];
  let readOnly = false;
  const server = loadModule("utils/supabase/server.ts", {
    "./config": config,
    "./fetch": { supabaseFetch: fetch },
    "next/headers": {
      cookies: async () => ({
        getAll: () => [{ name: "existing", value: "yes" }],
        set: (...args) => {
          if (readOnly) throw new Error("Read-only Server Component cookies");
          writes.push(args);
        },
      }),
    },
    "@supabase/ssr": {
      createServerClient: (url, key, options) => options.cookies,
    },
  });
  const cookies = await server.createClient();
  assert.equal(cookies.getAll()[0].name, "existing");
  cookies.setAll([{ name: "session", value: "renewed", options: { path: "/" } }]);
  assert.equal(writes[0][0], "session");
  readOnly = true;
  assert.doesNotThrow(() => cookies.setAll([{ name: "session", value: "renewed", options: {} }]));

  console.log("Supabase SSR helpers: configuration, cookie forwarding, cache headers, request isolation and server adapters passed");
}

module.exports = { loadModule };

if (require.main === module) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
