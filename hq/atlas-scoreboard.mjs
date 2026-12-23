const TABLE_SQL=`CREATE TABLE IF NOT EXISTS atlas_cycle_outcomes (
  ticker TEXT PRIMARY KEY,
  asset TEXT NOT NULL,
  locked_call TEXT NOT NULL,
  action TEXT NOT NULL,
  prob_yes REAL,
  locked_at_ms INTEGER,
  close_time TEXT,
  outcome TEXT,
  resolved_at_ms INTEGER,
  updated_at_ms INTEGER NOT NULL,
  target_price REAL,
  call_ask REAL,
  call_ev REAL,
  replay_points TEXT
)`;
const PAPER_ACCOUNT_SQL=`CREATE TABLE IF NOT EXISTS atlas_paper_account (
  id INTEGER PRIMARY KEY CHECK (id=1),
  starting_balance REAL DEFAULT 500,
  reset_at_ms INTEGER,
  enabled INTEGER DEFAULT 1,
  sizing_mode TEXT DEFAULT 'kelly',
  fixed_stake REAL DEFAULT 25
)`;
const EXTRA_COLUMNS=['target_price REAL','call_ask REAL','call_ev REAL','replay_points TEXT','paper_stake REAL','paper_contracts INTEGER','paper_fee REAL','paper_pnl REAL'];
const PAPER_ACCOUNT_COLUMNS=['enabled INTEGER DEFAULT 1',"sizing_mode TEXT DEFAULT 'kelly'",'fixed_stake REAL DEFAULT 25'];
const lockedCalls=new Set(['YES','NO','SIT_OUT']);
const enterActions=new Set(['ENTER_YES','ENTER_NO']);
const tickerOk=/^KX[A-Z0-9-]{4,90}$/;
const assets=new Set(['BTC','ETH','SOL','XRP']);
const kalshiMarket='https://api.elections.kalshi.com/trade-api/v2/markets/';
const ready=new WeakSet();
const REPLAY_GAP_MS=15000;
const REPLAY_MAX=60;
const PAPER_START=500;
const PAPER_MIN=50;
const PAPER_MAX=100000;
const PAPER_STAKE_MIN=5;
const PAPER_STAKE_MAX=500;
const PAPER_STAKE_DEFAULT=25;
let lastLazyResolve=0;

export function resetScoreboardThrottle(){lastLazyResolve=0;}

export function kalshiPaperFee(price){
  if(!Number.isFinite(price)||price<=0||price>=1)return null;
  return Math.ceil(0.07*price*(1-price)*100)/100;
}

export function cappedQuarterKelly(fair,ask){
  const fee=kalshiPaperFee(ask);
  if(fee===null||!Number.isFinite(fair)||fair<0||fair>1)return null;
  const cost=ask+fee;
  if(!(cost>0&&cost<1))return 0;
  const edge=fair-cost;
  if(!(edge>0))return 0;
  return Math.min(0.05,(edge/(1-cost))/4);
}

export function clampPaperStart(value){
  const n=Number(value);
  if(!Number.isFinite(n))return PAPER_START;
  return Math.min(PAPER_MAX,Math.max(PAPER_MIN,n));
}

export function clampFixedStake(value){
  const n=Number(value);
  if(!Number.isFinite(n))return PAPER_STAKE_DEFAULT;
  return Math.min(PAPER_STAKE_MAX,Math.max(PAPER_STAKE_MIN,n));
}

export function normalizeSizingMode(value){
  return value==='fixed'?'fixed':'kelly';
}

export function paperEnabledFlag(value){
  return value===0||value===false||value==='0'?0:1;
}

