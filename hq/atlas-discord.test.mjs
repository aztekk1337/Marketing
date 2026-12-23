import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {runBackgroundPaper} from './atlas-paper-bg.mjs';
import {ensureScoreboardTable, recordCycle, readBackgroundStatus} from './atlas-scoreboard.mjs';
import {ensureFomoPaperTables} from './fomo-paper.mjs';
import {
  parseDiscordWebhookUrl, discordConfigured, notifyPaperDiscord, clipDiscordError
} from './atlas-discord.mjs';
import {handle} from './worker.mjs';

function wrap(db){
  return {prepare(sql){let p=[];const q=db.prepare(sql);return {
    bind(...v){p=v;return this;},
    first:async()=>q.get(...p)??null,
    all:async()=>({results:q.all(...p)}),
    run:async()=>q.run(...p)
  };}};
}

const TOKEN='fake-only-token-1234567890-1234567890';
const ORIGIN='https://aztekk-atlas-hq-engine.onrender.com';
const MINT='DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const PAIR='HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ';
const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const HOOK_TOKEN='discordFixtureToken_abc123XYZ';
const WEBHOOK='https://discord.com/api/webhooks/123456789012345678/'+HOOK_TOKEN;
const SECRET_MARKERS=[HOOK_TOKEN,WEBHOOK,TOKEN,'DISCORD_WEBHOOK_URL','ATLAS_HQ_SERVICE_TOKEN'];

function json(data,status=200){
  return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
}

function advisor(extra={}){
  return {locked_call:'YES',locked_at_ms:Date.now()-1000,action:'ENTER_YES',reasons:[],sit_out_flags:{},market_flow:{},...extra};
}

function livePayload(asset, extra={}){
  const now=Date.now();
  const ticker=extra.ticker||('KX'+asset+'15M-FIXTURE');
  return {
    schema:1,mode:'live',asset,transport:'websocket',observed_at_ms:now-200,
    market:{asset,ticker,target:'100.5',open:new Date(now-300000).toISOString(),close:extra.close_time?extra.close_time:new Date(now+600000).toISOString()},
    experimental:{yes:extra.yes??0.62,lean:'YES'},
    index:{status:'fresh',source_ms:now-400,value:101.2,series:[{time_ms:now-400,value:101.2}]},
    book:{time:now-200,yes_bid:.52,yes_ask:.54,no_bid:.46,no_ask:.48},
    ev:{yes:.08,no:-.04},
    advisor:extra.advisor===undefined?advisor():extra.advisor,
    asset,
    market:{asset,ticker,target:'100.5',open:new Date(now-300000).toISOString(),close:extra.close_time?extra.close_time:new Date(now+600000).toISOString()}
  };
}

function paperFetch(extra={}){
  return async url=>{
    const href=String(url);
    if(extra[href])return extra[href]();
    if(href.endsWith('/healthz'))return json({ok:true});
    const oracle=href.match(/\/v1\/oracle\?asset=(BTC|ETH|SOL|XRP)/);
    if(oracle){
      const asset=oracle[1];
      if(extra.oracle)return extra.oracle(asset);
      return json(livePayload(asset));
    }
    if(href.includes('api.elections.kalshi.com/trade-api/v2/markets/'))return json({market:{result:'Yes'}});
    if(href.includes('/v1/fomo'))return json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:1,pump:0,candidate:1},pools:[{name:'BONK pool',address:PAIR,mint:MINT,symbol:'BONK',liquidity:85000,source:'fixture'}]});
    if(href.includes('rugcheck.xyz'))return json({score:12,score_normalised:8,mintAuthority:null,freezeAuthority:null,risks:[]});
    if(href.includes('gopluslabs.io'))return json({code:1,result:{[MINT]:{mintable:{status:'0'},freezable:{status:'0'}}}});
    if(href.includes('lite-api.jup.ag/swap/v2/order')){
      const parsed=new URL(href);
      const input=parsed.searchParams.get('inputMint');
      if(input===USDC)return json({outAmount:'2500000000',inUsdValue:25,outUsdValue:24.9});
      return json({outAmount:'25000000',inUsdValue:25,outUsdValue:25});
    }
    if(href.includes('dexscreener.com'))return json({pairs:[{chainId:'solana',pairAddress:PAIR,priceUsd:'0.00001',liquidity:{usd:85000},pairCreatedAt:Date.now()-3*86400000,baseToken:{address:MINT,symbol:'BONK',decimals:5},quoteToken:{address:USDC,decimals:6},txns:{h1:{buys:80,sells:40}},volume:{m5:12000,h1:40000},priceChange:{m5:4,h1:12}}]});
    if(href.includes('geckoterminal.com'))return json({data:[]});
    return json({},404);
  };
}

