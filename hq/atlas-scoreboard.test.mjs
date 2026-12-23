import {test} from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {createHmac} from 'node:crypto';
import {
  appendReplayPoint,ensureScoreboardTable,recordCycle,resolvePendingCycles,
  readScoreboard,serveAtlasScoreboard,resetScoreboardThrottle,pingAtlasBackend,
  paperEntryPlan,paperSettlementPnl,kalshiPaperFee,readPaperScoreboard,resetPaperAccount,
  updatePaperConfig,clampFixedStake,calibrationDecision,rollingCalibration,
  evaluateOracleGuardrails,replayOracleArena,signalQualityGate,readOracleBrain,
  PAPER_MAX_ASK,PAPER_MIN_EV,directionAgrees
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
  assert.equal(resolved.resolved,1);
  assert.equal(resolved.events[0].type,'oracle_settle');
  assert.equal(resolved.events[0].brain,'CALIBRATING · 1/8');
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
    assert.ok(calls.some(url=>String(url).includes('/v1/oracle?asset=BTC')));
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
  assert.equal(typeof payload.brain,'object');
  assert.ok(Array.isArray(payload.brain.arena));
});

function resolvedRow(extra={}){
  return {
    ticker:'KXBTC15M-A',asset:'BTC',locked_call:'YES',outcome:'YES',prob_yes:0.62,call_ask:0.54,call_ev:0.08,
    paper_contracts:10,paper_stake:5.4,paper_fee:0.2,paper_pnl:4.4,
    locked_at_ms:1_700_000_000_000,resolved_at_ms:1_700_000_900_000,close_time:new Date(1_700_000_900_000).toISOString(),
    ...extra
  };
}

test('oracle calibration scales Kelly and sits out below fee-adjusted breakeven',()=>{
  const warming=calibrationDecision({n:5,win_rate:0.4,avg_ask:0.56,edge_vs_breakeven:-0.16});
  assert.equal(warming.kelly_multiplier,1);
  assert.equal(warming.sit_out,false);
  const healthy=calibrationDecision({n:20,win_rate:0.7,avg_ask:0.56,edge_vs_breakeven:0.14});
  assert.equal(healthy.kelly_multiplier,1);
  assert.equal(healthy.sit_out,false);
  const soft=calibrationDecision({n:10,win_rate:0.5,avg_ask:0.56,edge_vs_breakeven:-0.06});
  assert.ok(soft.kelly_multiplier<1);
  assert.ok(soft.kelly_multiplier>=0.25);
  assert.equal(soft.sit_out,false);
  const sit=calibrationDecision({n:12,win_rate:0.4,avg_ask:0.56,edge_vs_breakeven:-0.16});
  assert.equal(sit.sit_out,true);
  assert.equal(sit.kelly_multiplier,0);
  assert.match(sit.reason,/breakeven/i);
  const stats=rollingCalibration([
    resolvedRow({outcome:'YES',prob_yes:0.62}),
    resolvedRow({ticker:'KXETH15M-B',asset:'ETH',locked_call:'NO',outcome:'YES',prob_yes:0.4,call_ask:0.58,paper_pnl:-6})
  ]);
  assert.equal(stats.n,2);
  assert.equal(stats.win_rate,0.5);
  assert.ok(stats.avg_ask>0.5);
  assert.ok(stats.brier_score>=0);
  assert.equal(stats.by_asset.BTC.n,1);
});

