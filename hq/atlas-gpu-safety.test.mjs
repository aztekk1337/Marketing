import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {handle} from './worker.mjs';
import {serveAtlas} from './atlas.mjs';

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

function liveTick(){
  const now=Date.now();
  return {mode:'live',status:'fresh',asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:47555.94,value:47416.14,
    source_ms:now,valid_for_ms:2500,remaining:532000,yes:0.219,lean:'NO',transport:'websocket',
    series:[{time_ms:now,value:47416.14}],
    book:{ttl:2500,yes_bid:.20,yes_ask:.24,no_bid:.75,no_ask:.79,volume:1200},
    leviathan:null};
}

async function atlasDom({compact=false,weather='snow'}={}){
  const html=await serveAtlas(new Request('https://atlas.example/admin/atlas/'),new URL('https://atlas.example/admin/atlas/'),{}).text();
  const js=await serveAtlas(new Request('https://atlas.example/admin/atlas/atlas.js'),new URL('https://atlas.example/admin/atlas/atlas.js'),{}).text();
  const css=await serveAtlas(new Request('https://atlas.example/admin/atlas/atlas.css'),new URL('https://atlas.example/admin/atlas/atlas.css'),{}).text();
  const dom=new JSDOM(html,{url:'https://aztekkdigital.com/admin/atlas/',pretendToBeVisual:true,runScripts:'outside-only'});
  const {window}=dom;
  const intervals=[], timeouts=[];
  window.matchMedia=query=>{
    const q=String(query);
    const compactQuery=q.includes('max-width: 900px')||q.includes('pointer: coarse');
    return {
      matches: compact && compactQuery,
      media: q,
      addEventListener(){}, addListener(){}, removeEventListener(){}, removeListener(){}
    };
  };
  if(compact){
    Object.defineProperty(window,'innerWidth',{configurable:true,get:()=>390});
  }
  window.setInterval=(fn,ms)=>{const id=setInterval(fn,ms);intervals.push(id);return id;};
  window.setTimeout=(fn,ms)=>{const id=setTimeout(fn,ms);timeouts.push(id);return id;};
  window.sessionStorage.setItem('atlas_intro_seen','1');
  window.fetch=async path=>{
    if(String(path).includes('/live?'))return Response.json(liveTick());
    if(String(path).includes('/spot'))return Response.json({price:45000,time:Date.now(),ttl:15000});
    if(String(path).includes('/background'))return new Response(null,{status:404});
    if(String(path).includes('/atmosphere.json'))return Response.json({holiday:'christmas',holiday_label:'Holiday',weather,condition:weather==='snow'?'Snow':'Clear',temp_f:weather==='snow'?28:48,city:'Denver',is_day:false});
    if(String(path).includes('/scoreboard.json'))return Response.json({resolved:0,wins:0,losses:0,win_rate:null,sit_outs:0,streak:0,recent:[],latest_replay:null,paper:{starting_balance:500,balance:500,total_pnl:0,roi:0,max_drawdown:0,trades:0,wins:0,losses:0,open_trades:0,recent_trades:[],enabled:true,sizing_mode:'kelly',fixed_stake:25}});
    if(String(path).includes('/fomo-paper.json'))return Response.json({starting_balance:500,cash:500,equity:500,total_pnl:0,open_positions:[],closed_trades:[],rejections:[],enabled:true,account:{starting_balance:500,cash:500,enabled:true}});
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
  };
  return {window,stop,css,js,intervals,timeouts,get:id=>window.document.getElementById(id)};
}

function stubPlayback(video){
  const calls={play:0,pause:0,load:0};
  video.play=()=>{calls.play+=1;return Promise.resolve();};
  video.pause=()=>{calls.pause+=1;};
  video.load=()=>{calls.load+=1;};
  return calls;
}

async function waitFor(check,ms=2500){
  const start=Date.now();
  while(Date.now()-start<ms){
    if(check())return;
    await new Promise(r=>setTimeout(r,20));
  }
  assert.fail('timed out waiting for GPU safety condition');
}

