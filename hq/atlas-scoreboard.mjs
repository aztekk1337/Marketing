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
const EXTRA_COLUMNS=['target_price REAL','call_ask REAL','call_ev REAL','replay_points TEXT','paper_stake REAL','paper_contracts INTEGER','paper_fee REAL','paper_pnl REAL','paper_block_reason TEXT'];
const PAPER_ACCOUNT_COLUMNS=['enabled INTEGER DEFAULT 1',"sizing_mode TEXT DEFAULT 'kelly'",'fixed_stake REAL DEFAULT 25'];
const BACKGROUND_SQL=`CREATE TABLE IF NOT EXISTS atlas_background_run (
  id INTEGER PRIMARY KEY CHECK (id=1),
  last_run_ms INTEGER NOT NULL,
  summary TEXT NOT NULL
)`;
const EXPOSURE_CAP=0.15;
const DAILY_DD=-0.10;
const LOSS_STREAK=3;
const COOLDOWN_MS=30*60*1000;
export const PAPER_MAX_ASK=0.85;
export const PAPER_MIN_EV=0.03;
const ARENA_PROFILES=[
  {id:'conservative',label:'Conservative',kelly:'quarter',cap:0.03,exposure:0.10,streak:2,min_edge:0.04,min_n:8},
  {id:'balanced',label:'Balanced',kelly:'quarter',cap:0.05,exposure:0.15,streak:3,min_edge:0,min_n:0},
  {id:'aggressive',label:'Aggressive',kelly:'half',cap:0.08,exposure:0.25,streak:4,min_edge:-0.01,min_n:0}
];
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

export function paperEntryPlan({locked,action,ask,fair,ev,balance,sizing_mode,fixed_stake,kelly_multiplier,kelly_cap,kelly_mode,snapshot}={}){
  if(locked!=='YES'&&locked!=='NO')return null;
  if(action!=='ENTER_YES'&&action!=='ENTER_NO')return null;
  if(locked==='YES'&&action!=='ENTER_YES')return null;
  if(locked==='NO'&&action!=='ENTER_NO')return null;
  if(!Number.isFinite(ask)||!(ask>0&&ask<1))return null;
  if(snapshot){
    const gate=signalQualityGate({snapshot,locked,ask,fair,ev});
    if(!gate.ok)return null;
  }
  const bank=Number.isFinite(balance)&&balance>0?balance:PAPER_START;
  const feeEach=kalshiPaperFee(ask);
  if(feeEach===null)return null;
  const mult=Number.isFinite(kelly_multiplier)?Math.max(0,kelly_multiplier):1;
  if(!(mult>0)&&normalizeSizingMode(sizing_mode)!=='fixed')return null;
  if(normalizeSizingMode(sizing_mode)==='fixed'){
    const stakeBudget=Math.min(bank,clampFixedStake(fixed_stake));
    const contracts=Math.floor(stakeBudget/ask);
    if(!(contracts>0))return null;
    return {paper_stake:contracts*ask,paper_contracts:contracts,paper_fee:contracts*feeEach,fraction:bank?stakeBudget/bank:0};
  }
  const cap=Number.isFinite(kelly_cap)&&kelly_cap>0?kelly_cap:0.05;
  const kelly=kelly_mode==='half'?cappedHalfKelly(fair,ask,cap):cappedQuarterKelly(fair,ask);
  let fraction=null;
  if(Number.isFinite(kelly)&&kelly>0)fraction=Math.min(cap,kelly)*mult;
  else if(!Number.isFinite(kelly)&&Number.isFinite(ev)&&ev>0)fraction=0.02*mult;
  if(!(fraction>0))return null;
  const stakeBudget=bank*fraction;
  const contracts=Math.floor(stakeBudget/ask);
  if(!(contracts>0))return null;
  return {paper_stake:contracts*ask,paper_contracts:contracts,paper_fee:contracts*feeEach,fraction};
}

export function cappedHalfKelly(fair,ask,cap=0.08){
  const fee=kalshiPaperFee(ask);
  if(fee===null||!Number.isFinite(fair)||fair<0||fair>1)return null;
  const cost=ask+fee;
  if(!(cost>0&&cost<1))return 0;
  const edge=fair-cost;
  if(!(edge>0))return 0;
  return Math.min(cap,(edge/(1-cost))/2);
}

