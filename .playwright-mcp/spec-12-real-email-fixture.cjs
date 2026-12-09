/* eslint-disable @typescript-eslint/no-require-imports -- Fixture de envío real autorizado; credenciales únicamente en memoria. */
const http = require('node:http');
const { randomUUID, randomBytes } = require('node:crypto');
const { createClient } = require('@supabase/supabase-js');

async function main() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if(url !== 'https://wedsjbooobwsizvxzbnu.supabase.co') throw new Error('Unexpected project');
  const response = await fetch(`${url}/rest/v1/daycares?select=id,name&order=name&limit=1`, {headers:{apikey:secret},redirect:'error',signal:AbortSignal.timeout(10000)});
  const rows = await response.json();
  if(!response.ok || rows.length !== 1) throw new Error('Daycare unavailable');
  const email = `spec12-real-mail-${randomUUID()}@example.invalid`;
  const password = `${randomBytes(24).toString('base64url')}Aa1!`;
  const admin = createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
  const created = await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{role:'admin',daycare_id:rows[0].id},user_metadata:{full_name:'SPEC12 Envío autorizado'}});
  if(created.error) throw new Error('Cannot create test actor');
  const client = createClient(url,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,{auth:{persistSession:false,autoRefreshToken:false}});
  if((await client.auth.signInWithPassword({email,password})).error) throw new Error('Cannot authenticate test actor');
  const room = await client.from('rooms').insert({daycare_id:rows[0].id,name:'SPEC12 Prueba de correo'}).select('id').single();
  if(room.error) throw new Error('Cannot create test room');
  const child = await client.from('children').insert({room_id:room.data.id,full_name:'Niño ficticio — prueba de invitación',birth_date:'2020-01-01',enrolled_at:'2020-01-01'}).select('id').single();
  if(child.error) throw new Error('Cannot create test child');
  const record={actorId:created.data.user.id,roomId:room.data.id,childId:child.data.id,daycareId:rows[0].id};
  console.log(JSON.stringify({fixturePrepared:true,...record}));
  http.createServer(async(request,response)=>{
    response.setHeader('Content-Type','application/json');response.setHeader('Cache-Control','no-store');
    if(request.url==='/credentials') response.end(JSON.stringify({email,password,...record}));
    else if(request.url==='/record') response.end(JSON.stringify(record));
    else if(request.url==='/signout' && request.method==='POST') {await client.auth.signOut({scope:'global'});response.end('{"signedOut":true}');}
    else response.writeHead(404).end('{}');
  }).listen(3196,'127.0.0.1');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
