import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {scheduled, handle} from './worker.mjs';
import {stepOraclePaper, runBackgroundPaper} from './atlas-paper-bg.mjs';
import {ensureScoreboardTable, readBackgroundStatus, updatePaperConfig, recordCycle} from './atlas-scoreboard.mjs';
import {ensureFomoPaperTables, updateFomoPaperConfig, readFomoPaper} from './fomo-paper.mjs';
import {fetchOracleSnapshot} from './atlas-live.mjs';

function wrap(db, writes){
  return {prepare(sql){let p=[];const q=db.prepare(sql);return {
    bind(...v){p=v;return this;},
    first:async()=>q.get(...p)??null,
    all:async()=>({results:q.all(...p)}),
    run:async()=>{
      const result=q.run(...p);
      if(writes&&/^\s*(INSERT|UPDATE|DELETE)/i.test(sql))writes.count++;
      return result;
    }
  };}};
}

const TOKEN='fake-only-token-1234567890-1234567890';
const ORIGIN='https://aztekk-atlas-hq-engine.onrender.com';
const MINT='DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const PAIR='HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ';
const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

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
    market:{asset,ticker,target:'100.5',open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},
    experimental:{yes:extra.yes??0.62,lean:'YES'},
    index:{status:'fresh',source_ms:now-400,value:101.2,series:[{time_ms:now-400,value:101.2}]},
    book:{time:now-200,yes_bid:.52,yes_ask:.54,no_bid:.46,no_ask:.48},
    ev:{yes:.08,no:-.04},
    advisor:extra.advisor===undefined?advisor():extra.advisor,
    ...extra,
    asset,
    market:{asset,ticker,target:'100.5',open:new Date(now-300000).toISOString(),close:extra.close_time?extra.close_time:new Date(now+600000).toISOString(),...(extra.market||{})}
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

function envFor(db){
  return {ATLAS_HQ_BACKEND_ORIGIN:ORIGIN,ATLAS_HQ_SERVICE_TOKEN:TOKEN,DB:db};
}

async function runScheduled(env, fetcher){
  const pending=[];
  const original=globalThis.fetch;
  globalThis.fetch=fetcher;
  try{
    await scheduled({},env,{waitUntil(p){pending.push(p);}});
    await Promise.all(pending);
  }finally{globalThis.fetch=original;}
}

test('scheduled opens Oracle paper trades for BTC/ETH/SOL/XRP with zero browser requests',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite);
  await runScheduled(envFor(db), paperFetch());
  const rows=sqlite.prepare('SELECT asset, locked_call, action, paper_contracts FROM atlas_cycle_outcomes ORDER BY asset').all();
  assert.deepEqual(rows.map(row=>row.asset),['BTC','ETH','SOL','XRP']);
  for(const row of rows){
    assert.equal(row.locked_call,'YES');
    assert.equal(row.action,'ENTER_YES');
    assert.ok(Number(row.paper_contracts)>0);
  }
  const bg=await readBackgroundStatus(db);
  assert.ok(Number(bg.last_run_ms)>0);
  assert.equal(bg.oracle.opened,4);
  assert.equal(JSON.stringify(bg).includes(TOKEN),false);
});

test('scheduled skips SIT_OUT and WAIT, dedupes the same cycle, and honors paper.enabled=false',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite);
  await runScheduled(envFor(db), paperFetch({
    oracle:asset=>json(livePayload(asset,{
      advisor:asset==='BTC'?advisor({locked_call:'SIT_OUT',action:'SIT_OUT'}):asset==='ETH'?advisor({locked_call:'YES',action:'WAIT'}):advisor()
    }))
  }));
  let btc=sqlite.prepare('SELECT paper_contracts, locked_call FROM atlas_cycle_outcomes WHERE asset=?').get('BTC');
  let eth=sqlite.prepare('SELECT paper_contracts, action FROM atlas_cycle_outcomes WHERE asset=?').get('ETH');
  assert.equal(btc.locked_call,'SIT_OUT');
  assert.equal(btc.paper_contracts,null);
  assert.equal(eth.action,'WAIT');
  assert.equal(eth.paper_contracts,null);
  const sol=sqlite.prepare('SELECT paper_contracts FROM atlas_cycle_outcomes WHERE asset=?').get('SOL');
  assert.ok(Number(sol.paper_contracts)>0);

  await runScheduled(envFor(db), paperFetch({
    oracle:asset=>json(livePayload(asset,{
      advisor:asset==='BTC'?advisor({locked_call:'SIT_OUT',action:'SIT_OUT'}):asset==='ETH'?advisor({locked_call:'YES',action:'WAIT'}):advisor()
    }))
  }));
  const count=sqlite.prepare('SELECT COUNT(*) AS n FROM atlas_cycle_outcomes').get();
  assert.equal(Number(count.n),4);
  const opened=sqlite.prepare('SELECT COUNT(*) AS n FROM atlas_cycle_outcomes WHERE paper_contracts>0').get();
  assert.equal(Number(opened.n),2);
  const solAgain=sqlite.prepare('SELECT paper_contracts FROM atlas_cycle_outcomes WHERE asset=?').get('SOL');
  assert.equal(solAgain.paper_contracts,sol.paper_contracts);

  const paused=wrap(new DatabaseSync(':memory:'));
  await updatePaperConfig(paused,{enabled:false});
  await runScheduled(envFor(paused), paperFetch());
  const filled=await paused.prepare('SELECT COUNT(*) AS n FROM atlas_cycle_outcomes WHERE paper_contracts>0').first();
  const locked=await paused.prepare('SELECT COUNT(*) AS n FROM atlas_cycle_outcomes').first();
  assert.equal(Number(locked.n),4);
  assert.equal(Number(filled.n),0);
});

