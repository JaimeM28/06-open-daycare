const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");

const files = new Map([
  ["schema", "supabase/migrations/20261210205424_create_posts.sql"],
  ["operations", "supabase/migrations/20261210205436_post_operations_and_storage.sql"],
  ["schema-test", "supabase/tests/posts.test.sql"],
  ["operations-test", "supabase/tests/post-operations.test.sql"],
  ["identity-fix", "supabase/migrations/20261210213407_fix_post_session_identity.sql"],
]);
http.createServer((request, response) => {
  const file = files.get(request.url.slice(1));
  response.setHeader("Cache-Control", "no-store");
  if (!file) { response.writeHead(404).end(); return; }
  response.setHeader("Content-Type", "text/plain; charset=utf-8");
  response.end(fs.readFileSync(path.resolve(__dirname, "..", file), "utf8"));
}).listen(3195, "127.0.0.1", () => console.log("SPEC13 SQL source bridge: loopback only, four allowlisted files, no credentials"));