function envFor(db, extra={}){
  return {ATLAS_HQ_BACKEND_ORIGIN:ORIGIN,ATLAS_HQ_SERVICE_TOKEN:TOKEN,DB:db,...extra};
}

function captureDiscord(inner, posts, discordReply){
  return async (url, init)=>{
    const href=String(url);
    if(href.includes('/api/webhooks/')){
      posts.push({url:href,init,body:init?.body?JSON.parse(init.body):null});
      if(typeof discordReply==='function')return discordReply(url,init,posts.length);
      return new Response(null,{status:204});
    }
    return inner(url,init);
  };
}

function blobOf(posts){
  return JSON.stringify(posts.map(post=>({body:post.body,method:post.init?.method,headers:post.init?.headers,redirect:post.init?.redirect})));
}

function assertNoSecrets(text){
  for(const marker of SECRET_MARKERS)assert.equal(String(text).includes(marker),false,marker);
}

function titles(posts){
  return posts.flatMap(post=>(post.body?.embeds||[]).map(embed=>embed.title+' '+(embed.description||'')+' '+JSON.stringify(embed.fields||[])+' '+(embed.footer?.text||'')));
}

test('missing or empty DISCORD_WEBHOOK_URL makes zero Discord fetches and does not throw',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  for(const value of [undefined,'','   ']){
    const posts=[];
    const env=envFor(db,value===undefined?{}:{DISCORD_WEBHOOK_URL:value});
    const summary=await runBackgroundPaper(env,captureDiscord(paperFetch({
      oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})})),
      [ORIGIN+'/v1/fomo?filter=all']:()=>json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:0,pump:0,candidate:0},pools:[]})
    }),posts));
    assert.equal(posts.length,0);
    assert.equal(summary.discord_configured,false);
    assert.equal(discordConfigured(env),false);
  }
});

test('invalid Discord webhook URLs are rejected and redirects are not followed',async()=>{
  const bad=[
    'http://discord.com/api/webhooks/123/abc',
    'https://evil.example/api/webhooks/123/abc',
    'https://discord.com.evil.example/api/webhooks/123/abc',
    'https://discord.com/api/webhooks/abc/token',
    'https://discord.com/hooks/123/abc',
    'https://user:pass@discord.com/api/webhooks/123/abc',
    'https://discord.com/api/webhooks/123/abc?thread_id=nope',
    'https://discord.com/api/webhooks/123/abc?wait=true&content=hi'
  ];
  for(const url of bad){
    if(url.includes('wait=true')){
      assert.equal(parseDiscordWebhookUrl(url),'https://discord.com/api/webhooks/123/abc');
      continue;
    }
    assert.equal(parseDiscordWebhookUrl(url),null,url);
  }
  assert.equal(parseDiscordWebhookUrl('https://canary.discord.com/api/webhooks/99/Tok_en.1?thread_id=42'),'https://canary.discord.com/api/webhooks/99/Tok_en.1?thread_id=42');
  assert.equal(parseDiscordWebhookUrl('https://ptb.discord.com/api/webhooks/99/abc'),'https://ptb.discord.com/api/webhooks/99/abc');
  assert.equal(parseDiscordWebhookUrl('https://discordapp.com/api/webhooks/99/abc'),'https://discordapp.com/api/webhooks/99/abc');

  const db=wrap(new DatabaseSync(':memory:'));
  const posts=[];
  const result=await notifyPaperDiscord(
    {DISCORD_WEBHOOK_URL:WEBHOOK,DB:db},
    db,
    {ok:true,oracle:{events:[{type:'oracle_open',asset:'BTC',ticker:'KXBTC15M-FIXTURE',side:'YES',contracts:2,stake:1.08,ask:0.54,ev:0.08,balance:500}]},fomo:{events:[]}},
    captureDiscord(async()=>json({}),posts,()=>new Response(null,{status:302,headers:{Location:'https://evil.example/steal'}})),
    Date.now()
  );
  assert.equal(posts.length,1);
  assert.equal(posts[0].init.redirect,'manual');
  assert.equal(result.sent,0);
});