export function paperEntryPlan({locked,action,ask,fair,ev,balance,sizing_mode,fixed_stake}={}){
  if(locked!=='YES'&&locked!=='NO')return null;
  if(action!=='ENTER_YES'&&action!=='ENTER_NO')return null;
  if(locked==='YES'&&action!=='ENTER_YES')return null;
  if(locked==='NO'&&action!=='ENTER_NO')return null;
  if(!Number.isFinite(ask)||!(ask>0&&ask<1))return null;
  const bank=Number.isFinite(balance)&&balance>0?balance:PAPER_START;
  const feeEach=kalshiPaperFee(ask);
  if(feeEach===null)return null;
  if(normalizeSizingMode(sizing_mode)==='fixed'){
    const stakeBudget=Math.min(bank,clampFixedStake(fixed_stake));
    const contracts=Math.floor(stakeBudget/ask);
    if(!(contracts>0))return null;
    return {paper_stake:contracts*ask,paper_contracts:contracts,paper_fee:contracts*feeEach,fraction:bank?stakeBudget/bank:0};
  }
  const kelly=cappedQuarterKelly(fair,ask);
  let fraction=null;
  if(Number.isFinite(kelly)&&kelly>0)fraction=Math.min(0.05,kelly);
  else if(!Number.isFinite(kelly)&&Number.isFinite(ev)&&ev>0)fraction=0.02;
  if(!(fraction>0))return null;
  const stakeBudget=bank*fraction;
  const contracts=Math.floor(stakeBudget/ask);
  if(!(contracts>0))return null;
  return {paper_stake:contracts*ask,paper_contracts:contracts,paper_fee:contracts*feeEach,fraction};
}

export function paperSettlementPnl({locked,outcome,ask,contracts,fee}){
  if(!(contracts>0)||!Number.isFinite(ask)||(outcome!=='YES'&&outcome!=='NO'))return null;
  const paid=Number.isFinite(fee)?fee:0;
  if(locked===outcome)return contracts*(1-ask)-paid;
  return -(contracts*ask+paid);
}

export async function ensureScoreboardTable(db){
  if(!db||typeof db.prepare!=='function')return false;
  if(ready.has(db))return true;
  await db.prepare(TABLE_SQL).run();
  for(const column of EXTRA_COLUMNS){
    try{await db.prepare('ALTER TABLE atlas_cycle_outcomes ADD COLUMN '+column).run();}catch{}
  }
  await db.prepare(PAPER_ACCOUNT_SQL).run();
  for(const column of PAPER_ACCOUNT_COLUMNS){
    try{await db.prepare('ALTER TABLE atlas_paper_account ADD COLUMN '+column).run();}catch{}
  }
  await db.prepare('INSERT OR IGNORE INTO atlas_paper_account (id,starting_balance,reset_at_ms,enabled,sizing_mode,fixed_stake) VALUES (1,?,0,1,\'kelly\',?)').bind(PAPER_START,PAPER_STAKE_DEFAULT).run();
  ready.add(db);
  return true;
}

function closeTimeFrom(snapshot,now=Date.now()){
  if(typeof snapshot?.close_time==='string'&&Number.isFinite(Date.parse(snapshot.close_time)))return snapshot.close_time;
  if(Number.isFinite(snapshot?.remaining)&&snapshot.remaining>0)return new Date(now+snapshot.remaining).toISOString();
  return null;
}

function finite(v){return typeof v==='number'&&Number.isFinite(v)?v:null;}

function callAskOf(snapshot,locked){
  const book=snapshot?.book||{};
  if(locked==='YES')return finite(book.yes_ask);
  if(locked==='NO')return finite(book.no_ask);
  return null;
}

function callEvOf(snapshot,locked){
  const ev=snapshot?.ev;
  if(locked==='YES')return finite(ev?.yes)??finite(ev?.net);
  if(locked==='NO')return finite(ev?.no)??finite(ev?.net);
  return finite(ev?.net);
}

function fairOf(snapshot,locked){
  const yes=finite(snapshot?.yes);
  if(yes===null)return null;
  const p=yes>1?yes/100:yes;
  if(locked==='YES')return p;
  if(locked==='NO')return 1-p;
  return null;
}

