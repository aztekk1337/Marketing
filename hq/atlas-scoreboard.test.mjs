import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {
  appendReplayPoint,ensureScoreboardTable,recordCycle,resolvePendingCycles,
  readScoreboard,serveAtlasScoreboard,resetScoreboardThrottle,pingAtlasBackend,
  paperEntryPlan,paperSettlementPnl,kalshiPaperFee,readPaperScoreboard,resetPaperAccount,
  updatePaperConfig,clampFixedStake
} from './atlas-scoreboard.mjs';
import {handle, scheduled} from './worker.mjs';
import {serveAtlasLive} from './atlas-live.mjs';

function wrap(db){
  return {prepare(sql){let p=[];const q=db.prepare(sql);return {
    bind(...v){p=v;return this;},
    first:async()=>q.get(...p)??null,
    all:async()=>({results:q.all(...p)}),
    run:async()=>q.run(...p)
  };}};
}

function advisor(extra={}){
  return {locked_call:'YES',locked_at_ms:1_700_000_000_000,action:'ENTER_YES',reasons:[],sit_out_flags:{},market_flow:{},...extra};
}

function snap(extra={}){
  return {
    asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:47555.94,value:47416.14,yes:0.62,
    source_ms:1_700_000_000_000,remaining:600000,
    book:{yes_ask:0.54,no_ask:0.48,yes_bid:0.52,no_bid:0.46},
    ev:{yes:0.08,no:-0.04},advisor:advisor(),...extra
  };
}

test('appendReplayPoint stores at most one sample every 15s and caps at 60',()=>{
  let points=[];
  points=appendReplayPoint(points,1000,100);
  points=appendReplayPoint(points,5000,101);
  assert.equal(points.length,1);
  assert.deepEqual(points[0],[5000,101]);
  points=appendReplayPoint(points,21000,102);
  assert.equal(points.length,2);
  assert.deepEqual(points[1],[21000,102]);
  for(let i=0;i<70;i++)points=appendReplayPoint(points,21000+(i+1)*15000,100+i);
  assert.equal(points.length,60);
});

test('recordCycle stores call-time ask and never overwrites it with a later cheaper ask',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  await recordCycle(db,snap(),1_700_000_000_100);
  let row=await db.prepare('SELECT call_ask, call_ev, target_price, replay_points, locked_call FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.equal(row.call_ask,0.54);
  assert.equal(row.call_ev,0.08);
  assert.equal(row.target_price,47555.94);
  assert.equal(row.locked_call,'YES');
  await recordCycle(db,snap({
    value:47440,source_ms:1_700_000_020_000,
    book:{yes_ask:0.40,no_ask:0.62},
    ev:{yes:0.20,no:-0.1}
  }),1_700_000_020_000);
  row=await db.prepare('SELECT call_ask, call_ev, replay_points FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.equal(row.call_ask,0.54);
  assert.equal(row.call_ev,0.08);
  const points=JSON.parse(row.replay_points);
  assert.equal(points.length,2);
});

test('SIT_OUT can upgrade to a locked YES and capture the ask at that lock',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  await recordCycle(db,snap({advisor:advisor({locked_call:'SIT_OUT',action:'SIT_OUT'}),book:{yes_ask:0.51,no_ask:0.51}}),1000);
  let row=await db.prepare('SELECT locked_call, call_ask FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.equal(row.locked_call,'SIT_OUT');
  assert.equal(row.call_ask,null);
  await recordCycle(db,snap({advisor:advisor({locked_call:'YES',action:'ENTER_YES'}),book:{yes_ask:0.57,no_ask:0.45}}),2000);
  row=await db.prepare('SELECT locked_call, action, call_ask FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.equal(row.locked_call,'YES');
  assert.equal(row.action,'ENTER_YES');
  assert.equal(row.call_ask,0.57);
});

test('resolvePendingCycles writes Kalshi YES/NO results and scoreboard replay payload',async()=>{
  resetScoreboardThrottle();
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite);
  await ensureScoreboardTable(db);
  const close=new Date(Date.now()-1000).toISOString();
  await recordCycle(db,snap({remaining:1,close_time:close}),Date.now()-2000);
  sqlite.prepare('UPDATE atlas_cycle_outcomes SET close_time=? WHERE ticker=?').run(close,'KXBTC15M-FIXTURE');
  const resolved=await resolvePendingCycles(db,async url=>{
    assert.match(String(url),/api\.elections\.kalshi\.com\/trade-api\/v2\/markets\/KXBTC15M-FIXTURE/);
    return Response.json({market:{result:'Yes'}});
  });
  assert.equal(resolved,1);
  const board=await readScoreboard(db);
  assert.equal(board.resolved,1);
  assert.equal(board.wins,1);
  assert.equal(board.win_rate,1);
  assert.equal(board.recent[0].correct,true);
  assert.equal(board.recent[0].replay.call_ask,0.54);
  assert.ok(board.recent[0].replay.points.length>=1);
  assert.equal(board.latest_replay,'KXBTC15M-FIXTURE');
});

test('scoreboard.json is admin-only and can return a single replay',async()=>{
  resetScoreboardThrottle();
  const secret='fixture-not-a-real-admin-credential-55720';
  const token='a'.repeat(43);
  const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  sqlite.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').run(hash,Math.floor(Date.now()/1000)+3600);
  const db=wrap(sqlite);
  await recordCycle(db,snap(),Date.now());
  const env={HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}}};
  const unsigned=await handle(new Request('https://aztekkdigital.com/admin/atlas/scoreboard.json'),env);
  assert.equal(unsigned.status,401);
  const cookie='__Host-aztekk_hq='+token;
  const board=await handle(new Request('https://aztekkdigital.com/admin/atlas/scoreboard.json',{headers:{Cookie:cookie}}),env);
  assert.equal(board.status,200);
  const body=await board.json();
  assert.equal(typeof body.resolved,'number');
  const replay=await serveAtlasScoreboard(new Request('https://aztekkdigital.com/admin/atlas/scoreboard.json?replay=KXBTC15M-FIXTURE'),env,{},null,async()=>Response.json({market:{}}));
  assert.equal(replay.status,200);
  const payload=await replay.json();
  assert.equal(payload.call_ask,0.54);
  assert.equal(payload.locked_call,'YES');
  assert.ok(payload.points.length>=1);
});