test('Oracle and FOMO paper events post $0 Paper Sim embeds without secrets',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite);
  const posts=[];
  const now=Date.now();
  await runBackgroundPaper(envFor(db,{DISCORD_WEBHOOK_URL:WEBHOOK}),captureDiscord(paperFetch(),posts),now);
  const text=titles(posts).join('\n');
  assert.ok(posts.length>=1);
  assert.match(text,/\$0 Paper Sim · Oracle 15m paper trade opened/);
  assert.match(text,/\$0 Paper Sim · FOMO Sol paper position opened/);
  assert.match(text,/No real-money execution/);
  assert.match(text,/BTC/);
  assert.match(text,/YES/);
  assert.match(text,/BONK/);
  for(const post of posts){
    assert.equal(post.init.method,'POST');
    assert.equal(post.init.redirect,'manual');
    assert.equal(post.init.headers['Content-Type'],'application/json');
    assert.deepEqual(post.body.allowed_mentions,{parse:[]});
    assert.ok(post.body.embeds.length<=10);
    assertNoSecrets(JSON.stringify(post.body));
  }
  const bg=await readBackgroundStatus(db);
  assert.equal(bg.discord_configured,true);
  assertNoSecrets(JSON.stringify(bg));

  const settleDb=wrap(new DatabaseSync(':memory:'));
  await ensureScoreboardTable(settleDb);
  const close=new Date(now-1000).toISOString();
  await recordCycle(settleDb,{
    asset:'BTC',ticker:'KXBTC15M-EXPIRE',target:100,value:101,yes:0.62,source_ms:now-2000,remaining:1,close_time:close,
    book:{yes_ask:0.54,no_ask:0.48,yes_bid:0.52,no_bid:0.46},ev:{yes:0.08,no:-0.04},advisor:advisor()
  },now-2000);
  await settleDb.prepare('UPDATE atlas_cycle_outcomes SET close_time=? WHERE ticker=?').bind(close,'KXBTC15M-EXPIRE').run();
  const settlePosts=[];
  await runBackgroundPaper(envFor(settleDb,{DISCORD_WEBHOOK_URL:WEBHOOK}),captureDiscord(paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})})),
    [ORIGIN+'/v1/fomo?filter=all']:()=>json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:0,pump:0,candidate:0},pools:[]})
  }),settlePosts),now);
  const settleText=titles(settlePosts).join('\n');
  assert.match(settleText,/\$0 Paper Sim · Oracle 15m cycle settled/);
  assert.match(settleText,/CALIBRATING · 1\/8/);
  assert.match(settleText,/WIN/);
  assertNoSecrets(JSON.stringify(settlePosts.map(post=>post.body)));

  const closeDb=wrap(new DatabaseSync(':memory:'));
  await ensureFomoPaperTables(closeDb);
  await closeDb.prepare('UPDATE fomo_paper_account SET cash=475, updated_at_ms=? WHERE id=1').bind(now).run();
  await closeDb.prepare(`INSERT INTO fomo_paper_positions
    (mint,symbol,pair_address,status,entry_usd,entry_price,tokens,entry_fee_usd,current_price,safety_note,quote_source,opened_at_ms)
    VALUES (?,?,?,'OPEN',25,1,25,0,1,'RUGCHECK_OK','jupiter',?)`).bind(MINT,'BONK',PAIR,now-1000).run();
  const closePosts=[];
  await runBackgroundPaper(envFor(closeDb,{DISCORD_WEBHOOK_URL:WEBHOOK}),captureDiscord(async url=>{
    const href=String(url);
    if(href.endsWith('/healthz'))return json({ok:true});
    const oracle=href.match(/\/v1\/oracle\?asset=(BTC|ETH|SOL|XRP)/);
    if(oracle)return json(livePayload(oracle[1],{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})}));
    if(href.includes('lite-api.jup.ag'))return json({outAmount:String(Math.round(21.5*1e6)),outUsdValue:21.5});
    if(href.includes('dexscreener.com'))return json({pairs:[{chainId:'solana',pairAddress:PAIR,priceUsd:String(21.5/25),liquidity:{usd:85000},baseToken:{address:MINT,decimals:0}}]});
    if(href.includes('/v1/fomo'))return json({pools:[]});
    return json({},404);
  },closePosts),now);
  const closeText=titles(closePosts).join('\n');
  assert.match(closeText,/\$0 Paper Sim · FOMO Sol paper position closed/);
  assert.match(closeText,/STOP_LOSS/);
  assert.match(closeText,/BONK/);
  assertNoSecrets(JSON.stringify(closePosts.map(post=>post.body)));
});