test('oracle exposure cap, daily drawdown, and loss-streak cooldown block new paper entries',async()=>{
  const guards=evaluateOracleGuardrails({
    enabled:1,balance:500,starting:500,now:1_700_000_000_000,
    openRows:[{paper_stake:25,paper_fee:1},{paper_stake:25,paper_fee:1},{paper_stake:25,paper_fee:1}],
    resolvedRows:[]
  });
  assert.ok(guards.open_exposure>=0.15);
  assert.equal(guards.blocked_reason,'exposure_cap');

  const midnight=Date.UTC(2026,11,23);
  const dd=evaluateOracleGuardrails({
    enabled:1,balance:450,starting:500,now:midnight+3600000,
    openRows:[],
    resolvedRows:[resolvedRow({paper_pnl:-50,resolved_at_ms:midnight+1000,locked_call:'YES',outcome:'NO'})]
  });
  assert.equal(dd.daily_drawdown,true);
  assert.equal(dd.blocked_reason,'daily_drawdown');

  const now=midnight+10*60*1000;
  const cool=evaluateOracleGuardrails({
    enabled:1,balance:480,starting:500,now,
    openRows:[],
    resolvedRows:[
      resolvedRow({ticker:'A',paper_pnl:-5,locked_call:'YES',outcome:'NO',resolved_at_ms:now-120000}),
      resolvedRow({ticker:'B',paper_pnl:-5,locked_call:'YES',outcome:'NO',resolved_at_ms:now-80000}),
      resolvedRow({ticker:'C',paper_pnl:-5,locked_call:'YES',outcome:'NO',resolved_at_ms:now-40000})
    ]
  });
  assert.equal(cool.loss_streak,3);
  assert.equal(cool.loss_streak_cooldown,true);
  assert.equal(cool.blocked_reason,'loss_streak_cooldown');

  const db=wrap(new DatabaseSync(':memory:'));
  await ensureScoreboardTable(db);
  await updatePaperConfig(db,{sizing_mode:'fixed',fixed_stake:25});
  const close=new Date(Date.now()+600000).toISOString();
  for(const [ticker,asset] of [['KXBTC15M-CAP1','BTC'],['KXETH15M-CAP2','ETH'],['KXSOL15M-CAP3','SOL'],['KXXRP15M-CAP4','XRP']]){
    await recordCycle(db,snap({ticker,asset,close_time:close,remaining:600000}),Date.now());
  }
  const filled=await db.prepare('SELECT COUNT(*) AS n FROM atlas_cycle_outcomes WHERE paper_contracts>0').first();
  assert.ok(Number(filled.n)<4);
  const blocked=await db.prepare(`SELECT paper_contracts, paper_block_reason FROM atlas_cycle_outcomes
    WHERE paper_block_reason='exposure_cap' LIMIT 1`).first();
  assert.equal(blocked.paper_contracts,null);
  assert.equal(blocked.paper_block_reason,'exposure_cap');
});

test('shadow strategy arena replays Conservative, Balanced, and Aggressive from resolved rows',()=>{
  const rows=[];
  for(let i=0;i<9;i++){
    const win=i%3!==0;
    rows.push(resolvedRow({
      ticker:'KXBTC15M-AR'+i,
      locked_call:'YES',
      outcome:win?'YES':'NO',
      prob_yes:win?0.66:0.58,
      call_ask:0.52,
      call_ev:0.06,
      locked_at_ms:1_700_000_000_000+i*900000,
      resolved_at_ms:1_700_000_900_000+i*900000,
      close_time:new Date(1_700_000_900_000+i*900000).toISOString(),
      paper_pnl:win?4:-6
    }));
  }
  const arena=replayOracleArena(rows,500);
  assert.deepEqual(arena.map(row=>row.id),['conservative','balanced','aggressive']);
  for(const row of arena){
    assert.equal(typeof row.trades,'number');
    assert.equal(typeof row.net_pnl,'number');
    assert.equal(typeof row.max_drawdown,'number');
    assert.equal(typeof row.ending_balance,'number');
    assert.ok(row.ending_balance===500+row.net_pnl);
  }
  assert.ok(arena[2].trades>=arena[0].trades);
});

test('signal quality gate skips wide spreads and stays optional for old callers',()=>{
  assert.equal(paperEntryPlan({locked:'YES',action:'ENTER_YES',ask:0.54,fair:0.62,ev:0.08,balance:500}).paper_contracts>0,true);
  const wide=signalQualityGate({
    snapshot:{asset:'BTC',yes:0.62,book:{yes_bid:0.40,yes_ask:0.54,no_bid:0.44,no_ask:0.60}},
    locked:'YES',ask:0.54,fair:0.62,ev:0.08
  });
  assert.equal(wide.ok,false);
  assert.equal(wide.reason,'wide_spread');
  const adverse=signalQualityGate({
    snapshot:{asset:'ETH',yes:0.62,lead_lag:-12,book:{yes_bid:0.52,yes_ask:0.54,no_bid:0.46,no_ask:0.48}},
    locked:'YES',ask:0.54,fair:0.62,ev:0.08
  });
  assert.equal(adverse.ok,false);
  assert.equal(adverse.reason,'adverse_btc_lead');
});

