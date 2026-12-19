import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle } from './worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const env={
  ACCESS_TEAM:'fake-aztekk-test',ACCESS_AUD:'test-audience',ADMIN_EMAIL:'owner@example.test',
  ASSETS:{fetch:async()=>new Response('public static storefront')},
  DB:{prepare(sql){const q=db.prepare(sql);return {all:async()=>({results:q.all()}),bind:(...p)=>({run:async()=>q.run(...p)})}}}
};
const keys=await crypto.subtle.generateKey({name:'RSASSA-PKCS1-v1_5',modulusLength:2048,
publicExponent:new Uint8Array([1,0,1]),hash:'SHA-256'},true,['sign','verify']);
const jwk={...await crypto.subtle.exportKey('jwk',keys.publicKey),kid:'test-key'};
const fetcher=async url=>{
  assert.equal(url,'https://fake-aztekk-test.cloudflareaccess.com/cdn-cgi/access/certs');
  return Response.json({keys:[jwk]});
};
const enc=x=>Buffer.from(x).toString('base64url');
async function auth(changes={}){
  const header=enc(JSON.stringify({alg:'RS256',kid:'test-key'}));
  const payload=enc(JSON.stringify({iss:'https://fake-aztekk-test.cloudflareaccess.com',aud:['test-audience'],
    exp:Math.floor(Date.now()/1000)+600,email:'owner@example.test',...changes}));
  const msg=header+'.'+payload;
  const sig=await crypto.subtle.sign('RSASSA-PKCS1-v1_5',keys.privateKey,new TextEncoder().encode(msg));
  return msg+'.'+enc(Buffer.from(sig));
}
const owner=await auth();
const origin='https://aztekkdigital.com';
const query=(path,token,options={},e=env)=>handle(new Request(origin+path,{
  ...options,headers:{...(token?{'Cf-Access-Jwt-Assertion':token}:{}),...options.headers}
}),e,fetcher);
test('public static assets stay public; no dashboard without configuration or sign-in',async()=>{
  assert.equal(await (await query('/')).text(),'public static storefront');
  for(const path of ['/admin','/admin/','/admin/index.html','/api/admin/clients']){
    assert.equal((await query(path)).status,401);
    assert.equal((await query(path,owner,{},{})).status,503);
  }
});
test('valid login renders no-store, non-indexable dashboard; account or audience mismatch denied',async()=>{
  for(const change of [{email:'other@example.test'},{aud:['different']},{exp:1}]){
    assert.equal((await query('/admin',await auth(change))).status,401);
  }
  const ui=await query('/admin',owner);
  assert.match(await ui.text(),/DIGITAL HQ/);
  assert.equal(ui.headers.get('Cache-Control'),'private, no-store');
  assert.match(ui.headers.get('X-Robots-Tag'),/noindex/);
  assert.equal((await handle(new Request('https://preview.example.test/admin',{headers:{'Cf-Access-Jwt-Assertion':owner}}),env,fetcher)).status,404);
});
test('owner can create and update a client; write checks and input validation hold',async()=>{
  const path='/api/admin/clients', id=crypto.randomUUID(), data={id,name:'Sample Bakery',status:'New lead',quote:'149.00',deposit:'75.00'};
  const header={'Content-Type':'application/json','X-Aztekk-Admin':'1',Origin:origin};
  const send=(body,h=header)=>query(path,owner,{method:'POST',headers:h,body:JSON.stringify(body)});
  assert.equal((await send(data,{...header,Origin:'https://other.example.test'})).status,403);
  assert.equal((await send({...data,deposit:'-1'})).status,400);
  assert.equal((await send(data)).status,200);
  assert.equal((await send({...data,status:'In development'})).status,200);
  const response=await query(path,owner);
  assert.deepEqual(await response.json(),[{...data,status:'In development'}]);
});
