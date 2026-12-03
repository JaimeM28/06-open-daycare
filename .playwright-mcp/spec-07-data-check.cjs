/* eslint-disable @typescript-eslint/no-require-imports -- Verificación local en Node, sin runner adicional. */
const assert = require("node:assert/strict");
const fs = require("node:fs");
const Module = require("node:module");
const ts = require("typescript");

const sourcePath = "app/lib/supabase/daycare.ts";
const source = fs.readFileSync(sourcePath, "utf8").replace('import "server-only";', "");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const dataModule = new Module(sourcePath, module);
dataModule._compile(compiled, sourcePath);
const { getDaycareName } = dataModule.exports;
const baseUrl = "http://127.0.0.1:4907/supabase";
const daycareId = "d436b184-de02-4826-a89a-6fa252b84399";
const results = [];

function configure() {
  process.env.SUPABASE_URL = baseUrl;
  process.env.SUPABASE_SECRET_KEY = "spec07-not-a-real-secret";
  process.env.DAYCARE_ID = daycareId;
}

async function control(mode, name = "Guardería Soles") {
  const response = await fetch(`${baseUrl}/__test?${new URLSearchParams({ mode, name })}`);
  assert.equal(response.ok, true);
  return response.json();
}

async function check(name, expected) {
  assert.equal(await getDaycareName(), expected, name);
  results.push({ name, passed: true });
}

async function main() {
  configure();
  await control("success");
  await check("Read selected daycare", "Guardería Soles");
  await control("success", "  Guardería Soles actualizada  ");
  await check("Uncached read and trimmed name", "Guardería Soles actualizada");

  for (const mode of ["missing", "invalid", "blank", "malformed", "error", "html-error", "timeout"]) {
    await control(mode);
    await check(`Fallback: ${mode}`, null);
  }

  await control("success");
  process.env.SUPABASE_SECRET_KEY = "invalid-test-key";
  await check("Fallback: HTTP 401", null);
  configure();
  process.env.SUPABASE_URL = "http://127.0.0.1:49999";
  await check("Fallback: unreachable", null);
  configure();
  process.env.SUPABASE_URL = "not a URL";
  await check("Fallback: malformed URL", null);
  configure();
  process.env.SUPABASE_URL = "file:///test";
  await check("Fallback: unsupported protocol", null);
  configure();
  process.env.DAYCARE_ID = "not-a-uuid";
  await check("Fallback: invalid UUID", null);

  for (const variable of ["SUPABASE_URL", "SUPABASE_SECRET_KEY", "DAYCARE_ID"]) {
    configure();
    delete process.env[variable];
    await check(`Fallback: missing ${variable}`, null);
  }

  const { requests } = await control("success");
  for (const request of requests) {
    assert.equal(request.select, "name");
    assert.equal(request.id, `eq.${daycareId}`);
    assert.equal(request.limit, "1");
    assert.equal(request.hasApiKey, true);
  }
  results.push({ name: "HTTP contract: only selected ID, name projection, one row and apikey", passed: true });
  fs.writeFileSync(".playwright-mcp/spec-07-data-results.json", JSON.stringify({ results, requests: requests.length }, null, 2));
  console.log(`${results.length} checks passed against Postman HTTP simulation.`);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
