import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {atlasBackground} from './atlas-background.mjs';
import { handle } from './worker.mjs';
import { atlasHost,sanitizeAtlas,serveAtlasLive,sanitizeFomo,sanitizeFinance,sanitizeLeviathan,sanitizeDiagnostics } from './atlas-live.mjs';

const secret='fixture-not-a-real-admin-credential-55720';
const token='a'.repeat(43);
const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
const env={HQ_ADMIN_PASSWORD:secret,DB:{prepare(sql){return {async all(){return {results:[]};},bind(value){return {
  async first(){return sql.includes('SELECT 1 FROM hq_sessions')&&value===hash?{one:1}:null;},
  async all(){return {results:[]};}
};}};}},ASSETS:{fetch(){return new Response('public fixture');}}};
const cookie='__Host-aztekk_hq='+token;
function req(path,{signed=true,method='GET',host='aztekkdigital.com'}={}){
  return handle(new Request('https://'+host+path,{method,headers:signed?{Cookie:cookie}:{}}),env);
}
test('unlisted page, JS, CSS and data do not render without a session',async()=>{
  for(const route of ['/admin/atlas','/admin/atlas/','/admin/atlas/index.html']){
    const result=await req(route,{signed:false});
    assert.equal(result.status,303);
    assert.equal(result.headers.get('location'),'/admin/');
    assert.equal(await result.text(),'');
  }
  for(const route of ['atlas.css','atlas.js','snapshot','not-found']){
    const result=await req('/admin/atlas/'+route,{signed:false});
    assert.equal(result.status,401);
    assert.ok(result.headers.get('cache-control').includes('no-store'));
  }
});
test('signed-in preview assets and samples; stale scenario has no forecast',async()=>{
  let result=await req('/admin/atlas/');
  assert.match(await result.text(),/Sample · WebSocket/);
  assert.equal(result.headers.get('x-robots-tag'),'noindex, nofollow');
  result=await req('/admin/atlas/atlas.js');
  assert.match(result.headers.get('content-type'),/javascript/);
  assert.doesNotThrow(()=>new Script(awaitedJs));
  for(const mode of ['socket','rest','stale']){
    const body=await (await req('/admin/atlas/snapshot?scenario='+mode)).json();
    assert.equal(body.mode,'preview');
    assert.equal(body.scenario,mode);
    assert.ok(body.series.length>30);
    assert.equal(body.yes===null,mode==='stale');
  }
  assert.equal((await req('/admin/atlas/snapshot?scenario=constructor')).status,400);
  assert.equal((await req('/admin/atlas/snapshot',{method:'POST'})).status,405);
  assert.equal((await req('/admin/atlas/atlas.js',{host:'other.example'})).status,404);
  assert.equal(await (await req('/admin/atlas/snapshot',{method:'HEAD'})).text(),'');
});
test('public path and existing HQ client API stay unchanged; HQ CSP hashes still match',async()=>{
  assert.equal(await (await req('/',{signed:false})).text(),'public fixture');
  assert.deepEqual(await (await req('/admin/api/clients')).json(),[]);
  const r=await req('/admin/'), h=r.headers.get('content-security-policy'), body=await r.text();
  assert.match(body,/Open Atlas preview/);
  for(const tag of ['style','script']){
    const block=body.match(new RegExp('<'+tag+'>([\\s\\S]*?)</'+tag+'>'))[1];
    assert.ok(h.includes('sha256-'+createHash('sha256').update(block).digest('base64')));
  }
});
const awaitedJs=await (await req('/admin/atlas/atlas.js')).text();
test('browser controls update the chart, range, fallback label and stale estimate',async()=>{
  const cells=new Map();
  const mock=()=>({textContent:'',style:{},dataset:{},value:'',attrs:{},children:[],classList:{toggle(){}},firstElementChild:{lastChild:{}},lastElementChild:{lastChild:{}},
    setAttribute(k,v){this.attrs[k]=v;},append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},addEventListener(event,cb){this[event]=cb;}});
  const doc={addEventListener(){},getElementById(id){if(!cells.has(id))cells.set(id,mock());return cells.get(id);},createElementNS(){return mock();}};
  const get=doc.getElementById.bind(doc);
  get('scenario').value='socket';get('range').value='60';
  const context={document:doc,AbortController,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},performance,fetch:async path=>req(path),location:{assign(){assert.fail('session should be present');}}};
  const pending=new Script(awaitedJs).runInNewContext(context);
  await pending;
  assert.equal(get('prob').textContent,'YES 62% · NO 38.0%');
  assert.match(get('chart').attrs['aria-label'],/60 points/);
  get('scenario').value='rest';await get('scenario').change();
  assert.match(get('source').textContent,/REST fallback/);
  get('range').value='30';await get('range').change();
  assert.match(get('chart').attrs['aria-label'],/30 points/);
  get('scenario').value='stale';await get('scenario').change();
  assert.equal(get('prob').textContent,'—');
  assert.match(get('movement').textContent,/held/);
});