export function feeAdjustedBreakeven(ask){
  const fee=kalshiPaperFee(ask);
  if(fee===null)return null;
  return ask+fee;
}

function metricBucket(rows){
  let n=0,wins=0,askSum=0,askN=0,brierSum=0,brierN=0;
  for(const row of rows||[]){
    if(row?.locked_call!=='YES'&&row?.locked_call!=='NO')continue;
    if(row?.outcome!=='YES'&&row?.outcome!=='NO')continue;
    n++;
    if(row.locked_call===row.outcome)wins++;
    const be=feeAdjustedBreakeven(finite(row.call_ask));
    if(be!==null){askSum+=be;askN++;}
    const raw=finite(row.prob_yes);
    if(raw!==null){
      const prob=raw>1?raw/100:raw;
      if(prob>=0&&prob<=1){
        brierSum+=(prob-(row.outcome==='YES'?1:0))**2;
        brierN++;
      }
    }
  }
  const win_rate=n?wins/n:null;
  const avg_ask=askN?askSum/askN:null;
  return {
    n,wins,losses:n-wins,win_rate,avg_ask,
    edge_vs_breakeven:win_rate!==null&&avg_ask!==null?win_rate-avg_ask:null,
    brier_score:brierN?brierSum/brierN:null
  };
}

export function rollingCalibration(rows){
  const decided=(rows||[]).filter(row=>(row?.locked_call==='YES'||row?.locked_call==='NO')&&(row?.outcome==='YES'||row?.outcome==='NO'));
  const overall=metricBucket(decided);
  const by_asset={};
  for(const asset of assets)by_asset[asset]=metricBucket(decided.filter(row=>row.asset===asset));
  const hourBags={}, minuteBags={};
  for(const row of decided){
    const t=finite(row.locked_at_ms);
    if(t===null)continue;
    const hour=String(new Date(t).getUTCHours());
    (hourBags[hour]||(hourBags[hour]=[])).push(row);
    const close=typeof row.close_time==='string'?Date.parse(row.close_time):NaN;
    let minute='unknown';
    if(Number.isFinite(close)){
      const remain=Math.max(0,Math.round((close-t)/60000));
      minute=remain<=5?'0-5':remain<=10?'5-10':'10-15';
    }
    (minuteBags[minute]||(minuteBags[minute]=[])).push(row);
  }
  const by_hour={}, by_minute={};
  for(const [key,bag] of Object.entries(hourBags))by_hour[key]=metricBucket(bag);
  for(const [key,bag] of Object.entries(minuteBags))by_minute[key]=metricBucket(bag);
  return {...overall,by_asset,by_hour,by_minute};
}

export function calibrationDecision(stats){
  const n=Number(stats?.n)||0;
  const win=finite(stats?.win_rate);
  const breakeven=finite(stats?.avg_ask);
  const edge=finite(stats?.edge_vs_breakeven)??(win!==null&&breakeven!==null?win-breakeven:null);
  if(n<8)return {kelly_multiplier:1,sit_out:false,reason:'Warming up: fewer than 8 resolved trades.',status:'CALIBRATING'};
  if(n>=12&&win!==null&&breakeven!==null&&win<breakeven-0.04){
    return {kelly_multiplier:0,sit_out:true,reason:'Rolling win rate is meaningfully below fee-adjusted breakeven.',status:'CALIBRATING'};
  }
  if(edge!==null&&edge<0){
    const t=Math.min(1,Math.max(0,(-edge)/0.12));
    const kelly_multiplier=Math.round(Math.max(0.25,1-t*0.75)*1000)/1000;
    return {kelly_multiplier,sit_out:false,reason:'Rolling edge is negative versus fee-adjusted breakeven; Kelly size reduced.',status:'ACTIVE'};
  }
  return {kelly_multiplier:1,sit_out:false,reason:'Calibration healthy.',status:'ACTIVE'};
}

function unitProb(value){
  const raw=finite(value);
  if(raw===null)return null;
  const prob=raw>1?raw/100:raw;
  return prob>=0&&prob<=1?prob:null;
}

export function directionAgrees(locked,probYes){
  const prob=unitProb(probYes);
  if(prob===null)return false;
  if(locked==='YES')return prob>0.5;
  if(locked==='NO')return prob<0.5;
  return false;
}