export function parseReplayPoints(raw){
  let data=raw;
  if(typeof raw==='string'){
    try{data=JSON.parse(raw);}catch{return [];}
  }
  if(!Array.isArray(data))return [];
  const points=[];
  for(const row of data){
    const t=Array.isArray(row)?finite(row[0]):finite(row?.t??row?.time_ms);
    const p=Array.isArray(row)?finite(row[1]):finite(row?.p??row?.price??row?.value);
    if(t===null||p===null||p<=0)continue;
    points.push([t,p]);
    if(points.length>=REPLAY_MAX)break;
  }
  return points;
}

export function appendReplayPoint(points,timeMs,price){
  const next=parseReplayPoints(points);
  const t=finite(timeMs), p=finite(price);
  if(t===null||p===null||p<=0)return next;
  const last=next.at(-1);
  if(last&&t<last[0])return next;
  if(last&&t-last[0]<REPLAY_GAP_MS){
    next[next.length-1]=[t,p];
    return next;
  }
  next.push([t,p]);
  return next.length>REPLAY_MAX?next.slice(-REPLAY_MAX):next;
}

function replayStamp(snapshot,now){
  return finite(snapshot?.source_ms)??finite(snapshot?.observed_at_ms)??now;
}

async function readPaperAccount(db){
  const row=await db.prepare('SELECT starting_balance, reset_at_ms, enabled, sizing_mode, fixed_stake FROM atlas_paper_account WHERE id=1').first();
  return {
    starting_balance:finite(row?.starting_balance)??PAPER_START,
    reset_at_ms:finite(row?.reset_at_ms)??0,
    enabled:paperEnabledFlag(row?.enabled??1),
    sizing_mode:normalizeSizingMode(row?.sizing_mode),
    fixed_stake:clampFixedStake(row?.fixed_stake??PAPER_STAKE_DEFAULT)
  };
}

function afterReset(row,resetAt){
  const stamp=finite(row?.locked_at_ms)??finite(row?.updated_at_ms)??0;
  return stamp>=resetAt;
}

export async function paperBalance(db){
  const account=await readPaperAccount(db);
  const {results}=await db.prepare(`SELECT paper_pnl, locked_at_ms, updated_at_ms FROM atlas_cycle_outcomes
    WHERE paper_pnl IS NOT NULL AND outcome IN ('YES','NO')`).all();
  let pnl=0;
  for(const row of results||[]){
    if(!afterReset(row,account.reset_at_ms))continue;
    pnl+=finite(row.paper_pnl)??0;
  }
  return { ...account, balance:account.starting_balance+pnl, total_pnl:pnl };
}

async function freezePaperEntry(db,snapshot,locked,action,ask,ev,now){
  const account=await readPaperAccount(db);
  if(account.enabled===0)return null;
  const {balance}=await paperBalance(db);
  return paperEntryPlan({
    locked,action,ask,fair:fairOf(snapshot,locked),ev,balance,
    sizing_mode:account.sizing_mode,fixed_stake:account.fixed_stake
  });
}

