import test, {mock,after,beforeEach} from 'node:test';
import {generateKeyPair, exportJWK, SignJWT} from 'jose';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';

const origin='https://codinglu.tw';
const {privateKey,publicKey} = await generateKeyPair('RS256');
const key = {...await exportJWK(publicKey),kid:'test',alg:'RS256',use:'sig'};
const root='https://firestore.googleapis.com/v1/projects/codinglu-members/databases/(default)/documents/';
const access=allow=>Response.json({fields:{essays:{booleanValue:allow},main:{booleanValue:!allow}}});
let permission;
beforeEach(()=>{permission=()=>access(true)});
mock.method(globalThis,'fetch',async (url,init)=>{
  if (String(url).startsWith(root)) {
    const path=String(url).slice(root.length);
    assert.ok(path==='siteAccess/test-member'||path==='siteAccessConfig/defaults');
    assert.equal(init.headers.Authorization,member);
    assert.equal(init.redirect,'manual');
    assert.equal(init.cache,'no-store');
    return permission(path);
  }
  assert.equal(String(url),'https://www.googleapis.com/service_accounts/v1/jwk/securetoken@system.gserviceaccount.com');
  return Response.json({keys:[key]});
});
after(()=>mock.restoreAll());
const now=Math.floor(Date.now()/1000);
const token=async (overrides={})=>'Bearer '+await new SignJWT({
  iss:'https://securetoken.google.com/codinglu-members',aud:'codinglu-members',sub:'test-member',
  iat:now,exp:now+300,auth_time:now-10,firebase:{sign_in_provider:'google.com'},...overrides
}).setProtectedHeader({alg:'RS256',kid:'test'}).sign(privateKey);
const member=await token();
const request=(body, site=origin, auth=member)=>new Request('https://example.com/v1/ask',{
  method:'POST', headers:{Authorization:auth,Origin:site,'Content-Type':'application/json','Content-Length':Buffer.byteLength(JSON.stringify(body))},body:JSON.stringify(body)
});
const basic={stage:0,values:['午休排隊','校內']};
function setup(){
  const sql=new DatabaseSync(':memory:');
  sql.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
  const env={DB:{prepare:q=>({first:()=>sql.prepare(q).get()})},LIMIT:{limit:()=>({success:true})},AI:{run:()=>({choices:[{message:{content:'你想觀察哪幾天的排隊情形？'}}]})}};
  return {env,sql};
}
test('validates origin, payload and personal contact info before inference',async()=>{
  const {env,sql}=setup();
  assert.equal((await worker.fetch(request(basic,'https://example.org'),env)).status,403);
  for(const body of [{stage:5,values:[]},{stage:1,values:['abc']},{stage:0,values:['','abc']},{stage:0,values:['x'.repeat(241),'']}]){
    assert.equal((await worker.fetch(request(body),env)).status,400);
  }
  assert.equal((await worker.fetch(request({stage:0,values:['abc@abc.com','']}),env)).status,422);
  assert.equal(sql.prepare('select count(*) as n from coach_usage').get().n,0);
});
test('three stages, no arbitrary generated passages or rate-limit bypass',async()=>{
  const {env,sql}=setup();
  for(const body of [basic,{stage:1,values:['範例','比較兩組','問卷','比例']},{stage:2,values:['午休','學校','分鐘','要等多久？']}]){
    const resp=await worker.fetch(request(body),env);
    assert.equal(resp.status,200);
    assert.equal(resp.headers.get('Access-Control-Allow-Origin'),origin);
  }
  env.AI.run=()=>({response:'這是你的文章。'});
  assert.equal((await worker.fetch(request(basic),env)).status,502);
  sql.exec('UPDATE coach_usage SET calls=240');
  assert.equal((await worker.fetch(request(basic),env)).status,429);
  assert.equal(sql.prepare('select calls from coach_usage').get().calls,240);
});

test('only signed-in CodingLu members can use the allowance',async()=>{
  const {env,sql}=setup();
  const preflight=await worker.fetch(new Request('https://example.com/v1/ask',{method:'OPTIONS',headers:{Origin:origin}}),env);
  assert.equal(preflight.status,204);
  assert.match(preflight.headers.get('Access-Control-Allow-Headers'),/Authorization/);
  for (const auth of ['', 'Bearer invalid', await token({aud:'unrelated'}), await token({exp:now-10}),
    await token({firebase:{sign_in_provider:'anonymous'}}),await token({user_id:'other'}),
    await token({sub:'..'}),await token({sub:'one/two'})]) {
    assert.equal((await worker.fetch(request(basic,origin,auth),env)).status,401);
  }
  assert.equal((await worker.fetch(request(basic,'https://high-school-essays.codinglu.tw'),env)).status,403);
  assert.equal(sql.prepare('select count(*) as n from coach_usage').get().n,0);
});

test('rechecks essay permission before consuming quota on every AI request',async()=>{
  const {env,sql}=setup();
  const infer=mock.method(env.AI,'run');
  const call=async status=>assert.equal((await worker.fetch(request(basic),env)).status,status);
  await call(200);
  permission=()=>access(false);
  await call(403);
  permission=()=>access('true');
  await call(403);
  permission=()=>new Response(null,{status:307});
  await call(503);
  permission=()=>new Response(null,{status:503});
  await call(503);
  for (const allowNew of [false,true]) {
    permission=path=>path==='siteAccessConfig/defaults'
      ? Response.json({fields:{allowNew:{booleanValue:allowNew}}})
      : Response.json({error:{status:'NOT_FOUND'}},{status:404});
    await call(allowNew ? 200 : 403);
  }
  permission=()=>access(true);
  await call(200);
  assert.equal(infer.mock.callCount(),3);
  assert.equal(sql.prepare('select calls from coach_usage').get().calls,3);
  sql.close();
});
