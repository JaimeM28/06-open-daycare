/* eslint-disable @typescript-eslint/no-require-imports -- Fixtures efímeras, sin correo ni credenciales en archivos. */
const http = require('node:http');
const { randomUUID, randomBytes, createHash } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');
const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const secret = process.env.SUPABASE_SECRET_KEY;
const accounts = {};
const suffix = randomUUID();
const email = `spec12-new-${suffix}@example.invalid`;
const password = `${randomBytes(24).toString('base64url')}Aa1!`;

async function main() {
  if (url !== 'https://wedsjbooobwsizvxzbnu.supabase.co') throw new Error('Unexpected project');
  const admin = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } });
  const fixtures = await (await fetch('http://127.0.0.1:3198/status')).json();
  const actor = fixtures.find(a => a.label === 'admin');
  const parent = await (await fetch('http://127.0.0.1:3198/parent')).json();
  for (const kind of ['new', 'existing', 'pending']) {
    const token = randomBytes(32).toString('base64url');
    const id = randomUUID();
    const { data, error } = await admin.rpc('invitation_command', {
      p_operation: 'create', p_actor: actor.id, p_id: id, p_child: 'e4000000-0000-4000-8000-000000000001',
      p_payload: { requestId: randomUUID(), name: `SPEC12 ${kind}`, email: kind === 'new' ? email : parent.email, relationship: 'guardian',
        hash: createHash('sha256').update(token).digest('hex'), ciphertext: 'synthetic-not-an-email'.repeat(4),
        ...(kind === 'pending' ? { email: `spec12-pending-${suffix}@example.invalid` } : {}) },
    });
    if(error || !data?.ok) throw new Error('Cannot prepare invitation fixture');
    accounts[kind] = { credential: `${id}.${token}`, email: kind === 'new' ? email : parent.email, password: kind === 'new' ? password : parent.password, id };
  }
  http.createServer(async (request, response) => {
    response.setHeader('Cache-Control', 'no-store');
    response.setHeader('Content-Type', 'application/json');
    try {
      if(request.url === '/cleanup' && request.method === 'POST') {
        const { data, error } = await admin.auth.admin.listUsers({perPage:1000});
        if(error) throw error;
        const user = data.users.find(user => user.email === email);
        if(user) { const result = await admin.auth.admin.deleteUser(user.id); if(result.error) throw result.error; }
        response.end('{"cleaned":true}');
      } else if (accounts[request.url.slice(1)]) response.end(JSON.stringify(accounts[request.url.slice(1)]));
      else { response.writeHead(404).end('{}'); }
    } catch { response.writeHead(500).end('{"cleaned":false}'); }
  }).listen(3197, '127.0.0.1', () => console.log('SPEC12 fixtures ready; tokens/passwords only in memory; no email sent'));
}
main().catch(() => { console.error('SPEC12 fixture preparation failed'); process.exitCode=1; });
