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
const EXTRA_COLUMNS=['target_price REAL','call_ask REAL','call_ev REAL','replay_points TEXT'];
const lockedCalls=new Set(['YES','NO','SIT_OUT']);
const enterActions=new Set(['ENTER_YES','ENTER_NO']);
const tickerOk=/^KX[A-Z0-9-]{4,90}$/;
const assets=new Set(['BTC','ETH','SOL','XRP']);
const kalshiMarket='https://api.elections.kalshi.com/trade-api/v2/markets/';
const ready=new WeakSet();
const REPLAY_GAP_MS=15000;
const REPLAY_MAX=60;
let lastLazyResolve=0;

export function resetScoreboardThrottle(){lastLazyResolve=0;}

export async function ensureScoreboardTable(db){
  if(!db||typeof db.prepare!=='function')return false;
  if(ready.has(db))return true;
  await db.prepare(TABLE_SQL).run();
  for(const column of EXTRA_COLUMNS){
    try{await db.prepare('ALTER TABLE atlas_cycle_outcomes ADD COLUMN '+column).run();}catch{}
  }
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
    const existing=await db.prepare('SELECT locked_call, action, call_ask, call_ev, replay_points FROM atlas_cycle_outcomes WHERE ticker=?').bind(ticker).first();
    const points=appendReplayPoint(existing?.replay_points,stamp,price);
    const replay=JSON.stringify(points);
    if(!existing){
      const directional=locked==='YES'||locked==='NO';
      await db.prepare(`INSERT INTO atlas_cycle_outcomes
        (ticker,asset,locked_call,action,prob_yes,locked_at_ms,close_time,outcome,resolved_at_ms,updated_at_ms,target_price,call_ask,call_ev,replay_points)
        VALUES (?,?,?,?,?,?,?,NULL,NULL,?,?,?,?,?)`).bind(
          ticker,asset,locked,action,prob,lockedAt,closeTime,now,target,
          directional?callAskOf(snapshot,locked):null,
          directional?callEvOf(snapshot,locked):null,
          replay
        ).run();
      return;
    }
    const keepLock=existing.locked_call==='YES'||existing.locked_call==='NO';
    const nextLock=keepLock?existing.locked_call:(locked==='YES'||locked==='NO'?locked:existing.locked_call);
    const nextAction=enterActions.has(action)?action:(enterActions.has(existing.action)?existing.action:action);
    const firstLock=(nextLock==='YES'||nextLock==='NO')&&existing.call_ask==null;
    const nextAsk=existing.call_ask!=null?existing.call_ask:(firstLock?callAskOf(snapshot,nextLock):null);
    const nextEv=existing.call_ev!=null?existing.call_ev:(firstLock||((nextLock==='YES'||nextLock==='NO')&&existing.call_ev==null)?callEvOf(snapshot,nextLock):null);
    await db.prepare(`UPDATE atlas_cycle_outcomes SET
      locked_call=?, action=?, prob_yes=COALESCE(?,prob_yes), locked_at_ms=COALESCE(locked_at_ms,?),
      close_time=COALESCE(?,close_time), target_price=COALESCE(target_price,?),
      call_ask=COALESCE(call_ask,?), call_ev=COALESCE(call_ev,?), replay_points=?, updated_at_ms=?
      WHERE ticker=? AND outcome IS NULL`).bind(
        nextLock,nextAction,prob,lockedAt,closeTime,target,nextAsk,nextEv,replay,now,ticker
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
    const {results}=await db.prepare(`SELECT ticker FROM atlas_cycle_outcomes
      WHERE outcome IS NULL AND close_time IS NOT NULL AND close_time < ?
      ORDER BY close_time ASC LIMIT 10`).bind(iso).all();
    let resolved=0;
    for(const row of results||[]){
      if(!tickerOk.test(row?.ticker??''))continue;
      const outcome=await readMarket(row.ticker,fetcher);
      if(!outcome)continue;
      await db.prepare(`UPDATE atlas_cycle_outcomes SET outcome=?, resolved_at_ms=?, updated_at_ms=?
        WHERE ticker=? AND outcome IS NULL`).bind(outcome,now,now,row.ticker).run();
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

export async function readScoreboard(db){
  const empty={resolved:0,wins:0,losses:0,win_rate:null,sit_outs:0,streak:0,recent:[],latest_replay:null};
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
      }))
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
