/* eslint-disable @typescript-eslint/no-require-imports -- Configuración local sin imprimir secretos. */
const fs = require("node:fs");
const { randomBytes } = require("node:crypto");
const values = {};
for (const file of [".env", ".env.local"]) {
  if (!fs.existsSync(file)) continue;
  for (const line of fs.readFileSync(file, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z_]+)\s*=\s*(.*)$/);
    if (match) values[match[1]] = match[2].replace(/^["']|["']$/g, "");
  }
}
const defaults = {
  APP_URL: "http://localhost:3000",
  RESEND_FROM_EMAIL: "OpenDayCare <invitaciones@mail.tu-oficio.jaime-miranda.com>",
  INVITATION_ENCRYPTION_KEY: values.INVITATION_ENCRYPTION_KEY || randomBytes(32).toString("hex"),
};
const lines = Object.entries(defaults).filter(([key]) => !values[key]).map(([key, value]) => `${key}=${JSON.stringify(value)}`);
if (lines.length) fs.appendFileSync(".env.local", `\n${lines.join("\n")}\n`, { mode: 0o600 });
console.log("SPEC12: local development configuration ready; secret values were not printed");
