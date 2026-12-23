import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {
  ensureFomoPaperTables,stepFomoPaper,readFomoPaper,resetFomoPaper,
  evaluateRugcheck,evaluateGoplus,checkTokenSafety,updateFomoPaperConfig
} from './fomo-paper.mjs';
import {handle} from './worker.mjs';

function wrap(db){
  return {prepare(sql){let p=[];const q=db.prepare(sql);return {
    bind(...v){p=v;return this;},
    first:async()=>q.get(...p)??null,
    all:async()=>({results:q.all(...p)}),
    run:async()=>q.run(...p)
  };}};
}

const MINT='DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
const PAIR='HJPjoWUrhoZzkNfRpHuieeFk9WcZWjwy6PBjZ81ngndJ';
const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

function json(data,status=200){
  return new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json'}});
}

function abortingFetch(){
  return async()=>{
    const err=new Error('aborted');
    err.name='AbortError';
    throw err;
  };
}

function marketFetch(extra={}){
  return async url=>{
    const href=String(url);
    if(extra[href])return extra[href]();
    if(href.includes('/v1/fomo'))return json({status:'ready',filter:'all',as_of:new Date().toISOString(),counts:{all:1,pump:0,candidate:1},pools:[{name:'BONK pool',address:PAIR,mint:MINT,symbol:'BONK',liquidity:85000,source:'fixture'}]});
    if(href.includes('rugcheck.xyz'))return json({score:12,score_normalised:8,mintAuthority:null,freezeAuthority:null,risks:[]});
    if(href.includes('gopluslabs.io'))return json({code:1,result:{[MINT]:{mintable:{status:'0'},freezable:{status:'0'}}}});
    if(href.includes('lite-api.jup.ag/swap/v2/order')){
      const parsed=new URL(href);
      const input=parsed.searchParams.get('inputMint');
      if(input===USDC)return json({outAmount:'2500000000',inUsdValue:25,outUsdValue:24.9});
      return json({outAmount:'25000000',inUsdValue:25,outUsdValue:25});
    }
    if(href.includes('dexscreener.com'))return json({pairs:[{chainId:'solana',pairAddress:PAIR,priceUsd:'0.00001',liquidity:{usd:85000},pairCreatedAt:Date.now()-3*86400000,baseToken:{address:MINT,symbol:'BONK',decimals:5},quoteToken:{address:USDC,decimals:6}}]});
    if(href.includes('geckoterminal.com'))return json({data:[]});
    return json({},404);
  };
}

test('rug gate rejects freeze authority, mint authority, and danger scores',()=>{
  assert.equal(evaluateRugcheck({freezeAuthority:MINT,mintAuthority:null,risks:[]}).reason,'FREEZE_AUTHORITY');
  assert.equal(evaluateRugcheck({freezeAuthority:null,mintAuthority:MINT,risks:[]}).reason,'MINT_AUTHORITY');
  assert.equal(evaluateRugcheck({score_normalised:81,risks:[]}).reason,'RUGCHECK_SCORE');
  assert.equal(evaluateRugcheck({risks:[{name:'Honeypot',level:'danger'}]}).ok,false);
  assert.equal(evaluateGoplus({result:{[MINT]:{freezable:{status:'1'},mintable:{status:'0'}}}},MINT).reason,'FREEZE_AUTHORITY');
  assert.equal(evaluateGoplus({result:{[MINT]:{freezable:{status:'0'},mintable:{status:'1'}}}},MINT).reason,'MINT_AUTHORITY');
  assert.equal(evaluateRugcheck({score_normalised:8,mintAuthority:null,freezeAuthority:null,risks:[]}).ok,true);
});

test('safety timeout abstains instead of buying',async()=>{
  const safety=await checkTokenSafety(MINT,abortingFetch());
  assert.equal(safety.ok,false);
  assert.equal(safety.reason,'SAFETY_TIMEOUT');
  const db=wrap(new DatabaseSync(':memory:'));
  await stepFomoPaper(db,{ATLAS_HQ_BACKEND_ORIGIN:'https://aztekk-atlas-hq-engine.onrender.com',ATLAS_HQ_SERVICE_TOKEN:'fake-only-token-1234567890-1234567890'},async url=>{
    if(String(url).includes('/v1/fomo'))return json({pools:[{name:'Risky',address:PAIR,mint:MINT,symbol:'RISK',liquidity:50000}]});
    const err=new Error('aborted');err.name='AbortError';throw err;
  });
  const paper=await readFomoPaper(db);
  assert.equal(paper.open_positions.length,0);
  assert.equal(paper.cash,500);
  assert.ok(paper.rejections.some(row=>row.reason==='SAFETY_TIMEOUT'));
});

