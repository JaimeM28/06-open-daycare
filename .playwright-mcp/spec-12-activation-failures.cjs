/* eslint-disable @typescript-eslint/no-require-imports -- Pérdidas de respuesta inyectadas después de operaciones reales. */
const assert=require('node:assert/strict');
const {randomUUID,randomBytes,createHash}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const {load}=require('./spec-12-email-check.cjs');
const emails=['spec12-partial-auth@example.invalid','spec12-partial-accept@example.invalid'];

async function main() {
  const env=process.env;
  const adminClient=createClient(env.NEXT_PUBLIC_SUPABASE_URL,env.SUPABASE_SECRET_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  const {data:listed,error:listedError}=await adminClient.auth.admin.listUsers({perPage:1000});
  assert.equal(listedError,null);
  if(process.argv[2]==='cleanup') {
    for(const user of listed.users.filter(user=>emails.includes(user.email))) assert.equal((await adminClient.auth.admin.deleteUser(user.id)).error,null);
    console.log('SPEC12 partial-failure accounts cleaned');return;
  }
  assert.equal(listed.users.some(user=>emails.includes(user.email)),false,'Fixture account already exists');
  for(let index=0;index<2;index+=1) {
    const id=randomUUID();const token=randomBytes(32).toString('base64url');const password=`${randomBytes(24).toString('base64url')}Aa1!`;
    const {data,error}=await adminClient.rpc('invitation_command',{p_operation:'create',p_actor:'d2000000-0000-4000-8000-000000000001',p_id:id,p_child:'d4000000-0000-4000-8000-000000000001',
      p_payload:{requestId:randomUUID(),name:'SPEC12 Partial Fixture',email:emails[index],relationship:'guardian',hash:createHash('sha256').update(token).digest('hex'),ciphertext:'x'.repeat(80)}});
    assert.equal(error,null);assert.equal(data.ok,true);
    const config=load('utils/supabase/config.ts',{},fetch,env);
    const realTransport=load('utils/supabase/fetch.ts');let drop=true;
    const transport={supabaseFetch:async(input,options)=>{
      const response=await realTransport.supabaseFetch(input,options);
      if(index===0 && drop && String(input).endsWith('/auth/v1/admin/users') && options?.method==='POST' && response.ok) {
        drop=false;throw new TypeError('Synthetic lost Auth response');
      }
      return response;
    }};
    const admin=load('utils/supabase/admin.ts',{'./config':config,'./fetch':transport},fetch,env);
    const repository=load('app/lib/invitations/repository.ts',{'@/utils/supabase/admin':admin},fetch,env);
    const wrapped={invitationCommand:async(...args)=>{
      const result=await repository.invitationCommand(...args);
      if(index===1 && drop && args[0]==='accept' && result.ok) {drop=false;throw new Error('Synthetic lost acceptance response');}
      return result;
    }};
    const activation=load('app/lib/invitations/activation.ts',{
      '@/utils/supabase/admin':admin,'@/utils/supabase/config':config,'@/utils/supabase/fetch':transport,
      './crypto':load('app/lib/invitations/crypto.ts',{},fetch,env),'./repository':wrapped,'./model':load('app/lib/invitations/model.ts'),
    },fetch,env);
    const first=await activation.acceptParentInvitation(`${id}.${token}`,password,password);
    assert.equal(drop,false,'Failure injection did not execute');
    if(index===1) assert.equal(first.success,false,'Lost acceptance response incorrectly confirmed');
    const recovered=await activation.acceptParentInvitation(`${id}.${token}`,password,password);
    assert.equal(recovered.success,true,recovered.message);
  }
  console.log('SPEC12 partial failures: Auth-created response lost and accepted transaction response lost recovered with same password and no replacement accounts');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