test('idle runs send zero Discord messages and do not spam hourly summaries within 60 min',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const idleFetch=paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})})),
    [ORIGIN+'/v1/fomo?filter=all']:()=>json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:0,pump:0,candidate:0},pools:[]})
  });
  const posts=[];
  const env=envFor(db,{DISCORD_WEBHOOK_URL:WEBHOOK});
  const t0=1_700_000_000_000;
  await runBackgroundPaper(env,captureDiscord(idleFetch,posts),t0);
  assert.equal(posts.length,0);
  await runBackgroundPaper(env,captureDiscord(idleFetch,posts),t0+60_000);
  assert.equal(posts.length,0);
  await runBackgroundPaper(env,captureDiscord(idleFetch,posts),t0+59*60_000);
  assert.equal(posts.length,0);
});

test('hourly summary fires once after 60 min',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const idleFetch=paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})})),
    [ORIGIN+'/v1/fomo?filter=all']:()=>json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:0,pump:0,candidate:0},pools:[]})
  });
  const posts=[];
  const env=envFor(db,{DISCORD_WEBHOOK_URL:WEBHOOK});
  const t0=1_700_000_000_000;
  await runBackgroundPaper(env,captureDiscord(idleFetch,posts),t0);
  assert.equal(posts.length,0);
  await runBackgroundPaper(env,captureDiscord(idleFetch,posts),t0+60*60_000);
  assert.equal(posts.length,1);
  const text=titles(posts).join('\n');
  assert.match(text,/\$0 Paper Sim · Hourly summary/);
  assert.match(text,/No real-money execution/);
  assert.match(text,/Oracle balance/);
  assert.match(text,/FOMO cash/);
  assertNoSecrets(JSON.stringify(posts[0].body));
  await runBackgroundPaper(env,captureDiscord(idleFetch,posts),t0+60*60_000+30_000);
  assert.equal(posts.length,1);
});

test('runner errors throttle to one alert per fingerprint per 30 min and recover once',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const posts=[];
  const t0=1_700_000_000_000;
  const fail={ok:false,oracle:{errors:1,events:[]},fomo:{ok:false,errors:1,events:[]},error_notes:['oracle db unavailable']};
  const healthy={ok:true,oracle:{errors:0,events:[]},fomo:{ok:true,errors:0,events:[]}};
  await notifyPaperDiscord({DISCORD_WEBHOOK_URL:WEBHOOK},db,fail,captureDiscord(async()=>json({}),posts),t0);
  assert.equal(posts.length,1);
  assert.match(titles(posts).join('\n'),/\$0 Paper Sim · Runner error/);
  assertNoSecrets(JSON.stringify(posts[0].body));
  await notifyPaperDiscord({DISCORD_WEBHOOK_URL:WEBHOOK},db,fail,captureDiscord(async()=>json({}),posts),t0+10*60_000);
  assert.equal(posts.length,1);
  await notifyPaperDiscord({DISCORD_WEBHOOK_URL:WEBHOOK},db,healthy,captureDiscord(async()=>json({}),posts),t0+11*60_000);
  assert.equal(posts.length,2);
  assert.match(titles(posts).join('\n'),/\$0 Paper Sim · Runner recovered/);
  await notifyPaperDiscord({DISCORD_WEBHOOK_URL:WEBHOOK},db,healthy,captureDiscord(async()=>json({}),posts),t0+12*60_000);
  assert.equal(posts.length,2);
  await notifyPaperDiscord({DISCORD_WEBHOOK_URL:WEBHOOK},db,fail,captureDiscord(async()=>json({}),posts),t0+41*60_000);
  assert.equal(posts.length,3);
});