export function signalQualityGate({snapshot,locked,ask,fair,ev}={}){
  if(!snapshot||typeof snapshot!=='object')return {ok:true,reason:null};
  if((locked==='YES'||locked==='NO')&&!directionAgrees(locked,snapshot.yes))
    return {ok:false,reason:'direction_mismatch',note:'Live probability no longer agrees with the locked call.'};
  if(Number.isFinite(ask)&&ask>PAPER_MAX_ASK)
    return {ok:false,reason:'price_cap',note:'Entry ask is above the paper price cap.'};
  const book=snapshot.book||{};
  const bid=locked==='YES'?finite(book.yes_bid):locked==='NO'?finite(book.no_bid):null;
  let spread=finite(snapshot.spread)??finite(snapshot?.advisor?.market_flow?.spread_cents);
  if(spread===null&&Number.isFinite(ask)&&bid!==null)spread=(ask-bid)*100;
  if(spread!==null&&spread>=8)return {ok:false,reason:'wide_spread',note:'Spread is too wide for a clean paper fill.'};
  const fee=kalshiPaperFee(ask);
  const net=finite(ev)??(finite(fair)!==null&&fee!==null?fair-(ask+fee):null);
  if(net!==null&&net<=0)return {ok:false,reason:'negative_edge',note:'Net edge after the Kalshi fee is not positive.'};
  if(net!==null&&net<PAPER_MIN_EV)return {ok:false,reason:'low_ev',note:'Net edge is below the paper EV buffer.'};
  let imbalance=finite(snapshot.imbalance)??finite(snapshot.book_imbalance);
  const yesBid=finite(book.yes_bid), noBid=finite(book.no_bid);
  if(imbalance===null&&yesBid!==null&&noBid!==null&&yesBid+noBid>0)imbalance=(yesBid-noBid)/(yesBid+noBid);
  if(imbalance!==null){
    if(locked==='YES'&&imbalance<=-0.35)return {ok:false,reason:'adverse_imbalance',note:'Book imbalance is against a YES fill.'};
    if(locked==='NO'&&imbalance>=0.35)return {ok:false,reason:'adverse_imbalance',note:'Book imbalance is against a NO fill.'};
  }
  const lead=finite(snapshot.btc_lead)??finite(snapshot.lead_lag);
  if(lead!==null&&snapshot.asset&&snapshot.asset!=='BTC'){
    if(locked==='YES'&&lead<=-8)return {ok:false,reason:'adverse_btc_lead',note:'BTC lead is against a YES fill on this asset.'};
    if(locked==='NO'&&lead>=8)return {ok:false,reason:'adverse_btc_lead',note:'BTC lead is against a NO fill on this asset.'};
  }
  return {ok:true,reason:null};
}

function utcMidnight(now){
  const d=new Date(now);
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
}

export function evaluateOracleGuardrails({enabled,balance,starting,openRows,resolvedRows,now=Date.now(),profile}={}){
  const cap=profile?.exposure??EXPOSURE_CAP;
  const streakNeed=profile?.streak??LOSS_STREAK;
  const bank=Number.isFinite(balance)&&balance>0?balance:PAPER_START;
  let openExposure=0;
  for(const row of openRows||[]){
    openExposure+=(finite(row.paper_stake)??0)+(finite(row.paper_fee)??0);
  }
  const midnight=utcMidnight(now);
  let prior=0, dayPnl=0;
  const settled=(resolvedRows||[]).filter(row=>row&&(row.outcome==='YES'||row.outcome==='NO')&&Number(row.paper_contracts)>0)
    .slice().sort((a,b)=>(finite(a.resolved_at_ms)??0)-(finite(b.resolved_at_ms)??0));
  for(const row of settled){
    const pnl=finite(row.paper_pnl)??0;
    const stamp=finite(row.resolved_at_ms)??finite(row.locked_at_ms)??0;
    if(stamp<midnight)prior+=pnl;
    else dayPnl+=pnl;
  }
  const dayOpen=(Number.isFinite(starting)?starting:PAPER_START)+prior;
  const dailyHit=dayOpen>0&&dayPnl/dayOpen<=DAILY_DD;
  let streak=0, lastLoss=0;
  for(let i=settled.length-1;i>=0;i--){
    const row=settled[i];
    const win=row.locked_call===row.outcome;
    if(win)break;
    streak++;
    if(!lastLoss)lastLoss=finite(row.resolved_at_ms)??0;
  }
  const cooling=streak>=streakNeed&&lastLoss>0&&now-lastLoss<COOLDOWN_MS;
  let blocked_reason=null;
  if(enabled===0||enabled===false)blocked_reason='disabled';
  else if(dailyHit)blocked_reason='daily_drawdown';
  else if(cooling)blocked_reason='loss_streak_cooldown';
  else if(bank>0&&openExposure/bank>=cap)blocked_reason='exposure_cap';
  return {
    exposure_cap:cap,
    open_exposure:bank?openExposure/bank:0,
    open_exposure_usd:openExposure,
    daily_drawdown:dailyHit,
    day_pnl:dayPnl,
    day_open:dayOpen,
    daily_limit:DAILY_DD,
    loss_streak:streak,
    loss_streak_limit:streakNeed,
    cooldown_until:cooling?lastLoss+COOLDOWN_MS:null,
    loss_streak_cooldown:cooling,
    blocked_reason
  };
}

