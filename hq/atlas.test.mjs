import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac,createHash} from 'node:crypto';
import {Script} from 'node:vm';
import {atlasBackground} from './atlas-background.mjs';
import { handle } from './worker.mjs';
import { JSDOM } from 'jsdom';
import { atlasHost,sanitizeAtlas,serveAtlasLive,sanitizeFomo,sanitizeFinance,sanitizeLeviathan,sanitizeDiagnostics,sanitizeAdvisor,kalshiFee,kalshiNetEv,cappedQuarterKelly } from './atlas-live.mjs';
import { serveAtlas, confirmationPassed, tradeCallLabel, maxPlusEvAskCents, clampBankrollUsd, suggestedTicketSize, kalshiMarketUrl, livePollDelay, atlasRapPlaylist, atlasRapEmbedUrl, pickAtlasRapVideo } from './atlas.mjs';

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
  for(const route of ['atlas.css','atlas.js','lightweight-charts.js','snapshot','scoreboard.json','atmosphere.json','not-found']){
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
  result=await req('/admin/atlas/lightweight-charts.js');
  assert.match(result.headers.get('content-type'),/javascript/);
  assert.match(await result.text(),/TradingView Lightweight Charts/);
  assert.equal((await req('/admin/atlas/lightweight-charts.js',{host:'other.example'})).status,404);
  assert.equal(await (await req('/admin/atlas/lightweight-charts.js',{method:'HEAD'})).text(),'');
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
  const context={document:doc,AbortController,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},performance,fetch:async path=>String(path).includes('/atmosphere.json')?Response.json({holiday:'christmas',holiday_label:'Holiday',weather:'clear',condition:'Clear',temp_f:48,city:'',is_day:true}):req(path),location:{assign(){assert.fail('session should be present');}}};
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
test('live Oracle refresh does not blank the estimate during the normal poll gap',async()=>{
  const cells=new Map();
  const mock=()=>({textContent:'',style:{},dataset:{},value:'',hidden:false,checked:true,attrs:{},children:[],classList:{toggle(){}},firstElementChild:{lastChild:{}},lastElementChild:{lastChild:{}},
    setAttribute(k,v){this.attrs[k]=v;},append(...children){this.children.push(...children);},
    replaceChildren(...children){this.children=children;},addEventListener(event,cb){this[event]=cb;}});
  const doc={hidden:false,addEventListener(){},getElementById(id){if(!cells.has(id))cells.set(id,mock());return cells.get(id);},createElement:mock,createElementNS:mock};
  const get=doc.getElementById.bind(doc);
  get('scenario').value='live';get('range').value='60';
  let reads=0;
  const context={document:doc,AbortController,setTimeout,clearTimeout,setInterval:()=>0,clearInterval(){},performance,
    fetch:async path=>{
      if(String(path).includes('/live?')){
        reads++;
        if(reads>1)await new Promise(r=>setTimeout(r,250));
        const now=Date.now();
        return Response.json({mode:'live',status:'fresh',asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:47555.94,value:47416.14,
          source_ms:now,valid_for_ms:700,remaining:532000,yes:0.219,lean:'NO',transport:'websocket',
          series:[{time_ms:now,value:47416.14}],book:{},leviathan:null});
      }
      if(String(path).includes('/atmosphere.json'))return Response.json({holiday:'christmas',holiday_label:'Holiday',weather:'clear',condition:'Clear',temp_f:48,city:'',is_day:true});
      return req(path);
    },location:{assign(){assert.fail('session should be present');}}};
  await new Script(awaitedJs).runInNewContext(context);
  get('scenario').value='live';
  await get('scenario').change();
  assert.equal(get('prob').textContent,'YES 21.9% · NO 78.1%');
  assert.equal(get('lean').textContent,'NO');
  await new Promise(r=>setTimeout(r,850));
  assert.equal(get('prob').textContent,'YES 21.9% · NO 78.1%','estimate should stay visible while the next read is in flight');
  assert.notEqual(get('reason').textContent,'Waiting for another fresh tick.');
  assert.doesNotMatch(get('movement').textContent,/Forecast paused/);
  await new Promise(r=>setTimeout(r,400));
  assert.ok(reads>=2);
  assert.equal(get('prob').textContent,'YES 21.9% · NO 78.1%');
  assert.match(awaitedJs,/livePollDelay/);
  assert.match(awaitedJs,/expireLive/);
  doc.hidden=true;
  await new Script('refresh()').runInNewContext(context);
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
  const five=sanitizeAtlas({...snap,observed_at_ms:now-5000,index:{status:"fresh",source_ms:now-5000,value:45030,series:[{time_ms:now-5000,value:45030}]}},"BTC",now);
  assert.equal(five.status,"fresh");
  assert.equal(five.yes,.62);
  assert.ok(five.valid_for_ms>0);
  const stale={...snap,observed_at_ms:now-11000,index:{status:"fresh",source_ms:now-11000,value:45030,series:[{time_ms:now-11000,value:45030}]}};
  assert.equal(sanitizeAtlas(stale,"BTC",now),null);
  const aged=sanitizeAtlas({...snap,index:{status:"fresh",source_ms:now-11000,value:45030,series:[{time_ms:now-11000,value:45030}]}},"BTC",now);
  assert.equal(aged.status,"waiting");
  assert.equal(aged.yes,null);
  assert.equal(aged.valid_for_ms,0);
  const skewed=sanitizeAtlas({...snap,observed_at_ms:now+1500,index:{status:"fresh",source_ms:now+1500,value:45030,series:[{time_ms:now+1500,value:45030}]}},"BTC",now);
  assert.equal(skewed.status,"fresh");
  assert.equal(sanitizeAtlas({...snap,index:{status:"fresh",source_ms:now+2001,value:45030,series:[{time_ms:now+2001,value:45030}]}},"BTC",now).status,"waiting");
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
 assert.match(html,/<iframe\b[^>]*id="bgVideo"/);
 assert.match(html,/allow="autoplay; encrypted-media; picture-in-picture"/);
 assert.match(html,/referrerpolicy="strict-origin-when-cross-origin"/);
 assert.match(html,/name="referrer" content="strict-origin-when-cross-origin"/);
 assert.equal(page.headers.get('referrer-policy'),'strict-origin-when-cross-origin');
 assert.equal((await req('/admin/atlas/atlas.css')).headers.get('referrer-policy'),'strict-origin-when-cross-origin');
 assert.equal((await req('/admin/atlas/atlas.js')).headers.get('referrer-policy'),'strict-origin-when-cross-origin');
 assert.equal((await req('/admin/')).headers.get('referrer-policy'),'same-origin');
 assert.doesNotMatch(html,/<iframe\b[^>]*streamlit/i);
 assert.match(html,/Open old Atlas separately/);
 assert.match(html,/id="fxToggle"/);
 assert.match(html,/id="fxLayer"/);
 assert.match(html,/data-fx="on"/);
 assert.match(html,/lightweight-charts\.js/);
 assert.match(html,/Charting by TradingView Lightweight Charts/);
 assert.match(page.headers.get('content-security-policy'),/frame-src https:\/\/www\.youtube-nocookie\.com/);
 assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);
 assert.match(page.headers.get('content-security-policy'),/style-src 'self'/);
 assert.match(page.headers.get('content-security-policy'),/frame-ancestors 'none'/);
 assert.doesNotMatch(page.headers.get('content-security-policy'),/unsafe-inline|tradingview|unpkg|cdn|frame-src 'none'/);
 const js=await (await req('/admin/atlas/atlas.js')).text();
 assert.doesNotThrow(()=>new Script(js));
 assert.doesNotMatch(js,/streamlit\.app/);
 assert.ok(js.includes("by('diagnostics').hidden=!live||spot;"));
 assert.match(js,/watchAssets=\{BTC:'live',ETH:'eth',SOL:'sol',XRP:'xrp'\}/);
 assert.match(js,/fetch\('\/admin\/atlas\/live\?asset='\+asset/);
});