test('live proxy allowlists HTTPS and discards stale values', async()=>{
  const origin="https://aztekk-fixture.onrender.com";
  const privateEnv={ATLAS_HQ_BACKEND_ORIGIN:origin,ATLAS_HQ_SERVICE_TOKEN:"fake-only-token-1234567890-1234567890"};
  assert.deepEqual(atlasHost({ATLAS_HQ_BACKEND_ORIGIN:" "+origin+" ",ATLAS_HQ_SERVICE_TOKEN:"\n"+privateEnv.ATLAS_HQ_SERVICE_TOKEN+"\n"}),atlasHost(privateEnv));
  assert.equal(atlasHost({...privateEnv,ATLAS_HQ_BACKEND_ORIGIN:"http://aztekk-fixture.onrender.com"}),null);
  assert.equal(atlasHost({...privateEnv,ATLAS_HQ_BACKEND_ORIGIN:"https://aztekk-fixture.onrender.com.example/"}),null);
  assert.equal((await req('/admin/atlas/live',{signed:false})).status,401);
  const now=Date.now();
  const snap={schema:1,mode:"live",asset:"BTC",transport:"rest",observed_at_ms:now-500,
    market:{asset:"BTC",ticker:"KXBTC15M-FIXTURE",target:"45000",open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},experimental:{yes:.62},
    index:{status:"fresh",source_ms:now-1500,value:45030,series:[{time_ms:now-1500,value:45030}]}};
  assert.equal(sanitizeAtlas(snap,"BTC",now).yes,.62);
  const stale={...snap,index:{...snap.index,source_ms:now-3501}};
  assert.equal(sanitizeAtlas(stale,"BTC",now).yes,null);
  const url=new URL("https://aztekkdigital.com/admin/atlas/live?asset=BTC");
  const mocked=async(target,init)=>{
    assert.equal(target,origin+"/v1/oracle?asset=BTC");
    assert.equal(init.redirect,"manual");
    assert.equal(init.headers["X-Atlas-HQ-Service-Token"],privateEnv.ATLAS_HQ_SERVICE_TOKEN);
    assert.equal(init.headers.Authorization,undefined);
    return Response.json({...snap,accidental_secret:"not forwarded"});
  };
  const result=await serveAtlasLive(new Request(url),url,privateEnv,{},mocked);
  assert.equal(result.status,200);assert.ok(!(await result.text()).includes("not forwarded"));
  let calls=0;
  const redirected=await serveAtlasLive(new Request(url),url,privateEnv,{},async(_,init)=>{
    calls++;assert.equal(init.redirect,"manual");
    return new Response(null,{status:302,headers:{Location:"https://unrelated.invalid/"}});
  });
  assert.equal(calls,1);
  assert.match((await redirected.json()).error,/redirected/);
  const noTicks=await serveAtlasLive(new Request(url),url,privateEnv,{},async()=>Response.json({error:"No fresh snapshot"},{status:503}));
  assert.equal((await noTicks.json()).error,"Waiting for a fresh BTC snapshot");
});

