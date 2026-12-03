/* eslint-disable @typescript-eslint/no-require-imports -- Verificación de artefactos locales en Node. */
const fs = require("node:fs");
const path = require("node:path");

const secrets = fs.readFileSync(".env", "utf8")
  .split(/\r?\n/)
  .filter((line) => /^(SUPABASE_DB_PASSWORD|SUPABASE_SECRET_KEY)=/.test(line))
  .map((line) => line.slice(line.indexOf("=") + 1).trim())
  .filter(Boolean);

function listFiles(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const filePath = path.join(directory, entry.name);
    return entry.isDirectory() ? listFiles(filePath) : [filePath];
  });
}

const targets = [
  ...listFiles(".next/static"),
  ...listFiles("app"),
  ...listFiles(".playwright-mcp").filter((file) =>
    path.basename(file).startsWith("spec-07") || file.includes("spec-07-supabase-mock")),
  "AGENTS.md",
].filter((file) => /\.(js|cjs|tsx?|css|json|md|log|ndjson|yaml)$/.test(file));
targets.push(".env.template");

const leaks = targets.filter((file) => {
  const content = fs.readFileSync(file);
  return secrets.some((secret) => content.toString("utf8").includes(secret)
    || content.toString("utf16le").includes(secret));
});
const result = { filesChecked: targets.length, configuredSecretsChecked: secrets.length, leaks: leaks.length };
fs.writeFileSync(".playwright-mcp/spec-07-security-results.json", JSON.stringify(result, null, 2));
console.log(JSON.stringify(result));
if (leaks.length > 0) process.exitCode = 1;
