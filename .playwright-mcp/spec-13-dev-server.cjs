const { spawn } = require("node:child_process");
const path = require("node:path");

const port = process.env.SPEC13_PORT || "3123";
const child = spawn(process.execPath, [path.resolve(__dirname, "../node_modules/next/dist/bin/next"), "dev", "--port", port], {
  cwd: path.resolve(__dirname, ".."), stdio: "inherit", env: { ...process.env,
    NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:4904/supabase", NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "sb_publishable_simulation",
    SUPABASE_URL: "http://127.0.0.1:4904/supabase", SUPABASE_SECRET_KEY: "synthetic-disabled",
    SUPABASE_DB_PASSWORD: "", RESEND_API_KEY: "synthetic-disabled", INVITATION_ENCRYPTION_KEY: "0".repeat(64),
    APP_URL: `http://localhost:${port}`, POST_STORAGE_KEY: "f".repeat(64),
  },
});
child.on("exit", (code) => { process.exitCode = code ?? 1; });
process.on("SIGINT", () => child.kill("SIGINT"));
process.on("SIGTERM", () => child.kill("SIGTERM"));
