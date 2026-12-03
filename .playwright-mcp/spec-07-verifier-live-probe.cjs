/* eslint-disable @typescript-eslint/no-require-imports -- Comprobación local de conexión sin mostrar credenciales. */
require("@next/env").loadEnvConfig(process.cwd());
const fs = require("node:fs");

async function main() {
  const key = process.env.SUPABASE_SECRET_KEY?.trim() || "";
  const url = new URL("/rest/v1/daycares", process.env.SUPABASE_URL);
  url.search = new URLSearchParams({ select: "name", id: `eq.${process.env.DAYCARE_ID?.trim()}`, limit: "1" });
  const keyType = key.startsWith("sb_secret_") ? "secret" : key.startsWith("eyJ") ? "legacy-jwt" : key.startsWith("sb_publishable_") ? "publishable" : "unknown";
  const result = { keyType, projectMatches: url.hostname === "wedsjbooobwsizvxzbnu.supabase.co" };

  try {
    const response = await fetch(url, { headers: { apikey: key }, signal: AbortSignal.timeout(10000) });
    result.status = response.status;
    const body = await response.json();
    result.rowCount = Array.isArray(body) ? body.length : null;
    result.hasSelectedName = Array.isArray(body) && body[0]?.name === "Guardería Soles";
    if (!response.ok) result.errorCode = typeof body?.code === "string" ? body.code : null;
  } catch (error) {
    result.errorType = error.name;
    result.causeCode = error.cause?.code || null;
  }

  fs.writeFileSync(".playwright-mcp/spec-07-verifier-live-probe.json", JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
}

main().catch(() => { console.error("Unable to run connection probe."); process.exitCode = 1; });