test('Discord 429 sets cooldown_until_ms and skips later sends without throwing',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const posts=[];
  const t0=1_700_000_000_000;
  const summary={
    ok:true,
    oracle:{events:[{type:'oracle_open',asset:'ETH',ticker:'KXETH15M-FIXTURE',side:'NO',contracts:3,stake:1.44,ask:0.48,ev:0.07,balance:498}]},
    fomo:{events:[]}
  };
  await notifyPaperDiscord(
    {DISCORD_WEBHOOK_URL:WEBHOOK},
    db,
    summary,
    captureDiscord(async()=>json({}),posts,()=>new Response(JSON.stringify({retry_after:12.5}),{status:429,headers:{'Content-Type':'application/json'}})),
    t0
  );
  assert.equal(posts.length,1);
  const row=await db.prepare('SELECT cooldown_until_ms FROM atlas_discord_state WHERE id=1').first();
  assert.ok(Number(row.cooldown_until_ms)>=t0+12500);
  await notifyPaperDiscord(
    {DISCORD_WEBHOOK_URL:WEBHOOK},
    db,
    summary,
    captureDiscord(async()=>json({}),posts),
    t0+1000
  );
  assert.equal(posts.length,1);
});

test('event batching caps at 10 embeds and always sets allowed_mentions parse empty',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const posts=[];
  const events=Array.from({length:11},(_,i)=>({
    type:'oracle_open',asset:'BTC',ticker:'KXBTC15M-BATCH'+i,side:'YES',contracts:1,stake:0.54,ask:0.54,ev:0.08,balance:500
  }));
  await notifyPaperDiscord(
    {DISCORD_WEBHOOK_URL:WEBHOOK},
    db,
    {ok:true,oracle:{events},fomo:{events:[]}},
    captureDiscord(async()=>json({}),posts),
    1_700_000_000_000
  );
  assert.equal(posts.length,2);
  assert.equal(posts[0].body.embeds.length,10);
  assert.equal(posts[1].body.embeds.length,1);
  for(const post of posts){
    assert.deepEqual(post.body.allowed_mentions,{parse:[]});
    assert.ok(post.body.embeds.every(embed=>String(embed.title).includes('$0 Paper Sim')));
    assert.ok(post.body.embeds.every(embed=>embed.footer?.text==='No real-money execution'));
    assertNoSecrets(JSON.stringify(post.body));
  }
});

test('scoreboard.json and fomo-paper.json expose discord_configured without webhook secrets',async()=>{
  const secret='fixture-not-a-real-admin-credential-55720';
  const token='a'.repeat(43);
  const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  sqlite.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').run(hash,Math.floor(Date.now()/1000)+3600);
  const db=wrap(sqlite);
  await runBackgroundPaper({
    HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}},
    ATLAS_HQ_BACKEND_ORIGIN:ORIGIN,ATLAS_HQ_SERVICE_TOKEN:TOKEN,DISCORD_WEBHOOK_URL:WEBHOOK
  }, captureDiscord(paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})})),
    [ORIGIN+'/v1/fomo?filter=all']:()=>json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:0,pump:0,candidate:0},pools:[]})
  }),[]));
  const env={HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}}};
  const cookie='__Host-aztekk_hq='+token;
  const board=await handle(new Request('https://aztekkdigital.com/admin/atlas/scoreboard.json',{headers:{Cookie:cookie}}),env);
  const payload=await board.json();
  assert.equal(payload.background.discord_configured,true);
  assert.equal(JSON.stringify(payload).includes(HOOK_TOKEN),false);
  assert.equal(JSON.stringify(payload).includes(WEBHOOK),false);
  const fomo=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper.json',{headers:{Cookie:cookie}}),env);
  const fomoBody=await fomo.json();
  assert.equal(fomoBody.background.discord_configured,true);
  assert.equal(JSON.stringify(fomoBody).includes(HOOK_TOKEN),false);
});

test('clipDiscordError strips webhook and credential words',()=>{
  const clipped=clipDiscordError('POST '+WEBHOOK+' failed token secret password authorization webhook');
  assert.equal(clipped.includes(HOOK_TOKEN),false);
  assert.equal(/token|secret|password|authorization|webhook/i.test(clipped),false);
});