test('scheduled settles expired Oracle cycles from Kalshi results',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite);
  await ensureScoreboardTable(db);
  const close=new Date(Date.now()-1000).toISOString();
  await recordCycle(db,{
    asset:'BTC',ticker:'KXBTC15M-EXPIRE',target:100,value:101,yes:0.62,source_ms:Date.now()-2000,remaining:1,close_time:close,
    book:{yes_ask:0.54,no_ask:0.48,yes_bid:0.52,no_bid:0.46},ev:{yes:0.08,no:-0.04},advisor:advisor()
  },Date.now()-2000);
  sqlite.prepare('UPDATE atlas_cycle_outcomes SET close_time=? WHERE ticker=?').run(close,'KXBTC15M-EXPIRE');
  await runScheduled(envFor(db), paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})}))
  }));
  const row=sqlite.prepare('SELECT outcome, paper_pnl FROM atlas_cycle_outcomes WHERE ticker=?').get('KXBTC15M-EXPIRE');
  assert.equal(row.outcome,'YES');
  assert.ok(Number(row.paper_pnl)>0);
});

test('scheduled runs FOMO paper, opens eligible trades, and honors fomo.enabled=false',async()=>{
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite);
  await runScheduled(envFor(db), paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})}))
  }));
  let paper=await readFomoPaper(db);
  assert.equal(paper.open_positions.length,1);
  assert.equal(paper.open_positions[0].symbol,'BONK');
  assert.ok(paper.background.last_run_ms>0);

  const paused=wrap(new DatabaseSync(':memory:'));
  await ensureFomoPaperTables(paused);
  await updateFomoPaperConfig(paused,{enabled:false});
  await runScheduled(envFor(paused), paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})}))
  }));
  paper=await readFomoPaper(paused);
  assert.equal(paper.enabled,false);
  assert.equal(paper.open_positions.length,0);
  assert.equal(paper.cash,500);
});

test('idle background runs keep D1 writes lean and malformed backend responses fail closed',async()=>{
  const writes={count:0};
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite,writes);
  const env=envFor(db);
  const fetcher=paperFetch({
    oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})})),
    [ORIGIN+'/v1/fomo?filter=all']:()=>json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:0,pump:0,candidate:0},pools:[]})
  });
  await runBackgroundPaper(env,fetcher);
  const afterFirst=writes.count;
  writes.count=0;
  await runBackgroundPaper(env,fetcher);
  assert.ok(writes.count<=6,'idle writes '+writes.count+' after first '+afterFirst);
  assert.ok(writes.count<afterFirst);

  const broken=wrap(new DatabaseSync(':memory:'));
  const summary=await runBackgroundPaper(envFor(broken), async url=>{
    const href=String(url);
    if(href.endsWith('/healthz'))return new Response('nope',{status:503});
    if(href.includes('/v1/oracle'))return new Response('not-json',{status:200,headers:{'Content-Type':'text/plain'}});
    if(href.includes('/v1/fomo'))return new Response('timeout',{status:504});
    throw Object.assign(new Error('aborted'),{name:'AbortError'});
  });
  assert.equal(summary.oracle.opened,0);
  assert.equal((await broken.prepare('SELECT COUNT(*) AS n FROM atlas_cycle_outcomes').first()).n,0);
  const bg=await readBackgroundStatus(broken);
  assert.ok(bg.last_run_ms>0);
});

test('scoreboard.json exposes background heartbeat without secrets',async()=>{
  const secret='fixture-not-a-real-admin-credential-55720';
  const token='a'.repeat(43);
  const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  sqlite.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').run(hash,Math.floor(Date.now()/1000)+3600);
  const db=wrap(sqlite);
  await runBackgroundPaper({
    HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}},
    ATLAS_HQ_BACKEND_ORIGIN:ORIGIN,ATLAS_HQ_SERVICE_TOKEN:TOKEN
  }, paperFetch({oracle:asset=>json(livePayload(asset,{advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'})}))}));
  const env={HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}}};
  const cookie='__Host-aztekk_hq='+token;
  const board=await handle(new Request('https://aztekkdigital.com/admin/atlas/scoreboard.json',{headers:{Cookie:cookie}}),env);
  assert.equal(board.status,200);
  const payload=await board.json();
  assert.equal(typeof payload.background.last_run_ms,'number');
  assert.equal(JSON.stringify(payload).includes(TOKEN),false);
  const fomo=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper.json',{headers:{Cookie:cookie}}),env);
  const fomoBody=await fomo.json();
  assert.equal(typeof fomoBody.background.last_run_ms,'number');
  assert.equal(JSON.stringify(fomoBody).includes(TOKEN),false);
});

test('fetchOracleSnapshot reuses live sanitizer and times out closed',async()=>{
  const env={ATLAS_HQ_BACKEND_ORIGIN:ORIGIN,ATLAS_HQ_SERVICE_TOKEN:TOKEN};
  const ok=await fetchOracleSnapshot(env,'BTC',async()=>json(livePayload('BTC')));
  assert.equal(ok.ok,true);
  assert.equal(ok.model.asset,'BTC');
  const bad=await fetchOracleSnapshot(env,'BTC',async()=>json({schema:1}));
  assert.equal(bad.ok,false);
  const timed=await fetchOracleSnapshot(env,'ETH',async()=>{
    const err=new Error('aborted');err.name='AbortError';throw err;
  });
  assert.equal(timed.ok,false);
});

test('stepOraclePaper records independently of a browser live poll',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const summary=await stepOraclePaper(db,envFor(db),paperFetch());
  assert.equal(summary.opened,4);
  assert.equal(summary.recorded,4);
});
