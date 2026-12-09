/* eslint-disable @typescript-eslint/no-require-imports -- Conexiones HTTP simultáneas contra las fixtures SQL de SPEC12. */
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
const {createClient}=require('@supabase/supabase-js');
const actor='d2000000-0000-4000-8000-000000000001';
const parent='d2000000-0000-4000-8000-000000000003';
const options={auth:{persistSession:false,autoRefreshToken:false}};
const first=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,options);
const second=createClient(process.env.NEXT_PUBLIC_SUPABASE_URL,process.env.SUPABASE_SECRET_KEY,options);
async function command(client,operation,id,payload,actorId=actor,child=null) {
  const {data,error}=await client.rpc('invitation_command',{p_operation:operation,p_actor:actorId,p_id:id,p_child:child,p_payload:payload});
  assert.equal(error,null);
  return data;
}
async function main() {
  const action=process.argv[2];
  for(let n=100;n<104;n+=1) {
    const id=`d5000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
    if(action==='prepare') {
      const child=`d4000000-0000-4000-8000-${String(n).padStart(12,'0')}`;
      assert.equal((await command(first,'create',id,{requestId:randomUUID(),name:'SPEC12 Race Parent',email:'spec12-parent@example.invalid',relationship:'guardian',hash:'f'.repeat(64),ciphertext:'x'.repeat(80)},actor,child)).ok,true);
    } else {
      const operation=n<102?'cancel':'renew';
      const [accepted,changed]=await Promise.all([
        command(first,'accept',id,{hash:'f'.repeat(64)},parent),
        command(second,operation,id,{requestId:randomUUID(),hash:'a'.repeat(64),ciphertext:'x'.repeat(80)}),
      ]);
      assert.notEqual(accepted.ok,changed.ok,'Both acceptance and invalidation succeeded (or neither succeeded)');
    }
  }
  console.log(action==='prepare'?'SPEC12 race fixtures prepared':'SPEC12 concurrent acceptance versus cancellation/renewal: exclusive results passed');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