export async function recordCycle(db,snapshot,now=Date.now()){
  try{
    if(!await ensureScoreboardTable(db))return;
    const ticker=typeof snapshot?.ticker==='string'?snapshot.ticker:'';
    const asset=snapshot?.asset;
    const advisor=snapshot?.advisor;
    const locked=advisor?.locked_call;
    const action=typeof advisor?.action==='string'?advisor.action:'';
    if(!tickerOk.test(ticker)||!assets.has(asset)||!lockedCalls.has(locked)||!action)return;
    const prob=finite(snapshot.yes);
    const lockedAt=finite(advisor.locked_at_ms);
    const closeTime=closeTimeFrom(snapshot,now);
    const target=finite(snapshot.target);
    const stamp=replayStamp(snapshot,now);
    const price=finite(snapshot.value);
    const existing=await db.prepare('SELECT locked_call, action, call_ask, call_ev, replay_points, paper_contracts FROM atlas_cycle_outcomes WHERE ticker=?').bind(ticker).first();
    const points=appendReplayPoint(existing?.replay_points,stamp,price);
    const replay=JSON.stringify(points);
    if(!existing){
      const directional=locked==='YES'||locked==='NO';
      const ask=directional?callAskOf(snapshot,locked):null;
      const ev=directional?callEvOf(snapshot,locked):null;
      const paper=await freezePaperEntry(db,snapshot,locked,action,ask,ev,now);
      await db.prepare(`INSERT INTO atlas_cycle_outcomes
        (ticker,asset,locked_call,action,prob_yes,locked_at_ms,close_time,outcome,resolved_at_ms,updated_at_ms,target_price,call_ask,call_ev,replay_points,paper_stake,paper_contracts,paper_fee,paper_pnl)
        VALUES (?,?,?,?,?,?,?,NULL,NULL,?,?,?,?,?,?,?,?,NULL)`).bind(
          ticker,asset,locked,action,prob,lockedAt,closeTime,now,target,
          ask,ev,replay,
          paper?.paper_stake??null,paper?.paper_contracts??null,paper?.paper_fee??null
        ).run();
      return;
    }
    const keepLock=existing.locked_call==='YES'||existing.locked_call==='NO';
    const nextLock=keepLock?existing.locked_call:(locked==='YES'||locked==='NO'?locked:existing.locked_call);
    const nextAction=enterActions.has(action)?action:(enterActions.has(existing.action)?existing.action:action);
    const firstLock=(nextLock==='YES'||nextLock==='NO')&&existing.call_ask==null;
    const nextAsk=existing.call_ask!=null?existing.call_ask:(firstLock?callAskOf(snapshot,nextLock):null);
    const nextEv=existing.call_ev!=null?existing.call_ev:(firstLock||((nextLock==='YES'||nextLock==='NO')&&existing.call_ev==null)?callEvOf(snapshot,nextLock):null);
    let paperStake=null,paperContracts=null,paperFee=null;
    if(existing.paper_contracts==null){
      const paper=await freezePaperEntry(db,snapshot,nextLock,nextAction,nextAsk,nextEv,now);
      if(paper){paperStake=paper.paper_stake;paperContracts=paper.paper_contracts;paperFee=paper.paper_fee;}
    }
    await db.prepare(`UPDATE atlas_cycle_outcomes SET
      locked_call=?, action=?, prob_yes=COALESCE(?,prob_yes), locked_at_ms=COALESCE(locked_at_ms,?),
      close_time=COALESCE(?,close_time), target_price=COALESCE(target_price,?),
      call_ask=COALESCE(call_ask,?), call_ev=COALESCE(call_ev,?), replay_points=?, updated_at_ms=?,
      paper_stake=COALESCE(paper_stake,?), paper_contracts=COALESCE(paper_contracts,?), paper_fee=COALESCE(paper_fee,?)
      WHERE ticker=? AND outcome IS NULL`).bind(
        nextLock,nextAction,prob,lockedAt,closeTime,target,nextAsk,nextEv,replay,now,
        paperStake,paperContracts,paperFee,ticker
      ).run();
  }catch{}
}

function outcomeOf(value){
  const result=String(value??'').trim().toLowerCase();
  return result==='yes'?'YES':result==='no'?'NO':null;
}

async function readMarket(ticker,fetcher){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  try{
    const response=await fetcher(kalshiMarket+encodeURIComponent(ticker),{
      headers:{Accept:'application/json','Cache-Control':'no-store'},
      redirect:'manual',signal:controller.signal
    });
    if(!response.ok)return null;
    const data=await response.json();
    return outcomeOf(data?.market?.result??data?.result);
  }catch{return null;}
  finally{clearTimeout(timer);}
}

