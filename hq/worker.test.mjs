import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { handle } from './worker.mjs';
const db=new DatabaseSync(':memory:');
db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'));
const env={HQ_ADMIN_PASSWORD:'testing-only-long-password-never-use-in-production',
 ASSETS:{fetch:async()=>new Response('public assets')},
 DB:{prepare(sql){let p=[];const q=db.prepare(sql);return {
   bind(...v){p=v;return this;},
   first:async()=>q.get(...p)??null, all:async()=>({results:q.all(...p)}), run:async()=>q.run(...p)
 }},batch:async stmts=>Promise.all(stmts.map(s=>s.run()))}
};
const origin='https://aztekkdigital.com', api='/admin/api/clients';
const req=(p,o={},e=env)=>handle(new Request(origin+p,o),e);
const enter=(password=env.HQ_ADMIN_PASSWORD,from=origin)=>req('/admin/login',{
 method:'POST',headers:{Origin:from},body:new URLSearchParams({password})
});
test('storefront unrestricted, admin closed without secret; logged-out requests never get customer data',async()=>{
 assert.equal(await (await req('/')).text(),'public assets');
 assert.equal((await req(api)).status,401);
 assert.match(await (await req('/admin/')).text(),/Dashboard password/);
 for(const p of ['/admin','/admin/','/admin/index.html','/admin/login','/admin/logout',api])
   assert.equal((await req(p,{}, {...env,HQ_ADMIN_PASSWORD:''})).status,503);
 assert.equal((await handle(new Request('https://preview.example.test/admin/'),env)).status,404);
 assert.equal((await enter('wrong')).status,401);
 assert.equal((await enter(env.HQ_ADMIN_PASSWORD,'https://other.example.test')).status,403);
});
test('owner sign-in, saves edits, rotation invalidates session, and sign-out revokes session',async()=>{
 const login=await enter();assert.equal(login.status,303);
 const header=login.headers.get('Set-Cookie');assert.match(header,/Secure; HttpOnly; SameSite=Strict/);
 const Cookie=header.split(';')[0];
 const ui=await req('/admin/',{headers:{Cookie}});assert.match(await ui.text(),/DIGITAL HQ/);
 assert.equal(ui.headers.get('cache-control'),'private, no-store');
 assert.equal(ui.headers.get('referrer-policy'),'same-origin');
 const atlas=await req('/admin/atlas/',{headers:{Cookie}});
 assert.equal(atlas.status,200);
 assert.equal(atlas.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
 const headers={Cookie,Origin:origin,'X-Aztekk-Admin':'1','Content-Type':'application/json'};
 const c={id:crypto.randomUUID(),name:'Sample Bakery',status:'New lead',quote:'149.00',deposit:'75.00'};
 const save=(body,h=headers)=>req(api,{method:'POST',headers:h,body:JSON.stringify(body)});
 assert.equal((await save(c,{...headers,Origin:'https://other.example.test'})).status,403);
 assert.equal((await save({...c,deposit:'-1'})).status,400);
 assert.equal((await save(c)).status,200); c.status='Completed';assert.equal((await save(c)).status,200);
 assert.deepEqual(await (await req(api,{headers:{Cookie}})).json(),[c]);
 const rotated={...env,HQ_ADMIN_PASSWORD:'another-testing-only-simulated-password'};
 assert.equal((await req(api,{headers:{Cookie}},rotated)).status,401);
 assert.equal((await req('/admin/logout',{method:'POST',headers:{Cookie,Origin:origin}})).status,303);
 assert.equal((await req(api,{headers:{Cookie}})).status,401);
});
test('high volume login is limited by the database',async()=>{
 db.exec('DELETE FROM hq_login_limit');
 for(let i=0;i<30;i++)assert.equal((await enter('incorrect')).status,401);
 assert.equal((await enter('incorrect')).status,429);
});
