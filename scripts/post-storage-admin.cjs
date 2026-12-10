/* eslint-disable @typescript-eslint/no-require-imports -- Herramienta administrativa CommonJS; no se importa en la aplicación. */
const { createClient } = require("@supabase/supabase-js");
const { createHash, randomBytes } = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");

async function main() {
  const command = process.argv[2];
  if (command === "generate-key") {
    const file = path.resolve(__dirname, "../.env.local");
    const text = fs.existsSync(file) ? fs.readFileSync(file, "utf8") : "";
    if (/^\s*POST_STORAGE_KEY\s*=\s*\S+/m.test(text)) throw new Error("Ya existe POST_STORAGE_KEY; no se rota automáticamente.");
    const next = text.replace(/^\s*POST_STORAGE_KEY\s*=.*$/m, "").trimEnd();
    fs.writeFileSync(file, `${next}\nPOST_STORAGE_KEY=${randomBytes(32).toString("hex")}\n`);
    console.log("Clave creada en .env.local, sin mostrarla. Aún no se ha configurado la base de datos.");
    return;
  }
  if (!["configure", "cleanup"].includes(command)) throw new Error("Uso: post-storage-admin.cjs generate-key | configure | cleanup");
  const url = process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) throw new Error("Falta la configuración administrativa de Supabase.");
  const client = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false },
    global: { fetch: (input, init) => fetch(input, { ...init, redirect: "error", cache: "no-store", signal: AbortSignal.timeout(20_000) }) } });
  if (command === "configure") {
    const key = process.env.POST_STORAGE_KEY;
    if (!key || !/^[a-f0-9]{64}$/.test(key)) throw new Error("Falta POST_STORAGE_KEY de 32 bytes hexadecimales.");
    const { error } = await client.rpc("configure_post_storage_key", { p_hash: createHash("sha256").update(key).digest("hex") });
    if (error) throw new Error("No se pudo registrar el hash. Comprobá las migraciones y que no haya cargas pendientes.");
    console.log("Hash de acceso a imágenes registrado; no se imprimió la clave.");
    return;
  }
  const { data, error } = await client.rpc("post_cleanup_candidates");
  if (error || !Array.isArray(data)) throw new Error("No se pudieron identificar cargas abandonadas.");
  for (let index = 0; index < data.length; index += 50) {
    const { error: removalError } = await client.storage.from("post-photos").remove(data.slice(index, index + 50));
    if (removalError) throw new Error("Limpieza incompleta; se puede volver a ejecutar sin borrar publicaciones confirmadas.");
  }
  console.log(`Limpieza completada: ${data.length} rutas abandonadas revisadas.`);
}

main().catch((error) => { console.error(error.message); process.exitCode = 1; });