export async function resolvePendingCycles(db,fetcher=fetch,now=Date.now()){
  try{
    if(!await ensureScoreboardTable(db))return 0;
    const iso=new Date(now).toISOString();
    const {results}=await db.prepare(`SELECT ticker, locked_call, call_ask, paper_contracts, paper_fee FROM atlas_cycle_outcomes
      WHERE outcome IS NULL AND close_time IS NOT NULL AND close_time < ?
      ORDER BY close_time ASC LIMIT 10`).bind(iso).all();
    let resolved=0;
    for(const row of results||[]){
      if(!tickerOk.test(row?.ticker??''))continue;
      const outcome=await readMarket(row.ticker,fetcher);
      if(!outcome)continue;
      const pnl=paperSettlementPnl({
        locked:row.locked_call,outcome,ask:finite(row.call_ask),
        contracts:Number(row.paper_contracts)||0,fee:finite(row.paper_fee)
      });
      await db.prepare(`UPDATE atlas_cycle_outcomes SET outcome=?, resolved_at_ms=?, updated_at_ms=?, paper_pnl=COALESCE(paper_pnl,?)
        WHERE ticker=? AND outcome IS NULL`).bind(outcome,now,now,pnl,row.ticker).run();
      resolved++;
    }
    return resolved;
  }catch{return 0;}
}

export async function maybeResolvePending(db,fetcher=fetch,now=Date.now(),minInterval=30000){
  if(now-lastLazyResolve<minInterval)return 0;
  lastLazyResolve=now;
  return resolvePendingCycles(db,fetcher,now);
}

function correctCall(locked,outcome){
  return (locked==='YES'||locked==='NO')&&locked===outcome;
}

function replayPayload(row){
  if(!row)return null;
  const points=parseReplayPoints(row.replay_points);
  return {
    ticker:row.ticker,
    asset:row.asset,
    locked_call:row.locked_call,
    action:row.action,
    outcome:row.outcome??null,
    correct:row.locked_call==='SIT_OUT'?null:row.outcome?correctCall(row.locked_call,row.outcome):null,
    close_time:row.close_time??null,
    target_price:finite(row.target_price),
    call_ask:finite(row.call_ask),
    call_ev:finite(row.call_ev),
    locked_at_ms:finite(row.locked_at_ms),
    points
  };
}

export async function readReplay(db,ticker){
  try{
    if(!tickerOk.test(ticker??'')||!await ensureScoreboardTable(db))return null;
    const row=await db.prepare(`SELECT ticker,asset,locked_call,action,outcome,close_time,target_price,call_ask,call_ev,locked_at_ms,replay_points
      FROM atlas_cycle_outcomes WHERE ticker=?`).bind(ticker).first();
    return replayPayload(row);
  }catch{return null;}
}

function emptyPaper(starting=PAPER_START){
  return {starting_balance:starting,balance:starting,total_pnl:0,roi:0,max_drawdown:0,trades:0,wins:0,losses:0,open_trades:0,recent_trades:[],enabled:true,sizing_mode:'kelly',fixed_stake:PAPER_STAKE_DEFAULT};
}

