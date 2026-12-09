/* eslint-disable @typescript-eslint/no-require-imports -- Código real sobre HTTP local; no utiliza ninguna clave real. */
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const {randomBytes}=require('node:crypto');

function load(file, dependencies={}, transport=fetch, environment={APP_URL:'http://localhost:3000',RESEND_API_KEY:'synthetic-test-key',INVITATION_ENCRYPTION_KEY:randomBytes(32).toString('hex')}) {
  const loadedModule={exports:{}};
  const code=ts.transpileModule(fs.readFileSync(file,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
  vm.runInNewContext(code,{module:loadedModule,exports:loadedModule.exports,require:name=>name==='server-only'?{}:dependencies[name]??require(name),Buffer,URL,AbortSignal,fetch:transport,
    process:{env:environment}});
  return loadedModule.exports;
}

async function main() {
  const endpoint='http://127.0.0.1:4903/resend';
  const email=load('app/lib/email/invitation.ts',{},(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    return fetch(`${endpoint}/emails`,options);
  });
  const crypto=load('app/lib/invitations/crypto.ts');
  const id='e5000000-0000-4000-8000-000000000001';
  const token=crypto.createInvitationToken();
  assert.equal(token.length,43);
  const message=email.buildInvitationEmail('synthetic@example.invalid','<Parent>','Test daycare',id,token);
  assert.match(message.html,/&lt;Parent&gt;/);
  assert.equal(new URL(message.html.match(/href="([^"]+)"/)[1]).search,'');
  assert.equal(message.text.includes('SPEC12 Fictional Child'),false);
  const encrypted=crypto.encryptInvitation(JSON.stringify(message),id);
  assert.equal(encrypted.includes(token),false);
  assert.equal(crypto.decryptInvitation(encrypted,id),JSON.stringify(message));
  assert.throws(()=>crypto.decryptInvitation(encrypted,'different-id'));
  for(const [mode,status] of [['success','accepted'],['json','unknown'],['html','unknown'],['denied','failed'],['timeout','unknown'],['lost','unknown']]) {
    await fetch(`${endpoint}/mode/${mode}`);
    const result=await email.sendInvitationEmail(message,`test-${mode}`);
    assert.equal(result.status,status,mode);
    assert.equal((await (await fetch(`${endpoint}/stats`)).json()).attempts,1,'Transport retried automatically');
  }
  const before=await (await fetch(`${endpoint}/stats`)).json();
  await fetch(`${endpoint}/mode/success`);
  const retry=await email.sendInvitationEmail(message,'test-lost');
  assert.equal(retry.status,'accepted');
  assert.equal((await (await fetch(`${endpoint}/stats`)).json()).deliveries,before.deliveries,'Idempotent retry duplicated email');
  console.log('SPEC12 email: encryption, AAD, escaped HTML, fragment link, real HTTP, errors/timeouts, lost response and idempotent manual retry passed');
}
module.exports={load};
if(require.main===module) main().catch(error=>{console.error(error.message);process.exitCode=1;});