test('native workspace never embeds Streamlit and uses only authenticated local Oracle routes',async()=>{
 const page=await req('/admin/atlas/'), html=await page.text();
 assert.match(html,/aria-label="Atlas terminal"/);
 assert.match(html,/Open old Atlas separately/);
 assert.doesNotMatch(html,/<iframe\b/i);
 assert.match(page.headers.get('content-security-policy'),/frame-src 'none'/);
 const js=await (await req('/admin/atlas/atlas.js')).text();
 assert.doesNotThrow(()=>new Script(js));
 assert.doesNotMatch(js,/streamlit\.app|createElement\('iframe'\)/);
 assert.ok(js.includes("by('diagnostics').hidden=!live||spot;"));
 assert.match(js,/watchAssets=\{BTC:'live',ETH:'eth',SOL:'sol',XRP:'xrp'\}/);
 assert.match(js,/fetch\('\/admin\/atlas\/live\?asset='\+asset/);
});

test('scanner flags stale rows and opens the correct native chart',async()=>{
 const calls=[], nodes=new Map(), timers=[];
 const mock=()=>({textContent:'',style:{},dataset:{},value:'',hidden:false,attrs:{},children:[],classList:{toggle(){}},firstElementChild:{lastChild:{}},lastElementChild:{lastChild:{}},
 setAttribute(k,v){this.attrs[k]=v;},append(...a){this.children.push(...a);},replaceChildren(...a){this.children=a;},addEventListener(){}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,mock());return nodes.get(id);};
 const document={addEventListener(){},getElementById:get,createElement:mock,createElementNS:mock};
 get('scenario').value='socket';get('range').value='60';
 const context={document,AbortController,performance,setInterval:()=>0,clearInterval(){},setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){},
 fetch:async path=>{calls.push(path);if(path.includes('/live?')){
 const asset=path.split('asset=')[1];
 return Response.json({asset,value:45100,source_ms:Date.now(),valid_for_ms:asset==='BTC'?2500:0,status:asset==='BTC'?'fresh':'waiting'});
 }return req(path);},location:{assign(){assert.fail('session required');}}};
 await new Script(awaitedJs).runInNewContext(context);
 await new Script('full=true; runScanner()').runInNewContext(context);
 assert.deepEqual(calls.filter(x=>x.includes('/live?')).map(x=>x.split('=')[1]),['BTC','ETH','SOL','XRP']);
 assert.match(get('scanner').children[0].children[2].textContent,/^LIVE/);
 assert.match(get('scanner').children[1].children[2].textContent,/Waiting/);
 get('scanner').children[2].children[4].onclick();
 assert.equal(get('scenario').value,'sol');
 assert.equal(get('quick').attrs['aria-pressed'],'true');
 assert.match(get('scanner').children[0].children[2].textContent,/Delayed/);
});

