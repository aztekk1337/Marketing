import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {handle} from './worker.mjs';
import {serveAtlas, atlasBgVideoSrc} from './atlas.mjs';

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

async function atlasDom({reducedMotion=false}={}){
  const html=await serveAtlas(new Request('https://atlas.example/admin/atlas/'),new URL('https://atlas.example/admin/atlas/'),{}).text();
  const js=await serveAtlas(new Request('https://atlas.example/admin/atlas/atlas.js'),new URL('https://atlas.example/admin/atlas/atlas.js'),{}).text();
  const dom=new JSDOM(html,{url:'https://aztekkdigital.com/admin/atlas/',pretendToBeVisual:true,runScripts:'outside-only'});
  const {window}=dom;
  const intervals=[], timeouts=[];
  window.matchMedia=query=>({
    matches:reducedMotion&&String(query).includes('prefers-reduced-motion'),
    addEventListener(){},addListener(){}
  });
  window.setInterval=(fn,ms)=>{const id=setInterval(fn,ms);intervals.push(id);return id;};
  window.setTimeout=(fn,ms)=>{const id=setTimeout(fn,ms);timeouts.push(id);return id;};
  window.sessionStorage.setItem('atlas_intro_seen','1');
  window.fetch=async path=>{
    if(String(path).includes('/live?'))return Response.json(liveTick());
    if(String(path).includes('/spot'))return Response.json({price:45000,time:Date.now(),ttl:15000});
    if(String(path).includes('/background'))return new Response(null,{status:404});
    if(String(path).includes('/atmosphere.json'))return Response.json({holiday:'christmas',holiday_label:'Holiday',weather:'clear',condition:'Clear',temp_f:48,city:'',is_day:true});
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
  return {window,stop,get:id=>window.document.getElementById(id)};
}

function stubPlayback(video){
  const calls={play:0,pause:0};
  video.play=()=>{calls.play+=1;return Promise.resolve();};
  video.pause=()=>{calls.pause+=1;};
  return calls;
}

test('native background markup is a muted looping MP4 with no YouTube iframe API',async()=>{
  const html=await (await req('/admin/atlas/')).text();
  const js=await (await req('/admin/atlas/atlas.js')).text();
  const css=await (await req('/admin/atlas/atlas.css')).text();
  const page=await req('/admin/atlas/');
  assert.equal(atlasBgVideoSrc,'/media/atlas-bg.mp4');
  assert.match(html,/<video id="bgVideo" class="atlas-bg-video" autoplay muted loop playsinline preload="metadata" aria-hidden="true" tabindex="-1"><source src="\/media\/atlas-bg\.mp4" type="video\/mp4"><\/video>/);
  assert.doesNotMatch(html,/<iframe\b|youtube|Shuffle BG|id="bgShuffle"|id="bgTrack"/);
  assert.doesNotMatch(js,/youtube|iframe_api|enablejsapi|postMessage|playVideo|RAP_PLAYLIST/);
  assert.match(js,/function kickAtlasBgPlayback/);
  assert.match(js,/bgVideo\.muted=true/);
  assert.match(js,/bgVideo\.play\(\)\.catch\(\(\)=>\{\}\)/);
  assert.match(css,/\.atlas-bg-video\{[^}]*object-fit:cover/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(page.headers.get('content-security-policy'),/media-src 'self'/);
  assert.match(page.headers.get('content-security-policy'),/frame-src 'none'/);
  assert.doesNotMatch(page.headers.get('content-security-policy'),/youtube/);
});

test('jsdom boot mutes and plays the native loop without a YouTube handshake',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    const video=get('bgVideo');
    assert.equal(video.tagName,'VIDEO');
    assert.equal(video.muted,true);
    assert.equal(video.loop,true);
    const calls=stubPlayback(video);
    video.muted=false;
    window.document.dispatchEvent(new window.Event('pointerdown'));
    assert.equal(video.muted,true);
    assert.ok(calls.play>=1);
  }finally{stop();}
});

test('jsdom first interaction remutes and plays the native background video',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    const video=get('bgVideo');
    const calls=stubPlayback(video);
    video.muted=false;
    window.document.dispatchEvent(new window.Event('pointerdown'));
    assert.equal(video.muted,true);
    assert.ok(calls.play>=1);
    window.document.dispatchEvent(new window.Event('click'));
    assert.equal(video.muted,true);
    assert.ok(calls.play>=1);
  }finally{stop();}
});

test('jsdom prefers-reduced-motion pauses the loop until the user turns BG video on',async()=>{
  const {get,stop}=await atlasDom({reducedMotion:true});
  try{
    const video=get('bgVideo');
    const calls=stubPlayback(video);
    video.dispatchEvent(new (video.ownerDocument.defaultView).Event('pointerdown'));
    get('bgToggle').onclick();
    assert.equal(get('bgToggle').textContent,'BG: Static');
    assert.equal(get('bgVideo'),null);
    get('bgToggle').onclick();
    const again=get('bgVideo');
    const againCalls=stubPlayback(again);
    again.muted=false;
    again.ownerDocument.defaultView.document.dispatchEvent(new (again.ownerDocument.defaultView).Event('pointerdown'));
    assert.equal(get('bgToggle').textContent,'BG: Video');
    assert.equal(again.muted,true);
    assert.ok(againCalls.play>=1);
    assert.equal(calls.play,0);
  }finally{stop();}
});

test('jsdom BG: Static removes the video and ignores later playback kicks',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    get('bgToggle').onclick();
    assert.equal(get('bgToggle').textContent,'BG: Static');
    assert.equal(window.document.getElementById('bgVideo'),null);
    window.document.dispatchEvent(new window.Event('pointerdown'));
    window.document.dispatchEvent(new window.Event('click'));
    assert.equal(window.document.getElementById('bgVideo'),null);
  }finally{stop();}
});