test('scheduled keep-alive pings healthz and live recording stays non-blocking',async()=>{
  const calls=[];
  const env={
    ATLAS_HQ_BACKEND_ORIGIN:'https://aztekk-atlas-hq-engine.onrender.com',
    ATLAS_HQ_SERVICE_TOKEN:'fake-only-token-1234567890-1234567890',
    DB:wrap(new DatabaseSync(':memory:'))
  };
  const pending=[];
  const ctx={waitUntil(p){pending.push(p);}};
  const original=globalThis.fetch;
  globalThis.fetch=async url=>{calls.push(String(url));return new Response('ok');};
  try{
    await scheduled({},env,ctx);
    await Promise.all(pending);
    assert.ok(calls.some(url=>url==='https://aztekk-atlas-hq-engine.onrender.com/healthz'));
  }finally{globalThis.fetch=original;}
  await pingAtlasBackend({ATLAS_HQ_BACKEND_ORIGIN:'http://evil.example'},async()=>{throw Error('should not fetch');});
});

test('serveAtlasLive records advisor cycles without waiting on D1',async()=>{
  const origin='https://aztekk-fixture.onrender.com';
  const db=wrap(new DatabaseSync(':memory:'));
  const now=Date.now();
  const live={schema:1,mode:'live',asset:'BTC',transport:'websocket',observed_at_ms:now-200,
    market:{asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:'47555.94',open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},
    experimental:{yes:.62,lean:'YES'},
    index:{status:'fresh',source_ms:now-400,value:47416.14,series:[{time_ms:now-400,value:47416.14}]},
    book:{time:now-200,yes_bid:.52,yes_ask:.54,no_bid:.46,no_ask:.48},
    ev:{yes:.08,no:-.04},
    advisor:advisor({locked_at_ms:now-1000})};
  let waited=null;
  const ctx={waitUntil(p){waited=p;}};
  const started=Date.now();
  const result=await serveAtlasLive(
    new Request('https://aztekkdigital.com/admin/atlas/live?asset=BTC'),
    new URL('https://aztekkdigital.com/admin/atlas/live?asset=BTC'),
    {ATLAS_HQ_BACKEND_ORIGIN:origin,ATLAS_HQ_SERVICE_TOKEN:'fake-only-token-1234567890-1234567890',DB:db},
    {},
    async()=>Response.json(live),
    ctx
  );
  assert.equal(result.status,200);
  assert.ok(Date.now()-started<1000);
  assert.ok(waited);
  await waited;
  const row=await db.prepare('SELECT call_ask, locked_call FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.equal(row.locked_call,'YES');
  assert.equal(row.call_ask,.54);
});

test('paper entry uses quarter-Kelly, Kalshi fee, and skips SIT_OUT/WAIT',()=>{
  assert.equal(kalshiPaperFee(0.54),0.02);
  const plan=paperEntryPlan({locked:'YES',action:'ENTER_YES',ask:0.54,fair:0.62,ev:0.08,balance:500});
  assert.ok(plan.paper_contracts>0);
  assert.equal(plan.paper_stake,plan.paper_contracts*0.54);
  assert.equal(plan.paper_fee,plan.paper_contracts*0.02);
  assert.ok(plan.fraction<=0.05);
  assert.equal(paperEntryPlan({locked:'SIT_OUT',action:'SIT_OUT',ask:0.54,fair:0.62,ev:0.08,balance:500}),null);
  assert.equal(paperEntryPlan({locked:'YES',action:'WAIT',ask:0.54,fair:0.62,ev:0.08,balance:500}),null);
  const fallback=paperEntryPlan({locked:'YES',action:'ENTER_YES',ask:0.40,fair:null,ev:0.05,balance:500});
  assert.equal(fallback.fraction,0.02);
  assert.equal(fallback.paper_contracts,Math.floor((500*0.02)/0.40));
});

test('recordCycle freezes paper stake at lock and never overwrites it later',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  await recordCycle(db,snap(),1_700_000_000_100);
  let row=await db.prepare('SELECT paper_stake, paper_contracts, paper_fee, paper_pnl FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.ok(row.paper_contracts>0);
  const frozen={stake:row.paper_stake,contracts:row.paper_contracts,fee:row.paper_fee};
  await recordCycle(db,snap({
    value:47440,source_ms:1_700_000_020_000,
    book:{yes_ask:0.40,no_ask:0.62},
    ev:{yes:0.20,no:-0.1}
  }),1_700_000_020_000);
  row=await db.prepare('SELECT paper_stake, paper_contracts, paper_fee FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.equal(row.paper_stake,frozen.stake);
  assert.equal(row.paper_contracts,frozen.contracts);
  assert.equal(row.paper_fee,frozen.fee);
});

test('paper settlement writes win/loss P&L, drawdown, and reset hides prior fills',async()=>{
  resetScoreboardThrottle();
  const sqlite=new DatabaseSync(':memory:');
  const db=wrap(sqlite);
  const close=new Date(Date.now()-1000).toISOString();
  await recordCycle(db,snap({remaining:1,close_time:close}),Date.now()-2000);
  sqlite.prepare('UPDATE atlas_cycle_outcomes SET close_time=? WHERE ticker=?').run(close,'KXBTC15M-FIXTURE');
  const locked=await db.prepare('SELECT paper_contracts, paper_fee, call_ask FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  await resolvePendingCycles(db,async()=>Response.json({market:{result:'Yes'}}));
  let row=await db.prepare('SELECT paper_pnl FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  const win=paperSettlementPnl({locked:'YES',outcome:'YES',ask:locked.call_ask,contracts:locked.paper_contracts,fee:locked.paper_fee});
  assert.equal(row.paper_pnl,win);
  let paper=await readPaperScoreboard(db);
  assert.equal(paper.wins,1);
  assert.equal(paper.trades,1);
  assert.ok(paper.total_pnl>0);
  assert.equal(paper.balance,500+paper.total_pnl);

  await recordCycle(db,snap({ticker:'KXETH15M-FIXTURE',asset:'ETH',remaining:1,close_time:close,advisor:advisor({locked_call:'NO',action:'ENTER_NO'}),book:{yes_ask:0.40,no_ask:0.58},ev:{yes:-0.04,no:0.07},yes:0.38}),Date.now()-1500);
  sqlite.prepare('UPDATE atlas_cycle_outcomes SET close_time=? WHERE ticker=?').run(close,'KXETH15M-FIXTURE');
  const lost=await db.prepare('SELECT paper_contracts, paper_fee, call_ask FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-FIXTURE').first();
  await resolvePendingCycles(db,async()=>Response.json({market:{result:'Yes'}}));
  row=await db.prepare('SELECT paper_pnl FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-FIXTURE').first();
  assert.equal(row.paper_pnl,paperSettlementPnl({locked:'NO',outcome:'YES',ask:lost.call_ask,contracts:lost.paper_contracts,fee:lost.paper_fee}));
  paper=await readPaperScoreboard(db);
  assert.equal(paper.losses,1);
  assert.ok(paper.max_drawdown>0);

  const resetAt=Date.now()+10;
  await resetPaperAccount(db,500,resetAt);
  paper=await readPaperScoreboard(db);
  assert.equal(paper.balance,500);
  assert.equal(paper.trades,0);
  assert.equal(paper.recent_trades.length,0);
});

test('paper reset is admin-only, same-origin checked, and clamps starting balance',async()=>{
  const secret='fixture-not-a-real-admin-credential-55720';
  const token='a'.repeat(43);
  const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  sqlite.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').run(hash,Math.floor(Date.now()/1000)+3600);
  const db=wrap(sqlite);
  await ensureScoreboardTable(db);
  const env={HQ_ADMIN_PASSWORD:secret,DB:db,ASSETS:{fetch(){return new Response('public');}}};
  const unsigned=await handle(new Request('https://aztekkdigital.com/admin/atlas/paper/reset',{method:'POST'}),env);
  assert.equal(unsigned.status,401);
  const cookie='__Host-aztekk_hq='+token;
  const badOrigin=await handle(new Request('https://aztekkdigital.com/admin/atlas/paper/reset',{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.example'}}),env);
  assert.equal(badOrigin.status,403);
  const ok=await handle(new Request('https://aztekkdigital.com/admin/atlas/paper/reset',{
    method:'POST',headers:{Cookie:cookie,Origin:'https://aztekkdigital.com','Content-Type':'application/json'},
    body:JSON.stringify({starting_balance:20})
  }),env);
  assert.equal(ok.status,200);
  const body=await ok.json();
  assert.equal(body.paper.starting_balance,50);
  const board=await handle(new Request('https://aztekkdigital.com/admin/atlas/scoreboard.json',{headers:{Cookie:cookie}}),env);
  const payload=await board.json();
  assert.equal(payload.paper.starting_balance,50);
  assert.equal(payload.paper.balance,50);
  assert.equal(payload.paper.enabled,true);
  assert.equal(payload.paper.sizing_mode,'kelly');
  assert.equal(payload.paper.fixed_stake,25);
});

test('paper config pause skips new entries, fixed stake sizes fills, and config stays admin-only',async()=>{
  assert.equal(clampFixedStake(1),5);
  assert.equal(clampFixedStake(900),500);
  const kelly=paperEntryPlan({locked:'YES',action:'ENTER_YES',ask:0.54,fair:0.62,ev:0.08,balance:500,sizing_mode:'kelly'});
  const fixed=paperEntryPlan({locked:'YES',action:'ENTER_YES',ask:0.50,fair:0.62,ev:0.08,balance:500,sizing_mode:'fixed',fixed_stake:25});
  assert.ok(kelly.paper_contracts>0);
  assert.equal(fixed.paper_contracts,Math.floor(25/0.50));
  assert.equal(fixed.paper_stake,fixed.paper_contracts*0.50);

  const db=wrap(new DatabaseSync(':memory:'));
  await updatePaperConfig(db,{enabled:false});
  await recordCycle(db,snap(),1_700_000_000_100);
  let row=await db.prepare('SELECT paper_contracts, locked_call FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-FIXTURE').first();
  assert.equal(row.locked_call,'YES');
  assert.equal(row.paper_contracts,null);
  await updatePaperConfig(db,{enabled:true,sizing_mode:'fixed',fixed_stake:10});
  await recordCycle(db,snap({ticker:'KXETH15M-FIXTURE',asset:'ETH'}),1_700_000_000_200);
  row=await db.prepare('SELECT paper_contracts, paper_stake, call_ask FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-FIXTURE').first();
  assert.equal(row.paper_contracts,Math.floor(10/row.call_ask));

  const secret='fixture-not-a-real-admin-credential-55720';
  const token='a'.repeat(43);
  const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
  const sqlite=new DatabaseSync(':memory:');
  sqlite.exec('CREATE TABLE hq_sessions (token_hash TEXT PRIMARY KEY, expires INTEGER NOT NULL)');
  sqlite.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').run(hash,Math.floor(Date.now()/1000)+3600);
  const env={HQ_ADMIN_PASSWORD:secret,DB:wrap(sqlite),ASSETS:{fetch(){return new Response('public');}}};
  const cookie='__Host-aztekk_hq='+token;
  assert.equal((await handle(new Request('https://aztekkdigital.com/admin/atlas/paper/config',{method:'POST'}),env)).status,401);
  assert.equal((await handle(new Request('https://aztekkdigital.com/admin/atlas/paper/config',{method:'POST',headers:{Cookie:cookie,Origin:'https://evil.example'}}),env)).status,403);
  const bad=await handle(new Request('https://aztekkdigital.com/admin/atlas/paper/config',{
    method:'POST',headers:{Cookie:cookie,Origin:'https://aztekkdigital.com','Content-Type':'application/json'},
    body:JSON.stringify({sizing_mode:'martingale'})
  }),env);
  assert.equal(bad.status,400);
  const ok=await handle(new Request('https://aztekkdigital.com/admin/atlas/paper/config',{
    method:'POST',headers:{Cookie:cookie,Origin:'https://aztekkdigital.com','Content-Type':'application/json'},
    body:JSON.stringify({enabled:false,sizing_mode:'fixed',fixed_stake:900})
  }),env);
  assert.equal(ok.status,200);
  const body=await ok.json();
  assert.equal(body.paper.enabled,false);
  assert.equal(body.paper.sizing_mode,'fixed');
  assert.equal(body.paper.fixed_stake,500);
  const board=await handle(new Request('https://aztekkdigital.com/admin/atlas/scoreboard.json',{headers:{Cookie:cookie}}),env);
  const payload=await board.json();
  assert.equal(payload.paper.enabled,false);
  assert.equal(payload.paper.sizing_mode,'fixed');
  assert.equal(payload.paper.fixed_stake,500);
});