test('Jupiter quote fill opens a $25 paper position and DexScreener fallback still prices',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const env={ATLAS_HQ_BACKEND_ORIGIN:'https://aztekk-atlas-hq-engine.onrender.com',ATLAS_HQ_SERVICE_TOKEN:'fake-only-token-1234567890-1234567890'};
  await stepFomoPaper(db,env,marketFetch());
  let paper=await readFomoPaper(db);
  assert.equal(paper.open_positions.length,1);
  assert.equal(paper.open_positions[0].quote_source,'jupiter');
  assert.equal(paper.open_positions[0].entry_usd,25);
  assert.equal(paper.cash,475);

  const db2=wrap(new DatabaseSync(':memory:'));
  await stepFomoPaper(db2,env,marketFetch({
    ['https://lite-api.jup.ag/swap/v2/order?inputMint='+USDC+'&outputMint='+MINT+'&amount=25000000']:()=>json({error:'rate limited'},429)
  }));
  paper=await readFomoPaper(db2);
  assert.equal(paper.open_positions.length,1);
  assert.equal(paper.open_positions[0].quote_source,'dexscreener');
  assert.ok(paper.open_positions[0].tokens>0);
});

test('open positions exit on stop-loss, take-profit, max hold, and liquidity collapse',async()=>{
  const env={};
  async function seed(db,openedAt){
    await ensureFomoPaperTables(db);
    await db.prepare('UPDATE fomo_paper_account SET cash=475, updated_at_ms=? WHERE id=1').bind(Date.now()).run();
    await db.prepare(`INSERT INTO fomo_paper_positions
      (mint,symbol,pair_address,status,entry_usd,entry_price,tokens,entry_fee_usd,current_price,safety_note,quote_source,opened_at_ms)
      VALUES (?,?,?,'OPEN',25,1,25,0,1,'RUGCHECK_OK','jupiter',?)`).bind(MINT,'BONK',PAIR,openedAt).run();
  }
  const cases=[
    {name:'STOP_LOSS',outUsd:21.5,liq:85000,opened:Date.now()-1000},
    {name:'TAKE_PROFIT',outUsd:32,liq:85000,opened:Date.now()-1000},
    {name:'MAX_HOLD',outUsd:25,liq:85000,opened:Date.now()-7*60*60*1000},
    {name:'NO_LIQUIDITY',outUsd:25,liq:900,opened:Date.now()-1000}
  ];
  for(const row of cases){
    const db=wrap(new DatabaseSync(':memory:'));
    await seed(db,row.opened);
    await stepFomoPaper(db,env,async url=>{
      const href=String(url);
      if(href.includes('lite-api.jup.ag'))return json({outAmount:String(Math.round(row.outUsd*1e6)),outUsdValue:row.outUsd});
      if(href.includes('dexscreener.com'))return json({pairs:[{chainId:'solana',pairAddress:PAIR,priceUsd:String(row.outUsd/25),liquidity:{usd:row.liq},baseToken:{address:MINT,decimals:0}}]});
      return json({pools:[]});
    },Date.now());
    const paper=await readFomoPaper(db);
    assert.equal(paper.open_positions.length,0,row.name);
    assert.equal(paper.closed_trades[0].exit_reason,row.name);
    if(row.name==='NO_LIQUIDITY')assert.equal(paper.closed_trades[0].pnl_usd,-25);
  }
});

test('FOMO paper endpoints stay admin-only and reset requires same origin',async()=>{
  const secret='fixture-not-a-real-admin-credential-55720';
  const token='a'.repeat(43);
  const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  sqlite.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').run(hash,Math.floor(Date.now()/1000)+3600);
  const db=wrap(sqlite);
  await resetFomoPaper(db);
  const env={HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}}};
  assert.equal((await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper.json'),env)).status,401);
  const cookie='__Host-aztekk_hq='+token;
  const read=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper.json',{headers:{Cookie:cookie}}),env);
  assert.equal(read.status,200);
  const body=await read.json();
  assert.equal(body.cash,500);
  assert.equal((await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper/reset',{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.example'}}),env)).status,403);
  const reset=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper/reset',{method:'POST',headers:{Cookie:cookie,Origin:'https://aztekkdigital.com'}}),env);
  assert.equal(reset.status,200);
  assert.equal((await reset.json()).paper.cash,500);
});

