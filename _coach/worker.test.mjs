import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import worker from './worker.mjs';

const origin='https://high-school-essays.codinglu.tw';
const request=(body, site=origin)=>new Request('https://example.com/v1/ask',{
  method:'POST', headers:{Origin:site,'Content-Type':'application/json','Content-Length':Buffer.byteLength(JSON.stringify(body))},body:JSON.stringify(body)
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