export async function readPaperScoreboard(db){
  try{
    if(!await ensureScoreboardTable(db))return emptyPaper();
    const account=await readPaperAccount(db);
    const {results}=await db.prepare(`SELECT ticker,asset,locked_call,action,outcome,call_ask,paper_stake,paper_contracts,paper_fee,paper_pnl,locked_at_ms,updated_at_ms,resolved_at_ms
      FROM atlas_cycle_outcomes WHERE paper_contracts IS NOT NULL AND paper_contracts>0
      ORDER BY COALESCE(resolved_at_ms,locked_at_ms,updated_at_ms) ASC, ticker ASC`).all();
    const rows=(results||[]).filter(row=>afterReset(row,account.reset_at_ms));
    let wins=0,losses=0,open=0,pnl=0,equity=account.starting_balance,peak=account.starting_balance,maxDd=0;
    const settled=[];
    for(const row of rows){
      if(row.outcome==='YES'||row.outcome==='NO'){
        const tradePnl=finite(row.paper_pnl)??0;
        pnl+=tradePnl;
        equity+=tradePnl;
        if(equity>peak)peak=equity;
        const dd=peak-equity;
        if(dd>maxDd)maxDd=dd;
        if(correctCall(row.locked_call,row.outcome))wins++;
        else losses++;
        settled.push(row);
      }else open++;
    }
    const recent=rows.slice().reverse().slice(0,8).map(row=>({
      ticker:row.ticker,asset:row.asset,locked_call:row.locked_call,action:row.action,
      outcome:row.outcome??null,call_ask:finite(row.call_ask),
      paper_stake:finite(row.paper_stake),paper_contracts:Number(row.paper_contracts)||0,
      paper_fee:finite(row.paper_fee),paper_pnl:finite(row.paper_pnl),
      open:row.outcome!=='YES'&&row.outcome!=='NO'
    }));
    const start=account.starting_balance;
    return {
      starting_balance:start,
      balance:start+pnl,
      total_pnl:pnl,
      roi:start?pnl/start:0,
      max_drawdown:maxDd,
      trades:wins+losses,
      wins,losses,
      open_trades:open,
      recent_trades:recent,
      enabled:account.enabled!==0,
      sizing_mode:account.sizing_mode,
      fixed_stake:account.fixed_stake
    };
  }catch{return emptyPaper();}
}

export async function resetPaperAccount(db,starting,now=Date.now()){
  if(!await ensureScoreboardTable(db))return emptyPaper();
  const start=clampPaperStart(starting??PAPER_START);
  await db.prepare('INSERT INTO atlas_paper_account (id,starting_balance,reset_at_ms,enabled,sizing_mode,fixed_stake) VALUES (1,?,?,1,\'kelly\',?) ON CONFLICT(id) DO UPDATE SET starting_balance=excluded.starting_balance, reset_at_ms=excluded.reset_at_ms').bind(start,now,PAPER_STAKE_DEFAULT).run();
  return readPaperScoreboard(db);
}

function parseEnabledInput(value){
  if(value===true||value===1||value==='1')return 1;
  if(value===false||value===0||value==='0')return 0;
  return null;
}

export async function updatePaperConfig(db,input={}){
  if(!await ensureScoreboardTable(db))return {ok:false,error:'Paper account unavailable'};
  const current=await readPaperAccount(db);
  let enabled=current.enabled, sizing=current.sizing_mode, stake=current.fixed_stake;
  if(Object.hasOwn(input,'enabled')){
    const next=parseEnabledInput(input.enabled);
    if(next===null)return {ok:false,error:'enabled must be a boolean'};
    enabled=next;
  }
  if(Object.hasOwn(input,'sizing_mode')){
    if(input.sizing_mode!=='kelly'&&input.sizing_mode!=='fixed')return {ok:false,error:'sizing_mode must be kelly or fixed'};
    sizing=input.sizing_mode;
  }
  if(Object.hasOwn(input,'fixed_stake')){
    const n=Number(input.fixed_stake);
    if(!Number.isFinite(n))return {ok:false,error:'fixed_stake must be a number'};
    stake=clampFixedStake(n);
  }
  await db.prepare('UPDATE atlas_paper_account SET enabled=?, sizing_mode=?, fixed_stake=? WHERE id=1').bind(enabled,sizing,stake).run();
  return {ok:true,paper:await readPaperScoreboard(db)};
}