test('paused FOMO paper still exits open positions and skips new entries',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  const env={ATLAS_HQ_BACKEND_ORIGIN:'https://aztekk-atlas-hq-engine.onrender.com',ATLAS_HQ_SERVICE_TOKEN:'fake-only-token-1234567890-1234567890'};
  await ensureFomoPaperTables(db);
  await db.prepare('UPDATE fomo_paper_account SET cash=475, updated_at_ms=? WHERE id=1').bind(Date.now()).run();
  await db.prepare(`INSERT INTO fomo_paper_positions
    (mint,symbol,pair_address,status,entry_usd,entry_price,tokens,entry_fee_usd,current_price,safety_note,quote_source,opened_at_ms)
    VALUES (?,?,?,'OPEN',25,1,25,0,1,'RUGCHECK_OK','jupiter',?)`).bind(MINT,'BONK',PAIR,Date.now()-1000).run();
  await updateFomoPaperConfig(db,{enabled:false});
  await stepFomoPaper(db,env,async url=>{
    const href=String(url);
    if(href.includes('lite-api.jup.ag'))return json({outAmount:String(Math.round(32*1e6)),outUsdValue:32});
    if(href.includes('dexscreener.com'))return json({pairs:[{chainId:'solana',pairAddress:PAIR,priceUsd:String(32/25),liquidity:{usd:85000},baseToken:{address:MINT,decimals:0}}]});
    if(href.includes('/v1/fomo'))return json({pools:[{name:'NEW',address:PAIR,mint:MINT,symbol:'NEW',liquidity:85000}]});
    return json({pools:[]});
  },Date.now());
  let paper=await readFomoPaper(db);
  assert.equal(paper.enabled,false);
  assert.equal(paper.account.enabled,false);
  assert.equal(paper.open_positions.length,0);
  assert.equal(paper.closed_trades[0].exit_reason,'TAKE_PROFIT');

  const db2=wrap(new DatabaseSync(':memory:'));
  await updateFomoPaperConfig(db2,{enabled:false});
  await stepFomoPaper(db2,env,marketFetch());
  paper=await readFomoPaper(db2);
  assert.equal(paper.open_positions.length,0);
  assert.equal(paper.cash,500);
});

test('FOMO paper config and preset reset stay admin-only and same-origin checked',async()=>{
  const secret='fixture-not-a-real-admin-credential-55720';
  const token='a'.repeat(43);
  const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  sqlite.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').run(hash,Math.floor(Date.now()/1000)+3600);
  const db=wrap(sqlite);
  await resetFomoPaper(db);
  const env={HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}}};
  const cookie='__Host-aztekk_hq='+token;
  assert.equal((await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper/config',{method:'POST'}),env)).status,401);
  assert.equal((await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper/config',{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.example'}}),env)).status,403);
  const bad=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper/config',{
    method:'POST',headers:{Cookie:cookie,Origin:'https://aztekkdigital.com','Content-Type':'application/json'},
    body:JSON.stringify({enabled:'paused'})
  }),env);
  assert.equal(bad.status,400);
  const paused=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper/config',{
    method:'POST',headers:{Cookie:cookie,Origin:'https://aztekkdigital.com','Content-Type':'application/json'},
    body:JSON.stringify({enabled:false})
  }),env);
  assert.equal(paused.status,200);
  assert.equal((await paused.json()).paper.enabled,false);
  const read=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper.json',{headers:{Cookie:cookie}}),env);
  const payload=await read.json();
  assert.equal(payload.enabled,false);
  assert.equal(payload.account.enabled,false);
  const reset=await handle(new Request('https://aztekkdigital.com/admin/atlas/fomo-paper/reset',{
    method:'POST',headers:{Cookie:cookie,Origin:'https://aztekkdigital.com','Content-Type':'application/json'},
    body:JSON.stringify({starting_balance:1000})
  }),env);
  assert.equal(reset.status,200);
  const paper=(await reset.json()).paper;
  assert.equal(paper.cash,1000);
  assert.equal(paper.starting_balance,1000);
});
