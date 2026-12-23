import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {JSDOM} from 'jsdom';
import {handle} from './worker.mjs';
import {serveAtlas, atlasRapEmbedUrl, atlasBgPlayerCommand, atlasBgListenCommand} from './atlas.mjs';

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

async function atlasDom(){
  const html=await serveAtlas(new Request('https://atlas.example/admin/atlas/'),new URL('https://atlas.example/admin/atlas/'),{}).text();
  const js=await serveAtlas(new Request('https://atlas.example/admin/atlas/atlas.js'),new URL('https://atlas.example/admin/atlas/atlas.js'),{}).text();
  const dom=new JSDOM(html,{url:'https://aztekkdigital.com/admin/atlas/',pretendToBeVisual:true,runScripts:'outside-only'});
  const {window}=dom;
  const intervals=[], timeouts=[];
  window.matchMedia=()=>({matches:true,addEventListener(){},addListener(){}});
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

function stubPosts(frame){
  const posts=[];
  frame.contentWindow.postMessage=(message,origin)=>posts.push({message:String(message),origin:String(origin)});
  return posts;
}

function dispatchYt(window, data, origin='https://www.youtube-nocookie.com'){
  window.dispatchEvent(new window.MessageEvent('message',{data,origin}));
}

function restartPosts(posts){
  return posts.filter(row=>/"func":"(mute|seekTo|playVideo)"/.test(row.message));
}

test('embed URL still loops a single nocookie video and command helpers stay JSON',()=>{
  const url=atlasRapEmbedUrl('wAJjc-1lxg8','https://aztekkdigital.com');
  for(const flag of ['autoplay=1','mute=1','loop=1','playlist=wAJjc-1lxg8','playsinline=1','enablejsapi=1'])
    assert.equal(url.includes(flag),true,flag);
  assert.equal(atlasBgListenCommand('bgVideo'),'{"event":"listening","id":"bgVideo"}');
  assert.equal(atlasBgPlayerCommand('setLoop',[true]),'{"event":"command","func":"setLoop","args":[true]}');
  assert.equal(atlasBgPlayerCommand('seekTo',[0,true]),'{"event":"command","func":"seekTo","args":[0,true]}');
});

test('jsdom iframe load sends the YouTube listening handshake without an external iframe_api script',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    const html=await (await req('/admin/atlas/')).text();
    const js=await (await req('/admin/atlas/atlas.js')).text();
    assert.doesNotMatch(html,/iframe_api|youtube.com\/iframe_api/);
    assert.doesNotMatch(js,/iframe_api|youtube.com\/iframe_api/);
    const frame=get('bgVideo');
    const posts=stubPosts(frame);
    frame.dispatchEvent(new window.Event('load'));
    assert.equal(posts.some(row=>row.message===atlasBgListenCommand('bgVideo')),true);
    assert.equal(posts.some(row=>row.message===atlasBgPlayerCommand('addEventListener',['onStateChange'])),true);
    assert.equal(posts.some(row=>row.message===atlasBgPlayerCommand('setLoop',[true])),true);
    assert.equal(posts.some(row=>row.message===atlasBgPlayerCommand('mute')),true);
    assert.equal(posts.every(row=>row.origin==='https://www.youtube-nocookie.com'),true);
  }finally{stop();}
});

test('jsdom onStateChange ended restarts muted playback from 0s',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    const posts=stubPosts(get('bgVideo'));
    dispatchYt(window, JSON.stringify({event:'onStateChange',info:0}));
    assert.deepEqual(restartPosts(posts).map(row=>row.message),[
      atlasBgPlayerCommand('mute'),
      atlasBgPlayerCommand('seekTo',[0,true]),
      atlasBgPlayerCommand('playVideo')
    ]);
  }finally{stop();}
});

test('jsdom infoDelivery ended state restarts once and throttles duplicate events',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    const posts=stubPosts(get('bgVideo'));
    dispatchYt(window, {event:'infoDelivery',info:{playerState:0}});
    dispatchYt(window, JSON.stringify({event:'onStateChange',info:0}));
    dispatchYt(window, {event:'infoDelivery',info:{playerState:0}});
    assert.equal(restartPosts(posts).length,3);
    await new Promise(r=>setTimeout(r,850));
    dispatchYt(window, JSON.stringify({event:'onStateChange',info:0}));
    assert.equal(restartPosts(posts).length,6);
  }finally{stop();}
});

test('jsdom ignores ended events from the wrong origin and stays safe when BG is off',async()=>{
  const {window,get,stop}=await atlasDom();
  try{
    const frame=get('bgVideo');
    const posts=stubPosts(frame);
    dispatchYt(window, JSON.stringify({event:'onStateChange',info:0}), 'https://www.youtube.com');
    dispatchYt(window, 'not-json', 'https://www.youtube-nocookie.com');
    assert.equal(posts.length,0);
    get('bgToggle').onclick();
    assert.equal(get('bgToggle').textContent,'BG: Off');
    assert.equal(window.document.getElementById('bgVideo'),null);
    dispatchYt(window, JSON.stringify({event:'onStateChange',info:0}));
    dispatchYt(window, {event:'infoDelivery',info:{playerState:0}});
    assert.equal(window.document.getElementById('bgVideo'),null);
  }finally{stop();}
});