function profileKellyFraction(fair,ask,profile){
  if(profile.kelly==='half'){
    const half=cappedHalfKelly(fair,ask,profile.cap);
    return Number.isFinite(half)&&half>0?Math.min(profile.cap,half):0;
  }
  const quarter=cappedQuarterKelly(fair,ask);
  if(Number.isFinite(quarter)&&quarter>0)return Math.min(profile.cap,quarter);
  return 0;
}

export function replayOracleArena(rows,starting=PAPER_START){
  const decided=(rows||[]).filter(row=>(row?.locked_call==='YES'||row?.locked_call==='NO')&&(row?.outcome==='YES'||row?.outcome==='NO')&&Number.isFinite(finite(row.call_ask)))
    .slice().sort((a,b)=>(finite(a.locked_at_ms)??finite(a.resolved_at_ms)??0)-(finite(b.locked_at_ms)??finite(b.resolved_at_ms)??0)||String(a.ticker||'').localeCompare(String(b.ticker||'')));
  return ARENA_PROFILES.map(profile=>{
    let equity=starting, peak=starting, maxDd=0, wins=0, losses=0, pnl=0;
    let streak=0, lastLoss=0;
    const open=[];
    for(const row of decided){
      const t=finite(row.locked_at_ms)??finite(row.resolved_at_ms)??0;
      for(let i=open.length-1;i>=0;i--){
        if(open[i].until<=t){
          equity+=open[i].pnl;pnl+=open[i].pnl;
          if(equity>peak)peak=equity;
          const dd=peak-equity;if(dd>maxDd)maxDd=dd;
          if(open[i].win){wins++;streak=0;}
          else{losses++;streak++;lastLoss=open[i].until;}
          open.splice(i,1);
        }
      }
      const ask=finite(row.call_ask);
      if(ask!==null&&ask>PAPER_MAX_ASK)continue;
      const fair=row.locked_call==='YES'?(finite(row.prob_yes)>1?finite(row.prob_yes)/100:finite(row.prob_yes)):
        (finite(row.prob_yes)!==null?1-(finite(row.prob_yes)>1?finite(row.prob_yes)/100:finite(row.prob_yes)):null);
      if(!directionAgrees(row.locked_call,row.prob_yes))continue;
      const fee=kalshiPaperFee(ask);
      const edge=fair!==null&&fee!==null?fair-(ask+fee):finite(row.call_ev);
      if(!(edge>Math.max(profile.min_edge,PAPER_MIN_EV)))continue;
      if(profile.min_n){
        const prior=decided.filter(item=>(finite(item.resolved_at_ms)??0)<t);
        const stats=metricBucket(prior);
        const decision=calibrationDecision(stats);
        if(decision.sit_out||decision.kelly_multiplier<1)continue;
      }
      if(streak>=profile.streak&&lastLoss&&t-lastLoss<COOLDOWN_MS)continue;
      let openCost=0;
      for(const item of open)openCost+=item.cost;
      if(equity>0&&openCost/equity>=profile.exposure)continue;
      const fraction=profileKellyFraction(fair,ask,profile);
      if(!(fraction>0)||fee===null)continue;
      const contracts=Math.floor((equity*fraction)/ask);
      if(!(contracts>0))continue;
      const cost=contracts*ask+contracts*fee;
      if(openCost+cost>equity*profile.exposure+1e-9)continue;
      const win=row.locked_call===row.outcome;
      const tradePnl=paperSettlementPnl({locked:row.locked_call,outcome:row.outcome,ask,contracts,fee:contracts*fee})??0;
      const close=typeof row.close_time==='string'?Date.parse(row.close_time):NaN;
      const until=Number.isFinite(close)?close:(finite(row.resolved_at_ms)??t);
      open.push({until,pnl:tradePnl,cost,win});
    }
    for(const item of open){
      equity+=item.pnl;pnl+=item.pnl;
      if(equity>peak)peak=equity;
      const dd=peak-equity;if(dd>maxDd)maxDd=dd;
      if(item.win)wins++;else losses++;
    }
    const trades=wins+losses;
    return {
      id:profile.id,label:profile.label,trades,wins,losses,
      win_rate:trades?wins/trades:null,
      net_pnl:pnl,
      roi_pct:starting?pnl/starting*100:0,
      max_drawdown:maxDd,
      ending_balance:equity
    };
  });
}