test('private modules and wallpaper are not accessible while signed out',async()=>{
 for(const path of ['finance','fomo','background'])assert.equal((await req('/admin/atlas/'+path,{signed:false})).status,401);
 for(const path of ['finance','fomo'])assert.equal((await req('/admin/atlas/'+path,{method:'POST'})).status,405);
});
test('Finance and FOMO proxy suppress stale data and drop unrecognized fields',()=>{
 const now=Date.now(),iso=t=>new Date(t).toISOString();
 const series={ticker:'KXSP50015M',title:'Index',sources:['Official'],private:'not forwarded'};
 const base={schema:1,mode:'read-only',series,updated_at_ms:now};
 const market={ticker:'KXSP50015M-FIX',open:iso(now-300000),close:iso(now+600000),observed:iso(now-20000),status:'REST snapshot',yes_bid:.50};
 assert.equal(sanitizeFinance({...base,contracts:[market]},now).contracts[0].yes_bid,null);
 assert.equal(sanitizeFinance({...base,contracts:[{...market,observed:iso(now-500)}]},now).contracts[0].yes_bid,.50);
 assert.equal(sanitizeFinance(base,now+20001),null);
 const scan={status:'partial',as_of:iso(now),filter:'all',counts:{all:1,candidate:0},pools:[{address:'3'.repeat(44),name:'Pool',liquidity:4500,private:'not forwarded'}]};
 assert.equal(sanitizeFomo(scan,'all',now).pools.length,1);
 assert.equal(sanitizeFomo(scan,'all',now+90001),null);
 assert.ok(!JSON.stringify(sanitizeFomo(scan,'all',now)).includes('not forwarded'));
});
test('wallpaper accepts signed-origin PNG only, stores bytes and never leaks to public paths',async()=>{
 const url='https://aztekkdigital.com/admin/atlas/background';
 const img=Uint8Array.of(137,80,78,71,13,10,26,10,0,0,0,13,73,72,68,82,0,0,0,1,0,0,0,1,0);
 let row;
 const db={prepare(sql){return {run:async()=>{},first:async()=>row,bind(mime,payload){return {run:async()=>{row={mime,payload};}};}};}};
 const body=(bytes=img,type='image/png')=>new Request(url,{method:'PUT',body:bytes,headers:{'Content-Type':type}});
 assert.equal((await atlasBackground(body(),db,{},false)).status,403);
 assert.equal((await atlasBackground(body(Uint8Array.of(1)),db,{},true)).status,415);
 assert.equal((await atlasBackground(body(),db,{},true)).status,200);
 const response=await atlasBackground(new Request(url),db,{'Cache-Control':'private, no-store'},false);
 assert.equal(response.headers.get('content-type'),'image/png');
 assert.deepEqual(new Uint8Array(await response.arrayBuffer()),img);
});

test('Leviathan shadow does not alter probability and drops expired tape data',()=>{
 const now=Date.now(),source={exchange:'Kalshi',status:'fresh',source_ms:now-1900,valid_for_ms:3000,large_count:2,windows:{5:{delta:99}},raw:'not forwarded'};
 const r=sanitizeLeviathan({mode:'shadow',forecast_weight:0,sources:[source,{...source,exchange:'Kraken',source_ms:now-4000}]},now);
 assert.equal(r.forecast_weight,0);assert.equal(r.sources[0].valid_for_ms,1100);
 assert.equal(r.sources[0].delta,99);assert.equal(r.sources[1].status,'waiting');
 assert.ok(!JSON.stringify(r).includes('not forwarded'));
 assert.equal(sanitizeLeviathan({mode:'shadow',forecast_weight:1,sources:[source]},now),null);
});


test('Oracle research is owner-only and does not expose stale model comparisons', async()=>{
 assert.equal((await req('/admin/atlas/diagnostics?asset=BTC',{signed:false})).status,401);
 const now=Date.now(), base={schema:1,mode:'research_only',asset:'BTC',ticker:'KXBTC15M-FIXTURE',source_ms:now-400,valid_for_ms:2500,forecast_weight:0,
 diagnostics:{feed:{reference:'BRTI'},prime:{independent_models:{Gaussian:.5}},apex:{layers:{Leviathan:{quality:'Shadow',unrecognized:'never forwarded'}}}}};
 const d=sanitizeDiagnostics(base,'BTC',now);
 assert.equal(d.models.Gaussian,.5);assert.equal(d.layers[0].name,'Leviathan');
 assert.ok(!JSON.stringify(d).includes('never forwarded'));
 assert.equal(sanitizeDiagnostics({...base,forecast_weight:1},'BTC',now),null);
 assert.equal(sanitizeDiagnostics(base,'BTC',now+3000),null);
});