test('calibration sit-out persists on the next Oracle paper cycle',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  await ensureScoreboardTable(db);
  const now=Date.now();
  for(let i=0;i<12;i++){
    await db.prepare(`INSERT INTO atlas_cycle_outcomes
      (ticker,asset,locked_call,action,prob_yes,locked_at_ms,close_time,outcome,resolved_at_ms,updated_at_ms,call_ask,call_ev)
      VALUES (?,?,?,?,?,?,?,?,?,?,?,?)`).bind(
        'KXBTC15M-SIT'+i,'BTC','YES','ENTER_YES',0.62,now-200000+i,new Date(now-1000).toISOString(),
        'NO',now-500+i,now-500+i,0.54,0.08
      ).run();
  }
  const brain=await readOracleBrain(db,now);
  assert.equal(brain.calibration.sit_out,true);
  await recordCycle(db,snap({ticker:'KXETH15M-AFTERSIT',asset:'ETH'}),now);
  const row=await db.prepare('SELECT paper_contracts, paper_block_reason FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-AFTERSIT').first();
  assert.equal(row.paper_contracts,null);
  assert.equal(row.paper_block_reason,'calibration_sit_out');
});

test('recordCycle keeps lock-time prob_yes and blocks a reversed live fill',async()=>{
  const db=wrap(new DatabaseSync(':memory:'));
  await recordCycle(db,snap({
    ticker:'KXETH15M-26DEC230400-00',asset:'ETH',yes:0.22,
    advisor:advisor({locked_call:'NO',action:'ENTER_NO'}),
    book:{yes_ask:0.86,no_ask:0.15},
    ev:{yes:-0.08,no:0.14}
  }),1_700_000_000_100);
  let row=await db.prepare('SELECT locked_call, action, prob_yes, call_ask, call_ev, paper_contracts, paper_block_reason FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-26DEC230400-00').first();
  assert.equal(row.locked_call,'NO');
  assert.equal(row.action,'ENTER_NO');
  assert.equal(row.prob_yes,0.22);
  assert.equal(row.call_ask,0.15);
  assert.ok(Number(row.paper_contracts)>0);
  await recordCycle(db,snap({
    ticker:'KXETH15M-26DEC230400-00',asset:'ETH',yes:0.9776030426965383,
    value:47440,source_ms:1_700_000_020_000,
    advisor:advisor({locked_call:'NO',action:'ENTER_NO'}),
    book:{yes_ask:0.86,no_ask:0.15},
    ev:{yes:0.10,no:-0.12}
  }),1_700_000_020_000);
  row=await db.prepare('SELECT locked_call, action, prob_yes, call_ask, paper_contracts FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-26DEC230400-00').first();
  assert.equal(row.locked_call,'NO');
  assert.equal(row.action,'ENTER_NO');
  assert.equal(row.prob_yes,0.22);
  assert.equal(row.call_ask,0.15);
  assert.ok(Number(row.paper_contracts)>0);

  const blocked=wrap(new DatabaseSync(':memory:'));
  await recordCycle(blocked,snap({
    ticker:'KXETH15M-MISMATCH',asset:'ETH',yes:0.9776030426965383,
    advisor:advisor({locked_call:'NO',action:'ENTER_NO'}),
    book:{yes_ask:0.86,no_ask:0.15},
    ev:{yes:-0.08,no:0.14}
  }),1_700_000_000_100);
  const miss=await blocked.prepare('SELECT locked_call, action, prob_yes, paper_contracts, paper_block_reason FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-MISMATCH').first();
  assert.equal(miss.locked_call,'NO');
  assert.equal(miss.prob_yes,0.9776030426965383);
  assert.equal(miss.paper_contracts,null);
  assert.equal(miss.paper_block_reason,'direction_mismatch');
  assert.equal(directionAgrees('NO',0.9776030426965383),false);
  assert.equal(directionAgrees('YES',0.62),true);

  const delayed=wrap(new DatabaseSync(':memory:'));
  await recordCycle(delayed,snap({
    ticker:'KXBTC15M-REVERSE',asset:'BTC',yes:0.62,
    advisor:advisor({locked_call:'YES',action:'WAIT'}),
    book:{yes_ask:0.54,no_ask:0.48,yes_bid:0.52,no_bid:0.46},
    ev:{yes:0.08,no:-0.04}
  }),1_700_000_000_100);
  await recordCycle(delayed,snap({
    ticker:'KXBTC15M-REVERSE',asset:'BTC',yes:0.22,
    value:47440,source_ms:1_700_000_020_000,
    advisor:advisor({locked_call:'YES',action:'ENTER_YES'}),
    book:{yes_ask:0.54,no_ask:0.48,yes_bid:0.52,no_bid:0.46},
    ev:{yes:0.08,no:-0.04}
  }),1_700_000_020_000);
  const reversed=await delayed.prepare('SELECT locked_call, prob_yes, paper_contracts, paper_block_reason FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-REVERSE').first();
  assert.equal(reversed.locked_call,'YES');
  assert.equal(reversed.prob_yes,0.62);
  assert.equal(reversed.paper_contracts,null);
  assert.equal(reversed.paper_block_reason,'direction_mismatch');
});