export async function readScoreboard(db){
  const empty={resolved:0,wins:0,losses:0,win_rate:null,sit_outs:0,streak:0,recent:[],latest_replay:null,paper:emptyPaper()};
  try{
    if(!await ensureScoreboardTable(db))return empty;
    const {results}=await db.prepare(`SELECT ticker,asset,locked_call,action,outcome,close_time,resolved_at_ms,target_price,call_ask,call_ev,locked_at_ms,replay_points
      FROM atlas_cycle_outcomes WHERE outcome IN ('YES','NO')
      ORDER BY resolved_at_ms DESC, ticker DESC`).all();
    const rows=results||[];
    let wins=0,losses=0,sitOuts=0,streak=0,streakOpen=true;
    for(const row of rows){
      if(row.locked_call==='SIT_OUT'){sitOuts++;continue;}
      if(correctCall(row.locked_call,row.outcome)){
        wins++;
        if(streakOpen)streak++;
      }else{
        losses++;
        streakOpen=false;
      }
    }
    const decided=wins+losses;
    const latest=await db.prepare(`SELECT ticker,replay_points FROM atlas_cycle_outcomes
      WHERE replay_points IS NOT NULL AND replay_points<>'[]' ORDER BY updated_at_ms DESC LIMIT 1`).first();
    return {
      resolved:rows.length,
      wins,losses,
      win_rate:decided?wins/decided:null,
      sit_outs:sitOuts,
      streak,
      latest_replay:latest&&parseReplayPoints(latest.replay_points).length?latest.ticker:null,
      recent:rows.slice(0,8).map(row=>({
        ticker:row.ticker,asset:row.asset,locked_call:row.locked_call,outcome:row.outcome,
        correct:row.locked_call==='SIT_OUT'?null:correctCall(row.locked_call,row.outcome),
        close_time:row.close_time,
        has_replay:parseReplayPoints(row.replay_points).length>0,
        replay:replayPayload(row)
      })),
      paper:await readPaperScoreboard(db)
    };
  }catch{return empty;}
}

export async function serveAtlasScoreboard(request,env,headers,ctx,fetcher=fetch){
  const json=(data,status=200)=>Response.json(data,{status,headers:{...headers,'Cache-Control':'private, no-store'}});
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  const work=maybeResolvePending(env?.DB,fetcher).catch(()=>0);
  if(ctx?.waitUntil)ctx.waitUntil(work);
  else await work;
  const url=new URL(request.url);
  const replayTicker=url.searchParams.get('replay');
  if(replayTicker){
    const replay=await readReplay(env?.DB,replayTicker);
    if(request.method==='HEAD')return new Response(null,{status:replay?200:404,headers:{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}});
    return replay?json(replay):json({error:'Replay not found'},404);
  }
  const body=await readScoreboard(env?.DB);
  if(request.method==='HEAD')return new Response(null,{status:200,headers:{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}});
  return json(body);
}

async function readResetBody(request){
  if(!request.body)return {};
  try{
    const raw=await request.text();
    if(!raw)return {};
    const data=JSON.parse(raw);
    return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
  }catch{return {};}
}

export async function serveAtlasPaperReset(request,env,headers,originOkay){
  const json=(data,status=200)=>Response.json(data,{status,headers:{...headers,'Cache-Control':'private, no-store'}});
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!originOkay)return json({error:'Invalid origin'},403);
  const body=await readResetBody(request);
  const paper=await resetPaperAccount(env?.DB,body.starting_balance);
  return json({ok:true,paper});
}

export async function serveAtlasPaperConfig(request,env,headers,originOkay){
  const json=(data,status=200)=>Response.json(data,{status,headers:{...headers,'Cache-Control':'private, no-store'}});
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!originOkay)return json({error:'Invalid origin'},403);
  const body=await readResetBody(request);
  const result=await updatePaperConfig(env?.DB,body);
  if(!result.ok)return json({error:result.error},400);
  return json({ok:true,paper:result.paper});
}

export function pingAtlasBackend(env,fetcher=fetch){
  const origin=String(env?.ATLAS_HQ_BACKEND_ORIGIN??'').trim().replace(/\/$/,'');
  let url;
  try{url=new URL(origin);}catch{return Promise.resolve();}
  if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)return Promise.resolve();
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),8000);
  return fetcher(url.origin+'/healthz',{method:'GET',redirect:'manual',signal:controller.signal,headers:{Accept:'application/json','Cache-Control':'no-store'}})
    .catch(()=>{})
    .finally(()=>clearTimeout(timer));
}