function scannerHarness({fetchLive,timers}={}){
 const calls=[], nodes=new Map();
 const mock=()=>({textContent:'',style:{},dataset:{},value:'',hidden:false,attrs:{},children:[],classList:{toggle(){}},firstElementChild:{lastChild:{}},lastElementChild:{lastChild:{}},
 setAttribute(k,v){this.attrs[k]=v;},append(...a){this.children.push(...a);},replaceChildren(...a){this.children=a;},addEventListener(){}});
 const get=id=>{if(!nodes.has(id))nodes.set(id,mock());return nodes.get(id);};
 const document={hidden:false,addEventListener(){},getElementById:get,createElement:mock,createElementNS:mock};
 get('scenario').value='socket';get('range').value='60';
 const context={document,AbortController,performance,setInterval:()=>0,clearInterval(){},
 setTimeout:timers?.setTimeout??setTimeout,clearTimeout:timers?.clearTimeout??clearTimeout,
 fetch:async (path,init)=>{calls.push(path);if(String(path).includes('/live?'))return fetchLive(path,init);return req(path);},
 location:{assign(){assert.fail('session required');}}};
 return {calls,get,document,context,liveCalls:()=>calls.filter(x=>String(x).includes('/live?'))};
}
async function waitFor(check,ms=1500){
 const start=Date.now();
 while(Date.now()-start<ms){if(check())return;await new Promise(r=>setTimeout(r,15));}
 assert.fail('timed out waiting for scanner state');
}
test('scanner flags stale rows and opens the correct native chart',async()=>{
 const timers=[];
 const {calls,get,context,liveCalls}=scannerHarness({
  timers:{setTimeout(fn){timers.push(fn);return timers.length;},clearTimeout(){}},
  fetchLive:async path=>{
   const asset=path.split('asset=')[1];
   return Response.json({asset,value:45100,source_ms:Date.now(),valid_for_ms:asset==='BTC'?2500:0,status:asset==='BTC'?'fresh':'waiting'});
  }
 });
 await new Script(awaitedJs).runInNewContext(context);
 await new Script('full=true; runScanner()').runInNewContext(context);
 await waitFor(()=>liveCalls().length===4&&/^LIVE/.test(get('scanner').children[0].children[2].textContent));
 assert.deepEqual(liveCalls().map(x=>x.split('=')[1]),['BTC','ETH','SOL','XRP']);
 assert.match(get('scanner').children[0].children[2].textContent,/^LIVE/);
 assert.match(get('scanner').children[1].children[2].textContent,/Waiting/);
 get('scanner').children[2].children[4].onclick();
 assert.equal(get('scenario').value,'sol');
 assert.equal(get('quick').attrs['aria-pressed'],'true');
 assert.match(get('scanner').children[0].children[2].textContent,/LIVE|Delayed/);
 assert.doesNotMatch(awaitedJs,/setTimeout\(runScanner,2200\)/);
 assert.doesNotMatch(awaitedJs,/Promise\.all\(Object\.entries\(scanCards\)/);
 assert.match(awaitedJs,/c\.timer=setTimeout\(\(\)=>refreshMarket\(asset\),1000\)/);
});
test('each Oracle market refreshes on its own loop without waiting for slower markets',async()=>{
 let releaseEth;
 const ethGate=new Promise(resolve=>{releaseEth=resolve;});
 const counts={BTC:0,ETH:0,SOL:0,XRP:0};
 const {get,context,liveCalls}=scannerHarness({
  fetchLive:async path=>{
   const asset=path.split('asset=')[1];
   counts[asset]++;
   if(asset==='ETH'&&counts.ETH===1)await ethGate;
   return Response.json({asset,value:45100,source_ms:Date.now(),valid_for_ms:2500,status:'fresh',ticker:'KX'+asset+'15M-FIXTURE'});
  }
 });
 await new Script(awaitedJs).runInNewContext(context);
 await new Script('full=true; runScanner()').runInNewContext(context);
 await waitFor(()=>counts.BTC>=1&&counts.SOL>=1&&counts.XRP>=1&&/^LIVE/.test(get('scanner').children[0].children[2].textContent));
 assert.equal(counts.ETH,1);
 await waitFor(()=>counts.BTC>=2,2200);
 assert.ok(counts.BTC>=2,'BTC should refresh again while ETH is still in flight');
 assert.equal(counts.ETH,1);
 assert.match(get('scanner').children[0].children[2].textContent,/^LIVE/);
 releaseEth();
 await waitFor(()=>counts.ETH>=1&&/^LIVE/.test(get('scanner').children[1].children[2].textContent));
 await new Script('stopScanner()').runInNewContext(context);
 const afterStop=liveCalls().length;
 await new Promise(r=>setTimeout(r,1100));
 assert.equal(liveCalls().length,afterStop);
});
test('scanner stop, hidden tab and view switch abort in-flight market reads',async()=>{
 const pending=[];
 const {document,get,context,liveCalls}=scannerHarness({
  fetchLive:(path,init)=>new Promise((resolve,reject)=>{
   const abort=()=>reject(Object.assign(new Error('aborted'),{name:'AbortError'}));
   if(init?.signal?.aborted)return abort();
   init?.signal?.addEventListener('abort',abort,{once:true});
   pending.push({path,resolve,signal:init?.signal});
  })
 });
 await new Script(awaitedJs).runInNewContext(context);
 await new Script('full=true; runScanner()').runInNewContext(context);
 await waitFor(()=>liveCalls().length===4&&pending.length===4);
 await new Script('stopScanner()').runInNewContext(context);
 assert.ok(pending.every(p=>p.signal.aborted));
 assert.match(get('scanner').children[0].children[2].textContent,/Waiting|Delayed/);
 const stopped=liveCalls().length;
 await new Promise(r=>setTimeout(r,1100));
 assert.equal(liveCalls().length,stopped);

 pending.length=0;
 await new Script('runScanner()').runInNewContext(context);
 await waitFor(()=>pending.length===4);
 document.hidden=true;
 await new Script('stopScanner()').runInNewContext(context);
 assert.ok(pending.every(p=>p.signal.aborted));
 const hidden=liveCalls().length;
 await new Promise(r=>setTimeout(r,1100));
 assert.equal(liveCalls().length,hidden);

 document.hidden=false;
 pending.length=0;
 await new Script('runScanner()').runInNewContext(context);
 await waitFor(()=>pending.length===4);
 await new Script("setTerminal('finance')").runInNewContext(context);
 assert.ok(pending.every(p=>p.signal.aborted));
 const switched=liveCalls().length;
 await new Promise(r=>setTimeout(r,1100));
 assert.equal(liveCalls().length,switched);
 await new Script('stopFinance()').runInNewContext(context);
});

test('private modules and wallpaper are not accessible while signed out',async()=>{
 for(const path of ['finance','fomo','background','fomo-paper.json','paper/reset','fomo-paper/reset','paper/config','fomo-paper/config'])assert.equal((await req('/admin/atlas/'+path,{signed:false})).status,401);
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

test('sanitizeAtlas passes PR #82 radar fields and stays backward compatible',()=>{
 const now=Date.now();
 const snap={schema:1,mode:'live',asset:'BTC',transport:'websocket',observed_at_ms:now-200,
  market:{asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:'45000',open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},
  experimental:{yes:.62,lean:'YES',reversal:'YES dominant'},
  index:{status:'fresh',source_ms:now-400,value:45030,series:[{time_ms:now-400,value:45030}]},
  book:{time:now-200,yes_bid:.48,yes_ask:.52,no_bid:.47,no_ask:.51}};
 const plain=sanitizeAtlas(snap,'BTC',now);
 assert.equal(plain.yes,.62);
 assert.equal(plain.pre_reversal,null);
 assert.equal(plain.bocpd,null);
 assert.equal(plain.early_warning,false);
 assert.equal(plain.advisor,null);
 const rich=sanitizeAtlas({...snap,
  pre_reversal:{score:.71,signed:-.4,target_side:'NO',early_warning:true,components:3,bocpd:.66,jump:.22,secret:'drop'},
  bocpd:{score:.66,changepoint_probability:.7,run_length_collapse:.4,map_run_length:3,extra:'drop'},
  early_warning:true,jump_share:.22,lead_lag:1.25,
  confirmed:{meta_label:.74,conformal_nonconformity:.21,reversal_aware:true,status:'eligible',pick:'YES',reason:'Eligible',note:'drop'},
  ev:{yes:.08,no:-.04},kelly:{yes:.03,no:0},
  accidental_secret:'not forwarded'},'BTC',now);
 assert.equal(rich.pre_reversal.score,.71);
 assert.equal(rich.pre_reversal.target_side,'NO');
 assert.equal(rich.bocpd.score,.66);
 assert.equal(rich.early_warning,true);
 assert.equal(rich.jump_share,.22);
 assert.equal(rich.lead_lag,1.25);
 assert.equal(rich.confirmed.meta_label,.74);
 assert.equal(rich.confirmed.status,'eligible');
 assert.equal(rich.confirmed.eligible,true);
 assert.equal(rich.confirmed.pick,'YES');
 assert.equal(rich.confirmed.reason,'Eligible');
 assert.equal(rich.ev.yes,.08);
 assert.equal(rich.kelly.yes,.03);
 assert.ok(!JSON.stringify(rich).includes('not forwarded'));
 assert.ok(!JSON.stringify(rich).includes('drop'));
 const nested=sanitizeAtlas({...snap,experimental:{...snap.experimental,pre_reversal:{score:.5,early_warning:false,target_side:'YES'},bocpd:{score:.2}},
  factors:{measured:{'Jump detection':{value:.18},'Lead-lag':{value:-0.4}}}},'BTC',now);
 assert.equal(nested.pre_reversal.score,.5);
 assert.equal(nested.jump_share,.18);
 assert.equal(nested.lead_lag,-0.4);
});

test('sanitizeAtlas keeps a quiet Kalshi book and top-level PR #83 EV/Kelly fields',()=>{
 const now=Date.now();
 const snap={schema:1,mode:'live',asset:'BTC',transport:'websocket',observed_at_ms:now-200,
  market:{asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:'45000',open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},
  experimental:{yes:.62,lean:'YES'},
  index:{status:'fresh',source_ms:now-400,value:45030,series:[{time_ms:now-400,value:45030}]},
  book:{time:now-12000,book_age_ms:12000,yes_bid:.48,yes_ask:.52,no_bid:.47,no_ask:.51,volume:880,volume_time:now-12000},
  ev_yes:.08,ev_no:-.03,kelly_yes:.025,kelly_no:0};
 const live=sanitizeAtlas(snap,'BTC',now);
 assert.equal(live.book.yes_bid,.48);
 assert.equal(live.book.yes_ask,.52);
 assert.equal(live.book.no_bid,.47);
 assert.equal(live.book.no_ask,.51);
 assert.equal(live.book.book_age_ms,12000);
 assert.equal(live.book.volume,880);
 assert.ok(live.book.ttl>0);
 assert.equal(live.ev.yes,.08);
 assert.equal(live.ev.no,-.03);
 assert.equal(live.kelly.yes,.025);
 assert.equal(live.kelly.no,0);
 const timeless=sanitizeAtlas({...snap,book:{time:null,yes_bid:.41,yes_ask:.44,no_bid:.55,no_ask:.58}},'BTC',now);
 assert.equal(timeless.book.yes_ask,.44);
 assert.equal(timeless.book.book_age_ms,null);
});

function advisorFixture(extra={}){
 return {locked_call:'YES',locked_at_ms:Date.now()-1000,action:'ENTER_YES',
  reasons:['Smart-money YES drift (+4.5¢)','Spread 3.0¢'],
  sit_out_flags:{chop_box:false,flat_open:false,thin_session:false,wide_spread:false,low_volume:false},
  market_flow:{yes_open_mid:.48,yes_drift_cents:4.5,smart_money:'YES',spread_cents:3,volume:120},
  session_utc_hour:14,open_move_pct:.08,secret:'drop',...extra};
}
test('sanitizeAtlas validates advisor cleanly and rejects invalid enum values',()=>{
 const now=Date.now();
 const snap={schema:1,mode:'live',asset:'BTC',transport:'websocket',observed_at_ms:now-200,
  market:{asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:'45000',open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},
  experimental:{yes:.62,lean:'YES'},
  index:{status:'fresh',source_ms:now-400,value:45030,series:[{time_ms:now-400,value:45030}]}};
 assert.equal(sanitizeAtlas(snap,'BTC',now).advisor,null);
 const live=sanitizeAtlas({...snap,advisor:advisorFixture({
  reasons:['Smart-money YES drift (+4.5¢)','<script>alert(1)</script>','Flat open (<0.03%) · Wide spread (9.0¢)','x'.repeat(90),'fourth kept','also skipped'],
  sit_out_flags:{chop_box:true,flat_open:'yes',thin_session:1,wide_spread:true,low_volume:false,extra:true},
  market_flow:{yes_open_mid:.51,yes_drift_cents:-2.1,smart_money:'MAYBE',spread_cents:9,volume:120,secret:'drop'},
  locked_at_ms:-5,session_utc_hour:24,open_move_pct:'nope'
 })},'BTC',now);
 assert.equal(live.advisor.locked_call,'YES');
 assert.equal(live.advisor.action,'ENTER_YES');
 assert.equal(live.advisor.locked_at_ms,null);
 assert.deepEqual(live.advisor.reasons,['Smart-money YES drift (+4.5¢)','Flat open (<0.03%) · Wide spread (9.0¢)','x'.repeat(80),'fourth kept']);
 assert.equal(live.advisor.sit_out_flags.chop_box,true);
 assert.equal(live.advisor.sit_out_flags.flat_open,false);
 assert.equal(live.advisor.sit_out_flags.wide_spread,true);
 assert.equal(live.advisor.market_flow.yes_drift_cents,-2.1);
 assert.equal(live.advisor.market_flow.smart_money,null);
 assert.equal(live.advisor.market_flow.spread_cents,9);
 assert.equal(live.advisor.market_flow.volume,120);
 assert.equal(live.advisor.session_utc_hour,null);
 assert.equal(live.advisor.open_move_pct,null);
 assert.ok(!JSON.stringify(live).includes('drop'));
 assert.ok(!JSON.stringify(live).includes('script'));
 assert.equal(sanitizeAdvisor(advisorFixture({locked_call:'MAYBE'})),null);
 assert.equal(sanitizeAdvisor(advisorFixture({action:'ENTER'})),null);
 assert.equal(sanitizeAdvisor(advisorFixture({action:'SIT_OUT',locked_call:'SIT_OUT'})).action,'SIT_OUT');
 assert.equal(sanitizeAtlas({...snap,advisor:{locked_call:'YES',action:'HOLD'}},'BTC',now).advisor,null);
 assert.equal(sanitizeAtlas({...snap,experimental:{...snap.experimental,advisor:advisorFixture({action:'WAIT',locked_call:'NO'})}},'BTC',now).advisor.action,'WAIT');
});

test('Kalshi fee, net EV and capped quarter-Kelly match the live contract math',()=>{
 assert.equal(kalshiFee(.50),0.02);
 assert.equal(kalshiFee(.10),0.01);
 const ev=kalshiNetEv(.62,.50);
 assert.equal(Number(ev.toFixed(4)),0.10);
 const stake=cappedQuarterKelly(.62,.50);
 assert.ok(stake<=0.05);
 assert.equal(Number(stake.toFixed(4)),0.05);
 assert.equal(cappedQuarterKelly(.40,.50),0);
 assert.equal(kalshiNetEv(.62,null),null);
});

test('sanitizeAtlas maps backend confirmed_call status eligible onto confirmation flags',()=>{
 const now=Date.now();
 const snap={schema:1,mode:'live',asset:'BTC',transport:'websocket',observed_at_ms:now-200,
  market:{asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:'45000',open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},
  experimental:{yes:.72,lean:'YES'},
  index:{status:'fresh',source_ms:now-400,value:45030,series:[{time_ms:now-400,value:45030}]},
  confirmed_call:{status:'eligible',reason:'Eligible',meta_label:.74,conformal_nonconformity:.21,reversal_aware:true,pick:'YES',secret:'drop'},
  book:{time:now-200,yes_bid:.52,yes_ask:.54,no_bid:.46,no_ask:.48}};
 const live=sanitizeAtlas(snap,'BTC',now);
 assert.equal(live.confirmed.status,'eligible');
 assert.equal(live.confirmed.eligible,true);
 assert.equal(confirmationPassed(live.confirmed),true);
 assert.equal(tradeCallLabel('ENTER_YES',live.confirmed),'CONFIRMED YES');
 const abstain=sanitizeAtlas({...snap,confirmed_call:{status:'abstain',reason:'Building 10s confirmation',meta_label:.5,conformal_nonconformity:.3,reversal_aware:false}},'BTC',now);
 assert.equal(abstain.confirmed.eligible,false);
 assert.equal(tradeCallLabel('ENTER_YES',abstain.confirmed),'CALL YES');
 assert.ok(!JSON.stringify(live).includes('drop'));
});

test('Max +EV Ask, bankroll clamp and Quarter-Kelly ticket sizing',()=>{
 const ceiling=maxPlusEvAskCents(.72);
 assert.equal(Number.isInteger(ceiling),true);
 assert.ok(ceiling>=1&&ceiling<=99);
 const feeAt=a=>Math.ceil(0.07*(a/100)*(1-a/100)*100)/100;
 assert.ok(.72-ceiling/100-feeAt(ceiling)>0);
 if(ceiling<99)assert.ok(!(.72-(ceiling+1)/100-feeAt(ceiling+1)>0));
 assert.equal(maxPlusEvAskCents(.02),null);
 assert.equal(clampBankrollUsd(500),500);
 assert.equal(clampBankrollUsd(1),10);
 assert.equal(clampBankrollUsd(2_000_000),1000000);
 assert.equal(clampBankrollUsd('nope'),500);
 const sized=suggestedTicketSize(500,.025,.54);
 assert.equal(Number(sized.stakeUsd.toFixed(2)),12.5);
 assert.equal(sized.contracts,23);
 assert.equal(suggestedTicketSize(500,.20,.54).fraction,0.05);
 assert.equal(kalshiMarketUrl('BTC'),'https://kalshi.com/markets/kxbtc15m');
 assert.equal(kalshiMarketUrl('ETH'),'https://kalshi.com/markets/kxeth15m');
 assert.equal(kalshiMarketUrl('SOL'),'https://kalshi.com/markets/kxsol15m');
 assert.equal(kalshiMarketUrl('XRP'),'https://kalshi.com/markets/kxxrp15m');
 assert.equal(tradeCallLabel('WAIT'),'WAIT');
 assert.equal(tradeCallLabel('SIT_OUT'),'SIT OUT');
 assert.equal(tradeCallLabel('ENTER_NO',{pass:true,pick:'NO'}),'CONFIRMED NO');
});

function liveTick(extra={}){
 const now=Date.now();
 return {mode:'live',status:'fresh',asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:47555.94,value:47416.14,
  source_ms:now,valid_for_ms:2500,remaining:532000,yes:0.219,lean:'NO',transport:'websocket',
  series:[{time_ms:now,value:47416.14}],
  book:{ttl:2500,yes_bid:.20,yes_ask:.24,no_bid:.75,no_ask:.79,volume:1200},
  leviathan:null,...extra};
}
async function atlasDom(fetchLive,fetchScoreboard){
 const html=await serveAtlas(new Request('https://atlas.example/admin/atlas/'),new URL('https://atlas.example/admin/atlas/'),{}).text();
 const js=await serveAtlas(new Request('https://atlas.example/admin/atlas/atlas.js'),new URL('https://atlas.example/admin/atlas/atlas.js'),{}).text();
 const dom=new JSDOM(html,{url:'https://aztekkdigital.com/admin/atlas/',pretendToBeVisual:true,runScripts:'outside-only'});
 const {window}=dom;
 const intervals=[], timeouts=[];
 window.matchMedia=()=>({matches:true,addEventListener(){},addListener(){}});
 window.setInterval=(fn,ms)=>{const id=setInterval(fn,ms);intervals.push(id);return id;};
 window.setTimeout=(fn,ms)=>{const id=setTimeout(fn,ms);timeouts.push(id);return id;};
 window.fetch=async (path,init)=>{
  if(String(path).includes('/live?'))return fetchLive(path,init);
  if(String(path).includes('/spot'))return Response.json({price:45000,time:Date.now(),ttl:15000});
  if(String(path).includes('/background'))return new Response(null,{status:404});
  if(String(path).includes('/atmosphere.json'))return Response.json({holiday:'christmas',holiday_label:'Holiday',weather:'snow',condition:'Snow',temp_f:28,city:'Denver',is_day:false});
  if(String(path).includes('/scoreboard.json'))return fetchScoreboard?fetchScoreboard(path):Response.json({resolved:0,wins:0,losses:0,win_rate:null,sit_outs:0,streak:0,recent:[],latest_replay:null,paper:{starting_balance:500,balance:512.40,total_pnl:12.40,roi:0.0248,max_drawdown:4.2,trades:3,wins:2,losses:1,open_trades:1,recent_trades:[{asset:'BTC',locked_call:'YES',paper_stake:25,paper_pnl:8.1,open:false},{asset:'ETH',locked_call:'NO',paper_stake:18,paper_pnl:null,open:true}],enabled:true,sizing_mode:'kelly',fixed_stake:25}});
  if(String(path).includes('/fomo-paper.json'))return Response.json({starting_balance:500,cash:475,equity:508.2,total_pnl:8.2,open_positions:[{symbol:'BONK',entry_usd:25,unrealized_pct:0.04}],closed_trades:[{symbol:'WIF',exit_reason:'TAKE_PROFIT',pnl_usd:6.1}],rejections:[{symbol:'RUG',reason:'FREEZE_AUTHORITY'}],enabled:true,account:{starting_balance:500,cash:475,enabled:true}});
  if(String(path).includes('/paper/config')||String(path).includes('/fomo-paper/config')||String(path).includes('/paper/reset')||String(path).includes('/fomo-paper/reset')){
   const body=init?.body?JSON.parse(init.body):{};
   if(String(path).includes('/fomo-paper/'))return Response.json({ok:true,paper:{starting_balance:body.starting_balance||500,cash:body.starting_balance||500,equity:body.starting_balance||500,total_pnl:0,open_positions:[],closed_trades:[],rejections:[],enabled:body.enabled!==false,account:{enabled:body.enabled!==false}}});
   return Response.json({ok:true,paper:{starting_balance:body.starting_balance||500,balance:body.starting_balance||500,total_pnl:0,roi:0,max_drawdown:0,trades:0,wins:0,losses:0,open_trades:0,recent_trades:[],enabled:body.enabled!==false,sizing_mode:body.sizing_mode||'kelly',fixed_stake:body.fixed_stake||25}});
  }
  return req(String(path).startsWith('http')?new URL(path).pathname+new URL(path).search:path);
 };
 window.AbortController=AbortController;
 window.performance=performance;
 window.document.getElementById('scenario').value='live';
 window.document.getElementById('range').value='60';
 window.eval(js);
 const stop=()=>{
  Object.defineProperty(window.document,'hidden',{configurable:true,get:()=>true});
  window.document.dispatchEvent(new window.Event('visibilitychange'));
  for(const id of intervals)clearInterval(id);
  for(const id of timeouts)clearTimeout(id);
  window.close();
 };

 const change=()=>window.document.getElementById('scenario').dispatchEvent(new window.Event('change'));
 return {window,dom,stop,change,get:id=>window.document.getElementById(id)};
}
async function waitForText(get,id,pattern,ms=2500){
 const start=Date.now();
 while(Date.now()-start<ms){
  const text=get(id).textContent||'';
  if(pattern instanceof RegExp?pattern.test(text):text===pattern)return text;
  await new Promise(r=>setTimeout(r,20));
 }
 assert.fail('timed out waiting for '+id+' to match '+pattern+' (got '+JSON.stringify(get(id).textContent)+')');
}
function assertHeldCards(get,label){
 for(const id of ['prob','lean','clock','book']){
  assert.notEqual(get(id).textContent,'—',label+' blanked '+id);
  assert.notEqual(get(id).textContent,'',label+' emptied '+id);
 }
 assert.match(get('prob').textContent,/YES 21\.9%/);
 assert.equal(get('lean').textContent,'NO');
 assert.match(get('book').textContent,/YES 20\.0¢/);
}

test('jsdom live polls keep cards filled when every third read waits, 503s, errors, or returns yes null',async()=>{
 for(const kind of ['waiting','503','network','yes-null']){
  let reads=0;
  const {get,stop,change}=await atlasDom(async path=>{
   const asset=String(path).split('asset=')[1]||'BTC';
   if(asset!=='BTC')return Response.json(liveTick({asset,ticker:'KX'+asset+'15M-FIXTURE'}));
   reads++;
   if(reads%3===0){
    if(kind==='503')return Response.json({error:'Waiting for a fresh snapshot'},{status:503});
    if(kind==='network')throw new Error('network');
    if(kind==='waiting')return Response.json(liveTick({status:'waiting',valid_for_ms:0,yes:null,lean:null,value:null,source_ms:null,book:{}}));
    return Response.json(liveTick({yes:null,lean:null}));
   }
   return Response.json(liveTick());
  });
  try{
  await waitForText(get,'prob',/YES 21\.9%/);
  assertHeldCards(get,kind+' first');
  for(let i=0;i<6;i++){
   change();
   await new Promise(r=>setTimeout(r,50));
   if(/YES 21\.9%/.test(get('prob').textContent))assertHeldCards(get,kind+' poll '+reads);
  }
  const waitUntil=Date.now()+2500;
  while(Date.now()<waitUntil&&reads<6)await new Promise(r=>setTimeout(r,30));
  assert.ok(reads>=3,kind+' reached a third poll, got '+reads);
  assertHeldCards(get,kind+' after gaps');
  }finally{stop();}
 }
});

test('jsdom book timer and missing book keep the last Kalshi quote held',async()=>{
 let quote=true;
 const {get,stop,change}=await atlasDom(async path=>{
  const asset=String(path).split('asset=')[1]||'BTC';
  if(asset!=='BTC')return Response.json(liveTick({asset,ticker:'KX'+asset+'15M-FIXTURE'}));
  if(quote)return Response.json(liveTick({book:{ttl:80,yes_bid:.20,yes_ask:.24,no_bid:.75,no_ask:.79}}));
  return Response.json(liveTick({book:{}}));
 });
 try{
 await waitForText(get,'book',/YES 20\.0¢/);
 quote=false;
 await new Promise(r=>setTimeout(r,150));
 assert.notEqual(get('book').textContent,'—');
 assert.match(get('book').textContent,/YES 20\.0¢/);
 change();
 await new Promise(r=>setTimeout(r,80));
 assert.notEqual(get('book').textContent,'—');
 }finally{stop();}
});

test('jsdom scanner holds the previous contract price across a ticker change',async()=>{
 let ticker='KXBTC15M-ONE',fresh=true;
 const {window,get,stop}=await atlasDom(async path=>{
  const asset=String(path).split('asset=')[1];
  if(asset!=='BTC')return Response.json(liveTick({asset,ticker:'KX'+asset+'15M-FIXTURE'}));
  if(!fresh)return Response.json(liveTick({ticker,status:'waiting',valid_for_ms:0,value:null,source_ms:null,yes:null}));
  return Response.json(liveTick({ticker,value:ticker.endsWith('ONE')?45111:45222}));
 });
 try{
 get('full').onclick();
 const start=Date.now();
 while(Date.now()-start<2500&&!/\$45,111/.test(get('scanner').textContent+window.document.getElementById('scanner').children[0]?.children[1]?.textContent))
  await new Promise(r=>setTimeout(r,20));
 const price=()=>get('scanner').children[0].children[1].textContent;
 assert.match(price(),/45,111/);
 ticker='KXBTC15M-TWO';fresh=false;
 await new Promise(r=>setTimeout(r,1200));
 assert.match(price(),/45,111/);
 assert.notEqual(price(),'—');
 fresh=true;
 await new Promise(r=>setTimeout(r,1200));
 assert.match(price(),/45,222/);
 }finally{stop();}
});

test('jsdom radar panel shows warning, BOCPD and drivers, otherwise idle',async()=>{
 let rich=false;
 const {get,stop,change}=await atlasDom(async()=>Response.json(liveTick(rich?{
  pre_reversal:{score:.71,signed:-.4,target_side:'NO',early_warning:true,components:3},
  bocpd:{score:.66,changepoint_probability:.7},
  early_warning:true,jump_share:.22,lead_lag:1.2,
  leviathan:{mode:'shadow',forecast_weight:0,sources:[{exchange:'Kalshi',status:'fresh',source_ms:Date.now(),valid_for_ms:2500,delta:12,large_count:1,absorption:'Possible seller absorption',exhaustion:'Possible buying exhaustion',divergence:true}]}
 }:{})));
 try{
 await waitForText(get,'prob',/YES 21\.9%/);
 assert.equal(get('earlyBadge').textContent,'IDLE');
 assert.match(get('radarState').textContent,/idle/i);
 rich=true;
 change();
 const wait=Date.now()+2000;
 while(Date.now()<wait&&get('earlyBadge').textContent!=='EARLY WARNING')await new Promise(r=>setTimeout(r,20));
 assert.equal(get('earlyBadge').textContent,'EARLY WARNING');
 assert.match(get('warnDir').textContent,/NO/);
 assert.match(get('warnScore').textContent,/71%/);
 assert.match(get('bocpdScore').textContent,/66%/);
 assert.match(get('radarDrivers').textContent,/absorption/i);
 assert.match(get('edge').textContent,/YES EV/);
 assert.match(get('kelly').textContent,/Quarter-Kelly/);
 }finally{stop();}
});

test('jsdom advisor panel renders CALL YES and SIT OUT with Kalshi flow',async()=>{
 let mode='enter';
 const enter=advisorFixture();
 const sit=advisorFixture({
  locked_call:'SIT_OUT',action:'SIT_OUT',
  reasons:['Flat open (<0.03%) · Wide spread (9.0¢)'],
  sit_out_flags:{chop_box:false,flat_open:true,thin_session:false,wide_spread:true,low_volume:false},
  market_flow:{yes_open_mid:.5,yes_drift_cents:-2.1,smart_money:null,spread_cents:9,volume:120}
 });
 const {get,stop,change}=await atlasDom(async()=>Response.json(liveTick({advisor:mode==='enter'?enter:sit,yes:.72,lean:'YES',
  book:{ttl:2500,yes_bid:.52,yes_ask:.54,no_bid:.46,no_ask:.48,volume:1200},
  confirmed:{status:'abstain',eligible:false,reason:'Building 10s confirmation'},
  kelly:{yes:.025,no:0}})));
 try{
  await waitForText(get,'advisorAction','CALL YES');
  assert.equal(get('advisorLocked').textContent,'LOCKED: YES');
  assert.match(get('advisorReasons').textContent,/Smart-money YES drift \(\+4\.5¢\)/);
  assert.match(get('advisorFlow').textContent,/YES drift \+4\.5¢/);
  assert.match(get('advisorFlow').textContent,/Spread 3\.0¢/);
  assert.match(get('advisorFlow').textContent,/Vol 120/);
  assert.equal(get('advisorAction').dataset.action,'ENTER_YES');
  assert.equal(get('ticketAsk').textContent,'54.0¢');
  assert.match(get('ticketCeiling').textContent,/Max ask \d+¢/);
  assert.match(get('ticketStake').textContent,/\$12\.50 · 23 contracts/);
  assert.equal(get('kalshiLink').getAttribute('href'),'https://kalshi.com/markets/kxbtc15m');
  assert.equal(get('kalshiLink').getAttribute('target'),'_blank');
  assert.equal(get('kalshiLink').getAttribute('rel'),'noopener noreferrer');
  assert.match(get('ticketGates').textContent,/Gates pending/);
  mode='sit';
  change();
  await waitForText(get,'advisorAction','SIT OUT');
  assert.equal(get('advisorLocked').textContent,'LOCKED: SIT OUT');
  assert.match(get('advisorReasons').textContent,/Flat open \(<0\.03%\) · Wide spread \(9\.0¢\)/);
  assert.match(get('advisorFlow').textContent,/YES drift -2\.1¢/);
  assert.match(get('advisorFlow').textContent,/Spread 9\.0¢/);
  assert.match(get('advisorFlow').textContent,/Vol 120/);
  assert.equal(get('flagFlatOpen').hidden,false);
  assert.equal(get('flagWideSpread').hidden,false);
  assert.equal(get('flagChopBox').hidden,true);
  assert.equal(get('ticketAsk').textContent,'—');
  assert.equal(get('ticketCeiling').textContent,'—');
  assert.equal(get('ticketStake').textContent,'—');
 }finally{stop();}
});

test('jsdom trade ticket renders CONFIRMED YES, WAIT, and per-asset Kalshi links',async()=>{
 let mode='confirmed';
 const confirmed=advisorFixture();
 const wait=advisorFixture({action:'WAIT',reasons:['Spread still wide']});
 const {window,get,stop,change}=await atlasDom(async path=>{
  const asset=String(path).split('asset=')[1]||'BTC';
  return Response.json(liveTick({
   asset,ticker:'KX'+asset+'15M-FIXTURE',yes:.72,lean:'YES',
   book:{ttl:2500,yes_bid:.52,yes_ask:.54,no_bid:.46,no_ask:.48,volume:1200},
   advisor:mode==='wait'?wait:confirmed,
   confirmed:mode==='confirmed'?{status:'eligible',eligible:true,pick:'YES',reason:'Eligible'}:{status:'abstain',eligible:false,reason:'Spread too wide'},
   kelly:{yes:.025,no:0}
  }));
 });
 try{
  await waitForText(get,'advisorAction','CONFIRMED YES');
  assert.equal(get('advisorAction').dataset.tier,'confirmed');
  assert.equal(get('ticketAsk').textContent,'54.0¢');
  assert.match(get('ticketStake').textContent,/\$12\.50 · 23 contracts/);
  assert.equal(get('ticketGates').hidden,true);
  get('atlasBankroll').value='250';
  get('atlasBankroll').dispatchEvent(new window.Event('input'));
  assert.match(get('ticketStake').textContent,/\$6\.25 · 11 contracts/);
  mode='wait';
  change();
  await waitForText(get,'advisorAction','WAIT');
  assert.equal(get('ticketAsk').textContent,'—');
  get('scenario').value='eth';
  change();
  const waitLink=Date.now()+2000;
  while(Date.now()<waitLink&&get('kalshiLink').getAttribute('href')!=='https://kalshi.com/markets/kxeth15m')
   await new Promise(r=>setTimeout(r,20));
  assert.equal(get('kalshiLink').getAttribute('href'),'https://kalshi.com/markets/kxeth15m');
  get('scenario').value='sol';
  change();
  const waitSol=Date.now()+2000;
  while(Date.now()<waitSol&&get('kalshiLink').getAttribute('href')!=='https://kalshi.com/markets/kxsol15m')
   await new Promise(r=>setTimeout(r,20));
  assert.equal(get('kalshiLink').getAttribute('href'),'https://kalshi.com/markets/kxsol15m');
  get('scenario').value='xrp';
  change();
  const waitXrp=Date.now()+2000;
  while(Date.now()<waitXrp&&get('kalshiLink').getAttribute('href')!=='https://kalshi.com/markets/kxxrp15m')
   await new Promise(r=>setTimeout(r,20));
  assert.equal(get('kalshiLink').getAttribute('href'),'https://kalshi.com/markets/kxxrp15m');
  await new Promise(r=>setTimeout(r,40));
 }finally{stop();}
});

test('livePollDelay never returns 0 and keeps a minimum interval',()=>{
  assert.equal(livePollDelay(false,0),1000);
  assert.equal(livePollDelay(false,Date.now()),1000);
  assert.equal(livePollDelay(true,Date.now()),1500);
  assert.equal(livePollDelay(true,0),4000);
  for(const args of [[false,0],[false,1],[true,0],[true,1],[true,Date.now()]])
    assert.ok(livePollDelay(...args)>=1000);
  assert.doesNotMatch(awaitedJs,/left<=0\)return 0/);
  assert.match(awaitedJs,/function livePollDelay\(held=false,stamp=0\)/);
  assert.match(awaitedJs,/livePollDelay\(held,stamp\)/);
});

test('jsdom keeps a 5-second-old official tick LIVE and does not flash DELAYED after a slow poll',async()=>{
  const {get,stop}=await atlasDom(async()=>{
    await new Promise(r=>setTimeout(r,400));
    const now=Date.now();
    return Response.json(liveTick({
      source_ms:now-5000,valid_for_ms:200,yes:0.219,lean:'NO',
      series:[{time_ms:now-5000,value:47416.14}]
    }));
  });
  try{
    await waitForText(get,'status',/LIVE/);
    assert.notEqual(get('status').textContent,'DELAYED');
    assert.match(get('prob').textContent,/YES 21\.9%/);
    await new Promise(r=>setTimeout(r,500));
    assert.match(get('status').textContent,/LIVE/);
    assert.notEqual(get('status').textContent,'DELAYED');
  }finally{stop();}
});

test('live Oracle UI copy has no experimental estimate framing',async()=>{
 const html=await (await req('/admin/atlas/')).text();
 const js=await (await req('/admin/atlas/atlas.js')).text();
 for(const blob of [html,js]){
  assert.doesNotMatch(blob,/Experimental estimate/i);
  assert.doesNotMatch(blob,/Not a confirmed call/i);
  assert.doesNotMatch(blob,/Live lean · Experimental/i);
  assert.doesNotMatch(blob,/experimental estimates/i);
  assert.doesNotMatch(blob,/Kalshi 15-minute forecasts · read only/);
 }
 assert.match(html,/Kalshi 15-minute trade calls · manual execution/);
 assert.match(html,/MODEL PROBABILITY/);
 assert.match(html,/LIVE BIAS/);
 assert.match(html,/Atlas HQ · Trade signals · Manual execution on Kalshi/);
 assert.match(html,/id="tradeTicket"/);
 assert.match(html,/id="atlasBankroll"/);
 assert.match(html,/id="kalshiLink"/);
 assert.match(html,/id="paperGuiBrain"/);
 assert.match(html,/Brain &amp; Arena/);
 assert.doesNotMatch(html,/\sstyle="/);
 assert.doesNotMatch(html,/<script(?![^>]*src=)/);
});

test('jsdom waiting and 503 polls hold advisor text without flashing to em dash',async()=>{
 for(const kind of ['waiting','503']){
  let gap=false;
  const advisor=advisorFixture({
   locked_call:'SIT_OUT',action:'SIT_OUT',
   reasons:['Flat open (<0.03%) · Wide spread (9.0¢)'],
   sit_out_flags:{chop_box:false,flat_open:true,thin_session:false,wide_spread:true,low_volume:true},
   market_flow:{yes_open_mid:.5,yes_drift_cents:4.2,smart_money:'YES',spread_cents:3,volume:120}
  });
  const {get,stop,change}=await atlasDom(async()=>{
   if(gap){
    if(kind==='503')return Response.json({error:'Waiting for a fresh snapshot'},{status:503});
    return Response.json(liveTick({status:'waiting',valid_for_ms:0,yes:null,lean:null,value:null,source_ms:null,book:{},advisor:null}));
   }
   return Response.json(liveTick({advisor}));
  });
  try{
   await waitForText(get,'advisorAction','SIT OUT');
   assert.equal(get('advisorLocked').textContent,'LOCKED: SIT OUT');
   gap=true;
   change();
   const waitUntil=Date.now()+2000;
   while(Date.now()<waitUntil&&get('status').textContent!=='DELAYED')await new Promise(r=>setTimeout(r,20));
   assert.equal(get('status').textContent,'DELAYED',kind+' never entered delayed hold');
   for(const id of ['advisorAction','advisorLocked','advisorReasons','advisorFlow']){
    assert.notEqual(get(id).textContent,'—',kind+' blanked '+id);
    assert.notEqual(get(id).textContent,'',kind+' emptied '+id);
    assert.equal(get(id).classList.contains('held'),true,kind+' missing .held on '+id);
   }
   assert.equal(get('advisorHeld').hidden,false);
   assert.match(get('advisorHeld').textContent,/Last known · delayed/);
   assert.equal(get('advisorAction').textContent,'SIT OUT');
   assert.equal(get('advisorLocked').textContent,'LOCKED: SIT OUT');
   assert.match(get('advisorReasons').textContent,/Flat open \(<0\.03%\) · Wide spread \(9\.0¢\)/);
   assert.match(get('advisorFlow').textContent,/YES drift \+4\.2¢/);
   assert.match(get('advisorFlow').textContent,/Spread 3\.0¢/);
   assert.match(get('advisorFlow').textContent,/Vol 120/);
  }finally{stop();}
 }
});

test('jsdom scoreboard pills open the Round Replay drawer with call-time KPIs',async()=>{
 const now=Date.now();
 const replay={
  ticker:'KXBTC15M-FIXTURE',asset:'BTC',locked_call:'YES',action:'ENTER_YES',outcome:'YES',correct:true,
  close_time:new Date(now-1000).toISOString(),target_price:47555.94,call_ask:0.54,call_ev:0.08,
  locked_at_ms:now-400000,points:[[now-800000,47410],[now-600000,47480],[now-400000,47590],[now-200000,47620]]
 };
 const {get,stop}=await atlasDom(async()=>Response.json(liveTick({advisor:advisorFixture()})),async path=>{
  if(String(path).includes('replay='))return Response.json(replay);
  return Response.json({
   resolved:1,wins:1,losses:0,win_rate:1,sit_outs:0,streak:1,latest_replay:replay.ticker,
   recent:[{ticker:replay.ticker,asset:'BTC',locked_call:'YES',outcome:'YES',correct:true,close_time:replay.close_time,has_replay:true,replay}]
  });
 });
 try{
  await waitForText(get,'scoreboardWinRate',/100%/);
  assert.equal(get('latestReplay').hidden,false);
  assert.equal(get('replayDrawer').hidden,true);
  get('scoreboardRecent').children[0].onclick();
  const start=Date.now();
  while(Date.now()-start<1500&&get('replayDrawer').hidden)await new Promise(r=>setTimeout(r,20));
  assert.equal(get('replayDrawer').hidden,false);
  assert.match(get('replayCall').textContent,/YES/);
  assert.match(get('replayAsk').textContent,/54\.0¢/);
  assert.match(get('replayEv').textContent,/\+8\.0¢/);
  assert.match(get('replaySettle').textContent,/WIN/);
  assert.ok(get('replayChart').querySelector('.replay-path'));
  assert.ok(get('replayChart').querySelector('.replay-target'));
  assert.ok(get('replayChart').querySelector('.replay-call'));
  get('replayClose').onclick();
  assert.equal(get('replayDrawer').hidden,true);
  get('latestReplay').onclick();
  const again=Date.now();
  while(Date.now()-again<1500&&get('replayDrawer').hidden)await new Promise(r=>setTimeout(r,20));
  assert.equal(get('replayDrawer').hidden,false);
 }finally{stop();}
});

test('rap background playlist IDs stay embeddable and the mute loop URL never enables audio',()=>{
 assert.equal(atlasRapPlaylist.length,1);
 assert.deepEqual(atlasRapPlaylist.map(video=>video.id),['wAJjc-1lxg8']);
 const ids=new Set();
 for(const video of atlasRapPlaylist){
  assert.match(video.id,/^[A-Za-z0-9_-]{11}$/);
  assert.ok(video.title&&video.artist);
  ids.add(video.id);
  const url=atlasRapEmbedUrl(video.id);
  assert.equal(url.startsWith('https://www.youtube-nocookie.com/embed/'+video.id+'?'),true);
  for(const flag of ['autoplay=1','mute=1','loop=1','controls=0','playlist='+video.id,'playsinline=1','enablejsapi=1'])
   assert.equal(url.includes(flag),true,flag+' missing from '+url);
  assert.doesNotMatch(url,/mute=0|unmute|autoplay=0|origin=/);
  const withOrigin=atlasRapEmbedUrl(video.id,'https://aztekkdigital.com');
  assert.equal(withOrigin.includes('enablejsapi=1'),true);
  assert.equal(withOrigin.includes('origin='+encodeURIComponent('https://aztekkdigital.com')),true);
  assert.doesNotMatch(atlasRapEmbedUrl(video.id,'http://localhost'),/origin=/);
 }
 assert.equal(ids.size,1);
 assert.equal(pickAtlasRapVideo(atlasRapPlaylist,null,()=>0).id,'wAJjc-1lxg8');
 assert.equal(pickAtlasRapVideo(atlasRapPlaylist,'wAJjc-1lxg8',()=>0).id,'wAJjc-1lxg8');
 assert.equal(pickAtlasRapVideo(atlasRapPlaylist,'wAJjc-1lxg8',()=>0.99).id,'wAJjc-1lxg8');
 assert.equal(pickAtlasRapVideo([],'wAJjc-1lxg8',()=>0),null);
});

test('jsdom paper GUI toggles, switches desks, pauses, and resets bankroll presets',async()=>{
 const posts=[];
 const {window,get,stop}=await atlasDom(async()=>Response.json(liveTick()),async path=>{
  if(String(path).includes('replay='))return Response.json({ticker:'KXBTC15M-FIXTURE',points:[]});
  return Response.json({resolved:0,wins:0,losses:0,win_rate:null,sit_outs:0,streak:0,recent:[],latest_replay:null,paper:{starting_balance:500,balance:512.40,total_pnl:12.40,roi:0.0248,max_drawdown:4.2,trades:3,wins:2,losses:1,open_trades:1,recent_trades:[{asset:'BTC',locked_call:'YES',paper_stake:25,paper_pnl:8.1,open:false}],enabled:true,sizing_mode:'kelly',fixed_stake:25}});
 });
 const originalFetch=window.fetch;
 window.fetch=async (path,init)=>{
  if(init?.method==='POST')posts.push({path:String(path),body:init.body?JSON.parse(init.body):{}});
  return originalFetch(path,init);
 };
 try{
  await waitForText(get,'paperGuiBalance',/\$512\.40/);
  assert.match(get('paperGuiPnl').textContent,/\+\$12\.40/);
  assert.equal(get('paperGuiDot').dataset.on,'true');
  const startOpen=get('paperGui').dataset.open==='true';
  if(!startOpen)get('paperGuiToggle').onclick();
  assert.equal(get('paperGuiPanel').hidden,false);
  assert.equal(get('paperGuiToggle').getAttribute('aria-expanded'),'true');
  assert.match(get('paperGuiStatWin').textContent,/2\/1/);
  assert.equal(get('paperGuiOracleControls').hidden,false);
  get('paperGuiTabFomo').onclick();
  assert.equal(get('paperGui').dataset.desk,'fomo');
  assert.equal(get('paperGuiFomoControls').hidden,false);
  assert.equal(get('paperGuiOracleControls').hidden,true);
  await waitForText(get,'paperGuiFomoRugs',/Rugs dodged 1/);
  get('paperGuiTabOracle').onclick();
  assert.equal(get('paperGuiOracleControls').hidden,false);
  await get('paperGuiAuto').onclick();
  assert.equal(posts.some(row=>row.path.includes('/paper/config')&&row.body.enabled===false),true);
  get('paperGuiFixed').onclick();
  await new Promise(r=>setTimeout(r,30));
  assert.equal(posts.some(row=>row.path.includes('/paper/config')&&row.body.sizing_mode==='fixed'),true);
  const preset=window.document.querySelector('[data-paper-preset="1000"]');
  preset.onclick();
  await new Promise(r=>setTimeout(r,30));
  assert.equal(posts.some(row=>row.path.includes('/paper/reset')&&row.body.starting_balance===1000),true);
  get('paperGuiToggle').onclick();
  assert.equal(get('paperGuiPanel').hidden,true);
  assert.equal(window.localStorage.getItem('atlas_paper_gui_open'),'0');
  get('paperGuiToggle').onclick();
  window.document.dispatchEvent(new window.KeyboardEvent('keydown',{key:'Escape'}));
  assert.equal(get('paperGuiPanel').hidden,true);
 }finally{stop();}
});

test('jsdom Shuffle BG keeps the single muted iframe looping and BG: Off removes it',async()=>{
 const {window,get,stop}=await atlasDom(async()=>Response.json(liveTick()));
 try{
  await waitForText(get,'prob',/YES 21\.9%/);
  const frame=get('bgVideo');
  assert.ok(frame);
  const src=frame.getAttribute('src')||frame.src;
  assert.match(src,/^https:\/\/www\.youtube-nocookie\.com\/embed\/wAJjc-1lxg8\?/);
  assert.match(src,/autoplay=1/);
  assert.match(src,/mute=1/);
  assert.match(src,/loop=1/);
  assert.match(src,/playlist=wAJjc-1lxg8/);
  assert.match(src,/playsinline=1/);
  assert.match(src,/enablejsapi=1/);
  assert.match(src,/origin=/);
  assert.doesNotMatch(src,/mute=0/);
  assert.equal(frame.getAttribute('allow'),'autoplay; encrypted-media; picture-in-picture');
  assert.equal(frame.getAttribute('aria-hidden'),'true');
  assert.equal(String(frame.getAttribute('tabindex')),'-1');
  const firstId=src.match(/embed\/([A-Za-z0-9_-]{11})/)[1];
  assert.equal(firstId,'wAJjc-1lxg8');
  assert.equal(atlasRapPlaylist.some(v=>v.id===firstId),true);
  get('bgShuffle').onclick();
  const next=get('bgVideo');
  const nextSrc=next.getAttribute('src')||next.src;
  const nextId=nextSrc.match(/embed\/([A-Za-z0-9_-]{11})/)[1];
  assert.equal(nextId,'wAJjc-1lxg8');
  assert.match(nextSrc,/mute=1/);
  assert.match(nextSrc,/loop=1/);
  assert.match(nextSrc,/playlist=wAJjc-1lxg8/);
  assert.match(get('bgTrack').textContent,/Chuckyy/);
  assert.match(get('bgTrack').textContent,/Welcome To The 'Raq/);
  get('bgShuffle').onclick();
  const again=get('bgVideo').getAttribute('src')||get('bgVideo').src;
  assert.equal(again.match(/embed\/([A-Za-z0-9_-]{11})/)[1],'wAJjc-1lxg8');
  get('bgToggle').onclick();
  assert.equal(get('bgToggle').textContent,'BG: Off');
  assert.equal(window.localStorage.getItem('atlas_bg_mode'),'off');
  assert.equal(window.document.getElementById('bgVideo'),null);
  get('bgToggle').onclick();
  assert.equal(get('bgToggle').textContent,'BG: Video');
  assert.ok(window.document.getElementById('bgVideo'));
  assert.match(window.document.getElementById('bgVideo').getAttribute('src'),/embed\/wAJjc-1lxg8\?/);
  assert.match(window.document.getElementById('bgVideo').getAttribute('src'),/mute=1/);
 }finally{stop();}
});

test('served Atlas JS playlist contains only the confirmed single background video',async()=>{
 const js=await (await req('/admin/atlas/atlas.js')).text();
 const html=await (await req('/admin/atlas/')).text();
 assert.match(js,/const RAP_PLAYLIST=\[\{"id":"wAJjc-1lxg8","title":"Welcome To The 'Raq","artist":"Chuckyy"\}\]/);
 assert.doesNotMatch(js,/tvTRZJ-4EyI|6ONRf7h3Mdk|XUqRem0W8L8|PsO6ZnUZI0g|Kbj2Zss-5GY|HmAsUQEFYGI|xvZqHgFz51I|oCveByMXd_0|_WCD3Z9UmJ4|Dst9gZkq1a8|NLZRYQMLDW4|l0U7SxXHkPY/);
 assert.match(js,/loop=1&playlist=/);
 assert.match(js,/function pickAtlasRapVideo/);
 assert.match(js,/function kickAtlasBgPlayback/);
 assert.doesNotMatch(html,/\sstyle="/);
 assert.doesNotMatch(js,/\sstyle="/);
});

test('jsdom first tap posts mute and playVideo to the nocookie iframe',async()=>{
 const {window,get,stop}=await atlasDom(async()=>Response.json(liveTick()));
 try{
  await waitForText(get,'prob',/YES 21\.9%/);
  const frame=get('bgVideo');
  const posts=[];
  frame.contentWindow.postMessage=(message,origin)=>posts.push({message:String(message),origin:String(origin)});
  window.document.dispatchEvent(new window.Event('pointerdown'));
  assert.ok(posts.length>=2);
  assert.equal(posts.some(row=>/"event":"listening"/.test(row.message)&&/"id":"bgVideo"/.test(row.message)),true);
  assert.equal(posts.some(row=>/"func":"addEventListener"/.test(row.message)&&/"onStateChange"/.test(row.message)),true);
  assert.equal(posts.some(row=>/"func":"setLoop"/.test(row.message)&&/"args":\[true\]/.test(row.message)),true);
  assert.equal(posts.some(row=>/"func":"mute"/.test(row.message)),true);
  assert.equal(posts.some(row=>/"func":"playVideo"/.test(row.message)),true);
  assert.equal(posts.every(row=>row.origin==='https://www.youtube-nocookie.com'),true);
  const kicked=posts.length;
  window.document.dispatchEvent(new window.Event('click'));
  assert.equal(posts.length,kicked);
  const js=await (await req('/admin/atlas/atlas.js')).text();
  assert.match(js,/function kickAtlasBgPlayback/);
  assert.match(js,/atlasBgPlayerCommand\('playVideo'\)/);
  assert.match(js,/https:\/\/www\.youtube-nocookie\.com/);
 }finally{stop();}
});

test('jsdom keeps #themeImage hidden while BG: Video is active even if the wallpaper loads',async()=>{
 const {window,get,stop}=await atlasDom(async()=>Response.json(liveTick()));
 try{
  await waitForText(get,'prob',/YES 21\.9%/);
  const img=get('themeImage');
  assert.equal(get('bgToggle').textContent,'BG: Video');
  assert.equal(img.hidden,true);
  assert.equal(img.getAttribute('src'),null);
  img.src='/admin/atlas/background';
  img.dispatchEvent(new window.Event('load'));
  assert.equal(img.hidden,true);
  get('bgToggle').onclick();
  assert.equal(get('bgToggle').textContent,'BG: Off');
  assert.equal(img.hidden,true);
  assert.match(img.getAttribute('src')||img.src,/\/admin\/atlas\/background/);
  img.dispatchEvent(new window.Event('load'));
  assert.equal(img.hidden,false);
  get('bgToggle').onclick();
  assert.equal(get('bgToggle').textContent,'BG: Video');
  assert.equal(img.hidden,true);
  img.dispatchEvent(new window.Event('load'));
  assert.equal(img.hidden,true);
 }finally{stop();}
});

test('jsdom applies weather-driven holiday FX datasets and toggles #fxToggle',async()=>{
 const {window,get,stop}=await atlasDom(async()=>Response.json(liveTick()));
 try{
  await waitForText(get,'fxToggle',/28°F/);
  assert.equal(window.document.documentElement.dataset.fx,'on');
  assert.equal(window.document.documentElement.dataset.holiday,'christmas');
  assert.equal(window.document.documentElement.dataset.weather,'snow');
  assert.match(get('fxToggle').textContent,/FX: Holiday/);
  assert.match(get('fxToggle').textContent,/Snow/);
  assert.equal(get('fxToggle').getAttribute('aria-pressed'),'true');
  assert.ok(get('fxLayer').querySelectorAll('.fx-flake').length>=20);
  const css=await serveAtlas(new Request('https://atlas.example/admin/atlas/atlas.css'),new URL('https://atlas.example/admin/atlas/atlas.css'),{}).text();
  assert.match(css,/#fxLayer\{[^}]*pointer-events:none/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/button,\.kalshi-open,\.outcome-pill,select\{[^}]*backdrop-filter:blur\(8px\) saturate\(150%\)/);
  assert.match(css,/button,\.kalshi-open,\.outcome-pill,select\{[^}]*-webkit-backdrop-filter:blur\(8px\) saturate\(150%\)/);
  assert.match(css,/inset 0 1px 0 rgba\(255,255,255,\.42\)/);
  assert.doesNotMatch(css,/\.scan-strip button\{[^}]*backdrop-filter:none/);
  assert.doesNotMatch(css,/#0E1218|#171C24|#111419/);
  assert.doesNotMatch(css,/\.scan-strip article\{background:var\(--card-2\)/);
  assert.match(css,/rgba\(10,14,22,\.2[246]\)/);
  assert.match(css,/linear-gradient\(180deg,rgba\(255,255,255,\.16\) 0%,rgba\(255,255,255,\.05\) 42%,rgba\(255,255,255,\.02\) 55%,rgba\(255,255,255,\.07\) 100%\)/);
  get('fxToggle').onclick();
  assert.equal(window.document.documentElement.dataset.fx,'off');
  assert.equal(get('fxToggle').textContent,'FX: Off');
  assert.equal(get('fxToggle').getAttribute('aria-pressed'),'false');
  assert.equal(window.localStorage.getItem('atlas_fx_mode'),'off');
  assert.equal(get('fxLayer').querySelectorAll('.fx-flake').length,0);
  get('fxToggle').onclick();
  await waitForText(get,'fxToggle',/28°F/);
  assert.equal(window.document.documentElement.dataset.fx,'on');
  assert.equal(window.document.documentElement.dataset.weather,'snow');
  assert.equal(window.localStorage.getItem('atlas_fx_mode'),'on');
 }finally{stop();}
});