test('paper entry gate blocks extreme asks and razor-thin EV',async()=>{
  assert.equal(PAPER_MAX_ASK,0.85);
  assert.equal(PAPER_MIN_EV,0.03);
  const capped=signalQualityGate({
    snapshot:{asset:'XRP',yes:0.04,book:{yes_bid:0.04,yes_ask:0.06,no_bid:0.93,no_ask:0.948}},
    locked:'NO',ask:0.948,fair:0.96,ev:0.05
  });
  assert.equal(capped.ok,false);
  assert.equal(capped.reason,'price_cap');
  const allowedAsk=signalQualityGate({
    snapshot:{asset:'BTC',yes:0.92,book:{yes_bid:0.83,yes_ask:0.85,no_bid:0.13,no_ask:0.16}},
    locked:'YES',ask:0.85,fair:0.92,ev:0.05
  });
  assert.equal(allowedAsk.ok,true);
  const thin=signalQualityGate({
    snapshot:{asset:'BTC',yes:0.78,book:{yes_bid:0.68,yes_ask:0.70,no_bid:0.28,no_ask:0.31}},
    locked:'YES',ask:0.70,fair:0.78,ev:0.0141
  });
  assert.equal(thin.ok,false);
  assert.equal(thin.reason,'low_ev');
  const buffered=signalQualityGate({
    snapshot:{asset:'BTC',yes:0.78,book:{yes_bid:0.68,yes_ask:0.70,no_bid:0.28,no_ask:0.31}},
    locked:'YES',ask:0.70,fair:0.78,ev:0.03
  });
  assert.equal(buffered.ok,true);

  const db=wrap(new DatabaseSync(':memory:'));
  await recordCycle(db,snap({
    ticker:'KXXRP15M-26DEC230400-00',asset:'XRP',yes:0.04,
    advisor:advisor({locked_call:'NO',action:'ENTER_NO'}),
    book:{yes_ask:0.06,no_ask:0.948,yes_bid:0.04,no_bid:0.93},
    ev:{yes:-0.04,no:0.05}
  }),1_700_000_000_100);
  let row=await db.prepare('SELECT paper_contracts, paper_block_reason, call_ask FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXXRP15M-26DEC230400-00').first();
  assert.equal(row.call_ask,0.948);
  assert.equal(row.paper_contracts,null);
  assert.equal(row.paper_block_reason,'price_cap');

  await recordCycle(db,snap({
    ticker:'KXBTC15M-ASKCAP',asset:'BTC',yes:0.92,
    advisor:advisor({locked_call:'YES',action:'ENTER_YES'}),
    book:{yes_ask:0.85,no_ask:0.16,yes_bid:0.83,no_bid:0.13},
    ev:{yes:0.05,no:-0.08}
  }),1_700_000_000_200);
  row=await db.prepare('SELECT paper_contracts, paper_block_reason, call_ask FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-ASKCAP').first();
  assert.equal(row.call_ask,0.85);
  assert.ok(Number(row.paper_contracts)>0);
  assert.equal(row.paper_block_reason,null);

  await recordCycle(db,snap({
    ticker:'KXBTC15M-26DEC230430-30',asset:'BTC',yes:0.22,
    advisor:advisor({locked_call:'NO',action:'ENTER_NO'}),
    book:{yes_ask:0.31,no_ask:0.70,yes_bid:0.28,no_bid:0.68},
    ev:{yes:-0.04,no:0.0141}
  }),1_700_000_000_300);
  row=await db.prepare('SELECT paper_contracts, paper_block_reason, call_ev FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXBTC15M-26DEC230430-30').first();
  assert.equal(row.call_ev,0.0141);
  assert.equal(row.paper_contracts,null);
  assert.equal(row.paper_block_reason,'low_ev');

  await recordCycle(db,snap({
    ticker:'KXETH15M-EVBUF',asset:'ETH',yes:0.22,
    advisor:advisor({locked_call:'NO',action:'ENTER_NO'}),
    book:{yes_ask:0.31,no_ask:0.70,yes_bid:0.28,no_bid:0.68},
    ev:{yes:-0.04,no:0.03}
  }),1_700_000_000_400);
  row=await db.prepare('SELECT paper_contracts, paper_block_reason, call_ev FROM atlas_cycle_outcomes WHERE ticker=?').bind('KXETH15M-EVBUF').first();
  assert.equal(row.call_ev,0.03);
  assert.ok(Number(row.paper_contracts)>0);
});
