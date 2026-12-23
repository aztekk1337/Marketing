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

function liveTick(extra={}){
  const now=Date.now();
  return {mode:'live',status:'fresh',asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:47555.94,value:47416.14,
    source_ms:now,valid_for_ms:2500,remaining:532000,yes:0.219,lean:'NO',transport:'websocket',
    series:[{time_ms:now,value:47416.14}],
    book:{ttl:2500,yes_bid:.20,yes_ask:.24,no_bid:.75,no_ask:.79,volume:1200},
    leviathan:null,...extra};
}

async function introDom({reducedMotion=false,seen=false,blockStorage=false,fetchLive}={}){
  const html=await serveAtlas(new Request('https://atlas.example/admin/atlas/'),new URL('https://atlas.example/admin/atlas/'),{}).text();
  const js=await serveAtlas(new Request('https://atlas.example/admin/atlas/atlas.js'),new URL('https://atlas.example/admin/atlas/atlas.js'),{}).text();
  const fetches=[];
  const dom=new JSDOM(html,{url:'https://aztekkdigital.com/admin/atlas/',pretendToBeVisual:true,runScripts:'outside-only'});
  const {window}=dom;
  const intervals=[], timeouts=[];
  window.matchMedia=query=>({
    matches:reducedMotion&&String(query).includes('prefers-reduced-motion'),
    addEventListener(){},addListener(){},removeEventListener(){},removeListener(){}
  });
  window.setInterval=(fn,ms)=>{const id=setInterval(fn,ms);intervals.push(id);return id;};
  window.setTimeout=(fn,ms)=>{const id=setTimeout(fn,ms);timeouts.push(id);return id;};
  if(seen)window.sessionStorage.setItem('atlas_intro_seen','1');
  if(blockStorage){
    Object.defineProperty(window,'sessionStorage',{configurable:true,get(){throw new Error('blocked');}});
  }
  window.fetch=async (path,init)=>{
    fetches.push(String(path));
    if(String(path).includes('/live?'))return fetchLive?fetchLive(path,init):Response.json(liveTick());
    if(String(path).includes('/spot'))return Response.json({price:45000,time:Date.now(),ttl:15000});
    if(String(path).includes('/background'))return new Response(null,{status:404});
    if(String(path).includes('/atmosphere.json'))return Response.json({holiday:'christmas',holiday_label:'Holiday',weather:'snow',condition:'Snow',temp_f:28,city:'Denver',is_day:false});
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
  return {window,dom,stop,fetches,get:id=>window.document.getElementById(id)};
}

async function waitFor(check,ms=2500){
  const start=Date.now();
  while(Date.now()-start<ms){
    if(check())return;
    await new Promise(r=>setTimeout(r,20));
  }
  assert.fail('timed out waiting for intro condition');
}

test('Atlas intro markup, glass CSS, CSP, and boot hooks stay inline-style free',async()=>{
  const page=await req('/admin/atlas/');
  const html=await page.text();
  const css=await (await req('/admin/atlas/atlas.css')).text();
  const js=await (await req('/admin/atlas/atlas.js')).text();
  assert.match(html,/id="atlasIntro"/);
  assert.match(html,/AZTEKK HQ/);
  assert.match(html,/id="atlasIntroTitle"[^>]*>ATLAS</);
  assert.match(html,/PROJECT ORACLE/);
  assert.match(html,/id="atlasIntroSkip"/);
  assert.match(html,/Connecting live feeds/);
  assert.match(html,/id="atlasIntro"[^>]*hidden/);
  assert.doesNotMatch(html,/\sstyle="/);
  assert.doesNotMatch(html,/<script(?![^>]*src=)/);
  assert.doesNotMatch(css,/\sstyle="/);
  assert.doesNotMatch(js,/\sstyle="/);
  assert.match(page.headers.get('content-security-policy'),/script-src 'self'/);
  assert.match(page.headers.get('content-security-policy'),/style-src 'self'/);
  assert.match(page.headers.get('content-security-policy'),/connect-src 'self'/);
  assert.match(page.headers.get('content-security-policy'),/frame-src https:\/\/www\.youtube-nocookie\.com/);
  assert.doesNotMatch(page.headers.get('content-security-policy'),/unsafe-inline/);
  assert.match(css,/\.atlas-intro\{[^}]*z-index:80/);
  assert.match(css,/\.atlas-intro-card\{[^}]*backdrop-filter:blur\(10px\) saturate\(145%\)/);
  assert.match(css,/\.atlas-intro-card\{[^}]*border:1px solid rgba\(255,255,255,\.38\)/);
  assert.match(css,/\.atlas-intro\[hidden\]\{[^}]*pointer-events:none/);
  assert.match(css,/\.atlas-intro\.is-leaving\{[^}]*pointer-events:none/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)\{[\s\S]*\.atlas-intro\{display:none!important;pointer-events:none\}/);
  assert.match(js,/atlas_intro_seen/);
  assert.match(js,/function startAtlasIntro/);
  assert.match(js,/function kickAtlasBgPlayback/);
  assert.match(js,/sessionStorage\.getItem\(ATLAS_INTRO_KEY\)/);
  assert.match(js,/sessionStorage\.setItem\(ATLAS_INTRO_KEY,'1'\)/);
  assert.match(html,/id="bgVideo"/);
  assert.match(html,/referrerpolicy="strict-origin-when-cross-origin"/);
  assert.match(html,/class="atlas-scrim"/);
  assert.match(html,/id="paperGuiBrain"/);
  assert.match(html,/Brain &amp; Arena/);
  assert.match(html,/id="fxLayer"/);
});

test('jsdom intro shows on first open, sets sessionStorage, and does not block live fetches',async()=>{
  const {get,stop,fetches,window}=await introDom();
  try{
    const overlay=get('atlasIntro');
    assert.equal(overlay.hidden,false);
    assert.equal(overlay.classList.contains('is-on'),true);
    assert.equal(get('atlasIntroStatus').textContent,'Connecting live feeds…');
    assert.equal(window.sessionStorage.getItem('atlas_intro_seen'),'1');
    await waitFor(()=>fetches.some(path=>path.includes('/live?')));
    await waitFor(()=>/YES 21\.9%/.test(get('prob').textContent||''));
    assert.equal(overlay.hidden,false,'intro should still be visible while live data arrives');
    await waitFor(()=>get('atlasIntroStatus').textContent==='Ready');
  }finally{stop();}
});

test('jsdom intro auto-dismisses cleanly after the boot timeout',async()=>{
  const {get,stop}=await introDom();
  try{
    assert.equal(get('atlasIntro').hidden,false);
    await waitFor(()=>get('atlasIntro').hidden===true,3200);
    assert.equal(get('atlasIntro').hidden,true);
    assert.equal(get('atlasIntro').classList.contains('is-on'),false);
    assert.equal(get('atlasIntro').getAttribute('aria-hidden'),'true');
  }finally{stop();}
});

test('jsdom click, Skip, Escape, Enter, and Space dismiss the intro immediately',async()=>{
  for(const how of ['overlay','skip','Escape','Enter','Space']){
    const {window,get,stop}=await introDom();
    try{
      assert.equal(get('atlasIntro').hidden,false,how+' intro missing');
      if(how==='overlay')get('atlasIntro').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      else if(how==='skip')get('atlasIntroSkip').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
      else window.document.dispatchEvent(new window.KeyboardEvent('keydown',{key:how==='Space'?' ':how,bubbles:true}));
      assert.equal(get('atlasIntro').hidden,true,how+' did not dismiss intro');
      assert.equal(get('atlasIntro').classList.contains('is-leaving'),false);
    }finally{stop();}
  }
});

test('jsdom intro does not replay on a second open in the same session',async()=>{
  const first=await introDom();
  try{
    assert.equal(first.get('atlasIntro').hidden,false);
    first.get('atlasIntroSkip').dispatchEvent(new first.window.MouseEvent('click',{bubbles:true}));
    assert.equal(first.window.sessionStorage.getItem('atlas_intro_seen'),'1');
  }finally{first.stop();}
  const second=await introDom({seen:true});
  try{
    assert.equal(second.get('atlasIntro').hidden,true);
    assert.equal(second.get('atlasIntro').classList.contains('is-on'),false);
    await waitFor(()=>second.fetches.some(path=>path.includes('/live?')));
  }finally{second.stop();}
});

test('jsdom prefers-reduced-motion skips the intro immediately',async()=>{
  const {get,stop,fetches}=await introDom({reducedMotion:true});
  try{
    assert.equal(get('atlasIntro').hidden,true);
    assert.equal(get('atlasIntro').classList.contains('is-on'),false);
    await waitFor(()=>fetches.some(path=>path.includes('/live?')));
  }finally{stop();}
});

test('jsdom intro still boots and dismisses when sessionStorage is blocked',async()=>{
  const {get,stop}=await introDom({blockStorage:true});
  try{
    assert.equal(get('atlasIntro').hidden,false);
    get('atlasIntroSkip').dispatchEvent(new (get('atlasIntro').ownerDocument.defaultView).MouseEvent('click',{bubbles:true}));
    assert.equal(get('atlasIntro').hidden,true);
  }finally{stop();}
});

test('jsdom skip tap also kicks muted background video playback',async()=>{
  const {window,get,stop}=await introDom();
  try{
    await waitFor(()=>get('bgVideo'));
    const frame=get('bgVideo');
    const posts=[];
    frame.contentWindow.postMessage=(message,origin)=>posts.push({message:String(message),origin:String(origin)});
    get('atlasIntro').dispatchEvent(new window.Event('pointerdown',{bubbles:true}));
    assert.ok(posts.length>=2);
    assert.equal(posts.some(row=>/"event":"listening"/.test(row.message)),true);
    assert.equal(posts.some(row=>/"func":"mute"/.test(row.message)),true);
    assert.equal(posts.some(row=>/"func":"playVideo"/.test(row.message)),true);
    get('atlasIntro').dispatchEvent(new window.MouseEvent('click',{bubbles:true}));
    assert.equal(get('atlasIntro').hidden,true);
  }finally{stop();}
});

test('jsdom hanging live feed still auto-dismisses the intro',async()=>{
  const {get,stop}=await introDom({
    fetchLive:()=>new Promise(()=>{})
  });
  try{
    assert.equal(get('atlasIntro').hidden,false);
    await waitFor(()=>get('atlasIntro').hidden===true,3200);
    assert.equal(get('atlasIntro').hidden,true);
  }finally{stop();}
});