test('mobile and touch CSS drops stacked backdrop-filter planes and keeps desktop glass strings',async()=>{
  const css=await (await req('/admin/atlas/atlas.css')).text();
  const html=await (await req('/admin/atlas/')).text();
  assert.match(html,/preload="metadata"/);
  assert.doesNotMatch(html,/preload="auto"/);
  assert.match(css,/backdrop-filter:blur\(12px\) saturate\(145%\)/);
  assert.match(css,/\.atlas-intro-card\{[^}]*backdrop-filter:blur\(10px\) saturate\(145%\)/);
  assert.match(css,/button,\.kalshi-open,\.outcome-pill,select\{[^}]*backdrop-filter:blur\(8px\) saturate\(150%\)/);
  assert.match(css,/@media\(max-width:900px\),\(hover:none\) and \(pointer:coarse\)\{/);
  assert.match(css,/@media\(max-width:900px\),\(hover:none\) and \(pointer:coarse\)\{[\s\S]*backdrop-filter:none;-webkit-backdrop-filter:none/);
  assert.match(css,/@media\(max-width:900px\),\(hover:none\) and \(pointer:coarse\)\{[\s\S]*\.paper-gui-panel\{[^}]*rgba\(10,14,22,\.90\)/);
  assert.match(css,/aside\.paper-gui\{[^}]*backdrop-filter:none/);
  assert.match(css,/\.atlas-atmosphere\{[^}]*isolation:isolate/);
  assert.match(css,/\.atlas-atmosphere\{[^}]*contain:paint/);
  assert.match(css,/\.atlas-bg-video\{[^}]*position:absolute/);
  assert.match(css,/html\[data-page-hidden="1"\] #fxLayer/);
  assert.match(css,/animation-play-state:paused/);
  assert.doesNotMatch(css,/background-attachment:\s*fixed/);
  assert.doesNotMatch(css,/will-change:/);
  assert.doesNotMatch(css,/\.scan-strip button\{[^}]*backdrop-filter:none/);
});

test('jsdom visibilitychange pauses the background video and resumes it when shown',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    const video=get('bgVideo');
    const calls=stubPlayback(video);
    Object.defineProperty(window.document,'hidden',{configurable:true,get:()=>true});
    window.document.dispatchEvent(new window.Event('visibilitychange'));
    assert.ok(calls.pause>=1);
    assert.equal(window.document.documentElement.dataset.pageHidden,'1');
    const paused=calls.pause;
    Object.defineProperty(window.document,'hidden',{configurable:true,get:()=>false});
    window.document.dispatchEvent(new window.Event('visibilitychange'));
    assert.ok(calls.play>=1);
    assert.equal(window.document.documentElement.dataset.pageHidden,'0');
    assert.equal(calls.pause,paused);
  }finally{stop();}
});

test('jsdom BG: Static pauses, unloads, and removes the video decoder',async()=>{
  const {window,get,stop,js}=await atlasDom();
  try{
    const video=get('bgVideo');
    const source=video.querySelector('source');
    const calls=stubPlayback(video);
    get('bgToggle').onclick();
    assert.equal(get('bgToggle').textContent,'BG: Static');
    assert.equal(window.document.getElementById('bgVideo'),null);
    assert.ok(calls.pause>=1);
    assert.ok(calls.load>=1);
    assert.equal(source.getAttribute('src'),null);
    assert.match(js,/function releaseBgFrame/);
    assert.match(js,/frame\.load\(\)/);
    assert.match(js,/preload='metadata'/);
  }finally{stop();}
});

test('jsdom FX particle counts stay bounded and timers do not stack across toggles',async()=>{
  const desktop=await atlasDom({compact:false,weather:'snow'});
  try{
    await waitFor(()=>desktop.get('fxLayer').querySelectorAll('.fx-flake').length>=20);
    assert.equal(desktop.get('fxLayer').querySelectorAll('.fx-flake').length,28);
    const intervalCount=desktop.intervals.length;
    desktop.get('fxToggle').onclick();
    assert.equal(desktop.get('fxLayer').querySelectorAll('.fx-flake').length,0);
    desktop.get('fxToggle').onclick();
    await waitFor(()=>desktop.get('fxLayer').querySelectorAll('.fx-flake').length===28);
    desktop.get('bgToggle').onclick();
    desktop.get('bgToggle').onclick();
    assert.equal(desktop.intervals.length,intervalCount);
    assert.ok(desktop.get('fxLayer').childElementCount<=28);
  }finally{desktop.stop();}

  const mobile=await atlasDom({compact:true,weather:'snow'});
  try{
    await waitFor(()=>mobile.get('fxLayer').querySelectorAll('.fx-flake').length>0);
    assert.equal(mobile.get('fxLayer').querySelectorAll('.fx-flake').length,10);
    assert.ok(mobile.get('fxLayer').childElementCount<=10);
  }finally{mobile.stop();}
});

test('served Atlas JS keeps chart resize work gated and video playback hidden-safe',async()=>{
  const js=await (await req('/admin/atlas/atlas.js')).text();
  assert.match(js,/function syncChartSize/);
  assert.match(js,/width===tvChartWidth&&height===tvChartHeight/);
  assert.match(js,/function syncAtlasPageVisibility/);
  assert.match(js,/document\.hidden\)return/);
  assert.match(js,/scrollToRealTime/);
  assert.match(js,/slice\(0,8\)/);
  assert.doesNotMatch(js,/preload='auto'/);
});