function emptyBrain(){
  return {
    calibration:{n:0,win_rate:null,avg_ask:null,edge_vs_breakeven:null,brier_score:null,kelly_multiplier:1,sit_out:false,reason:'Warming up: fewer than 8 resolved trades.',by_hour:{},by_minute:{}},
    guardrails:{exposure_cap:EXPOSURE_CAP,open_exposure:0,daily_drawdown:false,loss_streak:0,loss_streak_cooldown:false,blocked_reason:null},
    arena:ARENA_PROFILES.map(profile=>({id:profile.id,label:profile.label,trades:0,wins:0,losses:0,win_rate:null,net_pnl:0,roi_pct:0,max_drawdown:0,ending_balance:PAPER_START})),
    by_asset:{BTC:{n:0},ETH:{n:0},SOL:{n:0},XRP:{n:0}},
    status:'CALIBRATING',
    blocked_reason:null
  };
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
  await db.prepare(BACKGROUND_SQL).run();
  ready.add(db);
  return true;
}

function emptyBackground(){
  return {last_run_ms:null,ok:null,oracle:null,fomo:null,discord_configured:false};
}

function parseBackgroundSummary(raw){
  if(typeof raw!=='string'||!raw)return {};
  try{
    const data=JSON.parse(raw);
    return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
  }catch{return {};}
}

export async function readBackgroundStatus(db){
  try{
    if(!await ensureScoreboardTable(db))return emptyBackground();
    const row=await db.prepare('SELECT last_run_ms, summary FROM atlas_background_run WHERE id=1').first();
    if(!row)return emptyBackground();
    const summary=parseBackgroundSummary(row.summary);
    return {
      last_run_ms:finite(row.last_run_ms),
      ok:summary.ok===true?true:summary.ok===false?false:null,
      oracle:summary.oracle&&typeof summary.oracle==='object'?summary.oracle:null,
      fomo:summary.fomo&&typeof summary.fomo==='object'?summary.fomo:null,
      discord_configured:summary.discord_configured===true
    };
  }catch{return emptyBackground();}
}

