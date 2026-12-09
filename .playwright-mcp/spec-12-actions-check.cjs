/* eslint-disable @typescript-eslint/no-require-imports -- Acciones y base reales; correo por simulador HTTP sin envíos externos. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const {load}=require('./spec-12-email-check.cjs');

async function main() {
  const fixture=await (await fetch('http://127.0.0.1:3198/admin')).json();
  const client=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  assert.equal((await client.auth.signInWithPassword({email:fixture.email,password:fixture.password})).error,null);
  const env={...process.env,RESEND_API_KEY:'synthetic-test-key'};
  const config=load('utils/supabase/config.ts',{},fetch,env);
  const transport=load('utils/supabase/fetch.ts');
  const admin=load('utils/supabase/admin.ts',{'./config':config,'./fetch':transport},fetch,env);
  const repository=load('app/lib/invitations/repository.ts',{'@/utils/supabase/admin':admin},fetch,env);
  const crypto=load('app/lib/invitations/crypto.ts',{},fetch,env);
  const model=load('app/lib/invitations/model.ts');
  const email=load('app/lib/email/invitation.ts',{},(url,options)=>{
    assert.equal(url,'https://api.resend.com/emails');
    return fetch('http://127.0.0.1:4903/resend/emails',options);
  },env);
  const access=load('app/lib/auth/access-context.ts');
  let invalidations=0;
  const actions=load('app/lib/invitations/actions.ts',{
    'next/cache':{revalidatePath:()=>{invalidations+=1;}},'@/app/lib/auth/access':{getAccess:()=>access.readAccess(client)},
    '@/utils/supabase/server':{createClient:async()=>client},'@/app/lib/email/invitation':email,'./crypto':crypto,'./repository':repository,'./model':model,
  },fetch,env);
  const childId='e4000000-0000-4000-8000-000000000001';
  try {
    await fetch('http://127.0.0.1:4903/resend/mode/success');
    const input={childId,name:'SPEC12 Action Fixture',email:`spec12-action-${randomUUID()}@example.invalid`,relationship:'mother',requestId:randomUUID()};
    const result=await actions.createParentInvitation(input);
    assert.equal(result.success,true,result.message);
    const before=await (await fetch('http://127.0.0.1:4903/resend/stats')).json();
    assert.equal((await actions.createParentInvitation(input)).success,true);
    assert.equal((await (await fetch('http://127.0.0.1:4903/resend/stats')).json()).attempts,before.attempts,'Action retry resent confirmed email');
    const {data:invitation,error}=await client.from('invitations').select('id,email').eq('child_id',childId).eq('email',input.email).single();
    assert.equal(error,null);
    const parallelInput={...input,requestId:randomUUID(),email:`spec12-action-${randomUUID()}@example.invalid`};
    const concurrent=await Promise.all([actions.createParentInvitation(parallelInput),actions.createParentInvitation(parallelInput)]);
    assert.ok(concurrent.some(result=>result.success),'Concurrent creation had no successful result');
    const {data:duplicates,error:duplicatesError}=await client.from('invitations').select('id').eq('child_id',childId).eq('email',parallelInput.email);
    assert.equal(duplicatesError,null);
    assert.equal(duplicates.length,1,'Concurrent creation duplicated invitation');
    assert.equal((await actions.manageParentInvitation(invitation.id,'cancel',randomUUID())).success,true);
    const invalid=await actions.createParentInvitation({...input,requestId:randomUUID(),email:'invalid'});
    assert.equal(invalid.success,false);
    await fetch('http://127.0.0.1:4903/resend/mode/json');
    const uncertain=await actions.createParentInvitation({...input,requestId:randomUUID(),email:`spec12-action-${randomUUID()}@example.invalid`});
    assert.equal(uncertain.success,false);
    assert.equal(uncertain.saved,true,'Uncertain send did not preserve invitation');
    assert.ok(invalidations>=3);
    console.log('SPEC12 actions: real Auth/RLS/RPC, saved email through HTTP simulator, idempotent/concurrent submission, cancel and preserved failed delivery passed');
  } finally {await client.auth.signOut({scope:'local'});}
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
