/* eslint-disable @typescript-eslint/no-require-imports -- Comprobación local sin exponer secretos. */
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
require('@next/env').loadEnvConfig(process.cwd());
const secrets = ['SUPABASE_SECRET_KEY', 'SUPABASE_DB_PASSWORD'].map(key => process.env[key]).filter(Boolean);
function files(directory) {
  return fs.readdirSync(directory, { withFileTypes: true }).flatMap(entry => {
    const name = path.join(directory, entry.name);
    return entry.isDirectory() ? files(name) : [name];
  });
}
async function main() {
  const tracked = execFileSync('git', ['ls-files', '-z'], { encoding: 'utf8' }).split('\0').filter(Boolean);
  const targets = [...new Set([...tracked, ...files('app'), ...files('.next/static'), ...files('.playwright-mcp')])];
  let leaks = 0;
  for (const name of targets) {
    if (!fs.existsSync(name) || !fs.statSync(name).isFile()) continue;
    const buffer = fs.readFileSync(name);
    if (secrets.some(secret => buffer.toString('utf8').includes(secret) || buffer.toString('utf16le').includes(secret))) leaks++;
  }
  let responses = 0;
  for (const route of ['/', '/ninos', '/nino/mateo-fernandez', '/login', '/activar-cuenta']) {
    const response = await fetch('http://127.0.0.1:3907' + route);
    const body = await response.text();
    if (secrets.some(secret => body.includes(secret))) leaks++;
    responses++;
  }
  const result = { filesChecked: targets.length, configuredSecretsChecked: secrets.length, responsesChecked: responses, leaks };
  fs.writeFileSync('.playwright-mcp/spec-07-verifier-security.json', JSON.stringify(result, null, 2));
  console.log(JSON.stringify(result));
  if (leaks) process.exitCode = 1;
}
main().catch(() => { console.error('Security verification failed.'); process.exitCode = 1; });