export async function writeBackgroundStatus(db,summary,now=Date.now()){
  try{
    if(!await ensureScoreboardTable(db))return false;
    const payload={
      ok:summary?.ok===true,
      oracle:summary?.oracle&&typeof summary.oracle==='object'?{
        opened:Number(summary.oracle.opened)||0,
        recorded:Number(summary.oracle.recorded)||0,
        skipped:Number(summary.oracle.skipped)||0,
        settled:Number(summary.oracle.settled)||0,
        errors:Number(summary.oracle.errors)||0
      }:null,
      fomo:summary?.fomo&&typeof summary.fomo==='object'?{
        opened:Number(summary.fomo.opened)||0,
        closed:Number(summary.fomo.closed)||0,
        marked:Number(summary.fomo.marked)||0,
        skipped:Number(summary.fomo.skipped)||0,
        errors:Number(summary.fomo.errors)||0,
        enabled:summary.fomo.enabled!==false
      }:null,
      discord_configured:summary?.discord_configured===true
    };
    await db.prepare(`INSERT INTO atlas_background_run (id,last_run_ms,summary) VALUES (1,?,?)
      ON CONFLICT(id) DO UPDATE SET last_run_ms=excluded.last_run_ms, summary=excluded.summary`).bind(now,JSON.stringify(payload)).run();
    return true;
  }catch{return false;}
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
  const p=unitProb(snapshot?.yes);
  if(p===null)return null;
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

async function loadBrainRows(db,resetAt=0){
  const {results}=await db.prepare(`SELECT ticker,asset,locked_call,action,outcome,prob_yes,call_ask,call_ev,paper_stake,paper_contracts,paper_fee,paper_pnl,locked_at_ms,updated_at_ms,resolved_at_ms,close_time
    FROM atlas_cycle_outcomes ORDER BY COALESCE(locked_at_ms,updated_at_ms) ASC, ticker ASC`).all();
  return (results||[]).filter(row=>afterReset(row,resetAt));
}

export async function readOracleBrain(db,now=Date.now()){
  try{
    if(!await ensureScoreboardTable(db))return emptyBrain();
    const account=await readPaperAccount(db);
    const rows=await loadBrainRows(db,account.reset_at_ms);
    const resolved=rows.filter(row=>row.outcome==='YES'||row.outcome==='NO');
    const open=rows.filter(row=>row.outcome!=='YES'&&row.outcome!=='NO'&&Number(row.paper_contracts)>0);
    const paper=await paperBalance(db);
    const calibrationStats=rollingCalibration(resolved);
    const decision=calibrationDecision(calibrationStats);
    const guardrails=evaluateOracleGuardrails({
      enabled:account.enabled,balance:paper.balance,starting:account.starting_balance,
      openRows:open,resolvedRows:resolved,now
    });
    let blocked=guardrails.blocked_reason;
    if(!blocked&&decision.sit_out)blocked='calibration_sit_out';
    let status='ACTIVE';
    if(account.enabled===0)status='PAUSED';
    else if(guardrails.daily_drawdown)status='PAUSED: Drawdown';
    else if(guardrails.loss_streak_cooldown)status='COOLDOWN';
    else if(decision.sit_out||decision.status==='CALIBRATING')status='CALIBRATING';
    return {
      calibration:{...calibrationStats,kelly_multiplier:decision.kelly_multiplier,sit_out:decision.sit_out,reason:decision.reason},
      guardrails,
      arena:replayOracleArena(resolved,account.starting_balance),
      by_asset:calibrationStats.by_asset,
      status,
      blocked_reason:blocked
    };
  }catch{return emptyBrain();}
}

async function freezePaperEntry(db,snapshot,locked,action,ask,ev,now){
  const account=await readPaperAccount(db);
  if(account.enabled===0)return {blocked:true,reason:'disabled'};
  const quality=signalQualityGate({snapshot,locked,ask,fair:fairOf(snapshot,locked),ev});
  if(!quality.ok)return {blocked:true,reason:quality.reason};
  const brain=await readOracleBrain(db,now);
  if(brain.calibration?.sit_out)return {blocked:true,reason:'calibration_sit_out'};
  if(brain.guardrails?.daily_drawdown)return {blocked:true,reason:'daily_drawdown'};
  if(brain.guardrails?.loss_streak_cooldown)return {blocked:true,reason:'loss_streak_cooldown'};
  const {balance}=await paperBalance(db);
  const plan=paperEntryPlan({
    locked,action,ask,fair:fairOf(snapshot,locked),ev,balance,
    sizing_mode:account.sizing_mode,fixed_stake:account.fixed_stake,
    kelly_multiplier:brain.calibration?.kelly_multiplier??1
  });
  if(!plan)return null;
  const openCost=(brain.guardrails?.open_exposure_usd)||0;
  const add=(plan.paper_stake||0)+(plan.paper_fee||0);
  if(balance>0&&(openCost+add)/balance>EXPOSURE_CAP+1e-9)return {blocked:true,reason:'exposure_cap'};
  return plan;
}

async function oracleOpenEvent(db,asset,ticker,side,contracts,stake,ask,ev){
  const paper=await paperBalance(db);
  return {
    type:'oracle_open',
    asset,ticker,side,
    contracts:Number(contracts)||0,
    stake:finite(stake),
    ask:finite(ask),
    ev:finite(ev),
    balance:paper.balance
  };
}

export async function recordCycle(db,snapshot,now=Date.now()){
  const idle={recorded:false,opened:false,skipped:true,wrote:false,events:[]};
  try{
    if(!await ensureScoreboardTable(db))return idle;
    const ticker=typeof snapshot?.ticker==='string'?snapshot.ticker:'';
    const asset=snapshot?.asset;
    const advisor=snapshot?.advisor;
    const locked=advisor?.locked_call;
    const action=typeof advisor?.action==='string'?advisor.action:'';
    if(!tickerOk.test(ticker)||!assets.has(asset)||!lockedCalls.has(locked)||!action)return idle;
    const prob=finite(snapshot.yes);
    const lockedAt=finite(advisor.locked_at_ms);
    const closeTime=closeTimeFrom(snapshot,now);
    const target=finite(snapshot.target);
    const stamp=replayStamp(snapshot,now);
    const price=finite(snapshot.value);
    const existing=await db.prepare('SELECT locked_call, action, prob_yes, call_ask, call_ev, replay_points, paper_contracts, paper_block_reason, close_time FROM atlas_cycle_outcomes WHERE ticker=?').bind(ticker).first();
    const points=appendReplayPoint(existing?.replay_points,stamp,price);
    const replay=JSON.stringify(points);
    if(!existing){
      const directional=locked==='YES'||locked==='NO';
      const ask=directional?callAskOf(snapshot,locked):null;
      const ev=directional?callEvOf(snapshot,locked):null;
      const paper=directional?await freezePaperEntry(db,snapshot,locked,action,ask,ev,now):null;
      const filled=paper&&!paper.blocked?paper:null;
      await db.prepare(`INSERT INTO atlas_cycle_outcomes
        (ticker,asset,locked_call,action,prob_yes,locked_at_ms,close_time,outcome,resolved_at_ms,updated_at_ms,target_price,call_ask,call_ev,replay_points,paper_stake,paper_contracts,paper_fee,paper_pnl,paper_block_reason)
        VALUES (?,?,?,?,?,?,?,NULL,NULL,?,?,?,?,?,?,?,?,NULL,?)`).bind(
          ticker,asset,locked,action,prob,lockedAt,closeTime,now,target,
          ask,ev,replay,
          filled?.paper_stake??null,filled?.paper_contracts??null,filled?.paper_fee??null,
          paper?.blocked?paper.reason:null
        ).run();
      const opened=Number(filled?.paper_contracts)>0;
      return {
        recorded:true,opened,skipped:!opened,wrote:true,
        events:opened?[await oracleOpenEvent(db,asset,ticker,locked,filled.paper_contracts,filled.paper_stake,ask,ev)]:[]
      };
    }
    const keepLock=existing.locked_call==='YES'||existing.locked_call==='NO';
    const nextLock=keepLock?existing.locked_call:(locked==='YES'||locked==='NO'?locked:existing.locked_call);
    const nextAction=enterActions.has(action)?action:(enterActions.has(existing.action)?existing.action:action);
    const firstLock=(nextLock==='YES'||nextLock==='NO')&&existing.call_ask==null;
    const nextAsk=existing.call_ask!=null?existing.call_ask:(firstLock?callAskOf(snapshot,nextLock):null);
    const nextEv=existing.call_ev!=null?existing.call_ev:(firstLock||((nextLock==='YES'||nextLock==='NO')&&existing.call_ev==null)?callEvOf(snapshot,nextLock):null);
    const nextProb=keepLock?(finite(existing.prob_yes)??prob):(firstLock?prob:(prob??finite(existing.prob_yes)));
    let paperStake=null,paperContracts=null,paperFee=null,paperBlock=null;
    if(existing.paper_contracts==null&&(nextLock==='YES'||nextLock==='NO')){
      const paper=await freezePaperEntry(db,snapshot,nextLock,nextAction,nextAsk,nextEv,now);
      if(paper&&!paper.blocked){paperStake=paper.paper_stake;paperContracts=paper.paper_contracts;paperFee=paper.paper_fee;}
      else if(paper?.blocked)paperBlock=paper.reason;
    }
    const replaySame=String(existing.replay_points??'')===replay;
    const lockSame=existing.locked_call===nextLock&&existing.action===nextAction;
    const paperSame=existing.paper_contracts!=null||(!(Number(paperContracts)>0)&&(!paperBlock||paperBlock===existing.paper_block_reason));
    const closeSame=!closeTime||existing.close_time===closeTime;
    if(replaySame&&lockSame&&paperSame&&closeSame){
      return {recorded:true,opened:false,skipped:!(Number(existing.paper_contracts)>0),wrote:false,events:[]};
    }
    await db.prepare(`UPDATE atlas_cycle_outcomes SET
      locked_call=?, action=?, prob_yes=?, locked_at_ms=COALESCE(locked_at_ms,?),
      close_time=COALESCE(?,close_time), target_price=COALESCE(target_price,?),
      call_ask=COALESCE(call_ask,?), call_ev=COALESCE(call_ev,?), replay_points=?, updated_at_ms=?,
      paper_stake=COALESCE(paper_stake,?), paper_contracts=COALESCE(paper_contracts,?), paper_fee=COALESCE(paper_fee,?),
      paper_block_reason=CASE WHEN COALESCE(paper_contracts,?) IS NOT NULL THEN NULL ELSE COALESCE(?,paper_block_reason) END
      WHERE ticker=? AND outcome IS NULL`).bind(
        nextLock,nextAction,nextProb,lockedAt,closeTime,target,nextAsk,nextEv,replay,now,
        paperStake,paperContracts,paperFee,paperContracts,paperBlock,ticker
      ).run();
    const opened=Number(paperContracts)>0;
    return {
      recorded:true,opened,skipped:!(Number(existing.paper_contracts)>0||opened),wrote:true,
      events:opened?[await oracleOpenEvent(db,asset,ticker,nextLock,paperContracts,paperStake,nextAsk,nextEv)]:[]
    };
  }catch{return idle;}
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

function oracleBrainLabel(brain){
  const n=Number(brain?.calibration?.n)||0;
  if(n<8||brain?.status==='CALIBRATING')return 'CALIBRATING · '+n+'/8';
  if(brain?.status&&brain.status!=='ACTIVE')return String(brain.status);
  return 'ACTIVE';
}

export async function resolvePendingCycles(db,fetcher=fetch,now=Date.now()){
  const empty={resolved:0,events:[]};
  try{
    if(!await ensureScoreboardTable(db))return empty;
    const iso=new Date(now).toISOString();
    const {results}=await db.prepare(`SELECT ticker, asset, locked_call, call_ask, paper_contracts, paper_fee FROM atlas_cycle_outcomes
      WHERE outcome IS NULL AND close_time IS NOT NULL AND close_time < ?
      ORDER BY close_time ASC LIMIT 10`).bind(iso).all();
    let resolved=0;
    const settled=[];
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
      settled.push({
        asset:row.asset,ticker:row.ticker,outcome,
        win:row.locked_call===outcome,
        pnl:finite(pnl)??0
      });
    }
    if(!settled.length)return {resolved,events:[]};
    const brain=await readOracleBrain(db,now);
    const paper=await readPaperScoreboard(db);
    const label=oracleBrainLabel(brain);
    const rolling=Number(brain?.calibration?.n)||Number(paper?.trades)||resolved;
    return {
      resolved,
      events:settled.map(row=>({
        type:'oracle_settle',
        asset:row.asset,ticker:row.ticker,outcome:row.outcome,
        win:row.win,pnl:row.pnl,resolved:rolling,brain:label
      }))
    };
  }catch{return empty;}
}

export async function maybeResolvePending(db,fetcher=fetch,now=Date.now(),minInterval=30000){
  if(now-lastLazyResolve<minInterval)return 0;
  lastLazyResolve=now;
  const result=await resolvePendingCycles(db,fetcher,now);
  return Number(result?.resolved??result)||0;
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
  const empty={resolved:0,wins:0,losses:0,win_rate:null,sit_outs:0,streak:0,recent:[],latest_replay:null,paper:emptyPaper(),brain:emptyBrain(),background:emptyBackground()};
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
      paper:await readPaperScoreboard(db),
      brain:await readOracleBrain(db),
      background:await readBackgroundStatus(db)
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
    .then(response=>!!response?.ok)
    .catch(()=>false)
    .finally(()=>clearTimeout(timer));
}
