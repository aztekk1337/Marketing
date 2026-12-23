const ACCOUNT_SQL=`CREATE TABLE IF NOT EXISTS fomo_paper_account (
  id INTEGER PRIMARY KEY CHECK (id=1),
  starting_balance REAL NOT NULL,
  cash REAL NOT NULL,
  updated_at_ms INTEGER NOT NULL,
  enabled INTEGER DEFAULT 1
)`;
const POSITIONS_SQL=`CREATE TABLE IF NOT EXISTS fomo_paper_positions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mint TEXT NOT NULL,
  symbol TEXT NOT NULL,
  pair_address TEXT,
  status TEXT NOT NULL,
  entry_usd REAL NOT NULL,
  entry_price REAL NOT NULL,
  tokens REAL NOT NULL,
  entry_fee_usd REAL NOT NULL,
  current_price REAL,
  exit_price REAL,
  exit_fee_usd REAL,
  pnl_usd REAL,
  exit_reason TEXT,
  safety_note TEXT,
  quote_source TEXT,
  opened_at_ms INTEGER NOT NULL,
  closed_at_ms INTEGER
)`;
const REJECT_SQL=`CREATE TABLE IF NOT EXISTS fomo_paper_rejections (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  mint TEXT NOT NULL,
  symbol TEXT NOT NULL,
  reason TEXT NOT NULL,
  checked_at_ms INTEGER NOT NULL
)`;
const POSITION_COLUMNS=['peak_price REAL','entry_liquidity REAL','partial_exit_done INTEGER DEFAULT 0','safety_score REAL','slippage_usd REAL','partial_proceeds REAL DEFAULT 0'];
const REJECT_COLUMNS=['safety_score REAL','safety_note TEXT'];

const START=500;
const START_MIN=50;
const START_MAX=100000;
const ENTRY_USD=25;
const MAX_OPEN=3;
const STOP=-0.12;
const TAKE=0.25;
const TRAIL_ARM=0.15;
const TRAIL_GAP=0.10;
const LIQ_DROP=0.30;
const MAX_HOLD_MS=6*60*60*1000;
const REENTRY_MS=24*60*60*1000;
const MIN_LIQ=10000;
const SOFT_LIQ=25000;
const SAFETY_MIN=55;
export const GOPLUS_FALLBACK_MIN_LIQ=25000;
export const GOPLUS_FALLBACK_SAFETY=65;
export const GOPLUS_FALLBACK_RUG_SCORE=30;
const GOPLUS_FALLBACK_NOTE='RugCheck-only (GoPlus empty)';
const SCAN_LIMIT=5;
const REJECT_TTL_MS=30*60*1000;
const PRIORITY_FEE=0.02;
const DAILY_DD=-0.10;
const LOSS_STREAK=3;
const COOLDOWN_MS=30*60*1000;
const FOMO_PROFILES=[
  {id:'conservative',label:'Conservative',safety:70,stop:-0.08,take:0.18,trail_arm:0.10,trail_gap:0.08,streak:2},
  {id:'balanced',label:'Balanced',safety:55,stop:-0.12,take:0.25,trail_arm:0.15,trail_gap:0.10,streak:3},
  {id:'aggressive',label:'Aggressive',safety:45,stop:-0.16,take:0.35,trail_arm:0.20,trail_gap:0.12,streak:4}
];
const USDC='EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
const USDC_DECIMALS=6;
const mintOk=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const ready=new WeakSet();
const JUPITER='https://lite-api.jup.ag/swap/v2/order';

function finite(v){return typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&v.trim()!==''&&Number.isFinite(Number(v))?Number(v):null;}
function short(v,n=80){return typeof v==='string'?v.replace(/[^\w\s.,:%+\-\/()]/g,'').trim().slice(0,n):'';}
function paperEnabledFlag(value){return value===0||value===false||value==='0'?0:1;}
export function clampFomoStart(value){
  const n=Number(value);
  if(!Number.isFinite(n))return START;
  return Math.min(START_MAX,Math.max(START_MIN,n));
}

async function fetchJson(fetcher,url,ms=4000){
  const controller=new AbortController();
  const timer=setTimeout(()=>controller.abort(),ms);
  try{
    const response=await fetcher(url,{
      headers:{Accept:'application/json','Cache-Control':'no-store'},
      redirect:'manual',signal:controller.signal
    });
    if(!response?.ok)return {ok:false,timeout:false,data:null};
    return {ok:true,timeout:false,data:await response.json()};
  }catch(err){
    return {ok:false,timeout:err?.name==='AbortError'||controller.signal.aborted,data:null};
  }finally{clearTimeout(timer);}
}

export async function ensureFomoPaperTables(db){
  if(!db||typeof db.prepare!=='function')return false;
  if(ready.has(db))return true;
  await db.prepare(ACCOUNT_SQL).run();
  try{await db.prepare('ALTER TABLE fomo_paper_account ADD COLUMN enabled INTEGER DEFAULT 1').run();}catch{}
  await db.prepare(POSITIONS_SQL).run();
  for(const column of POSITION_COLUMNS){
    try{await db.prepare('ALTER TABLE fomo_paper_positions ADD COLUMN '+column).run();}catch{}
  }
  await db.prepare(REJECT_SQL).run();
  for(const column of REJECT_COLUMNS){
    try{await db.prepare('ALTER TABLE fomo_paper_rejections ADD COLUMN '+column).run();}catch{}
  }
  const now=Date.now();
  await db.prepare('INSERT OR IGNORE INTO fomo_paper_account (id,starting_balance,cash,updated_at_ms,enabled) VALUES (1,?,?,?,1)').bind(START,START,now).run();
  ready.add(db);
  return true;
}

async function readAccount(db){
  const row=await db.prepare('SELECT starting_balance, cash, updated_at_ms, enabled FROM fomo_paper_account WHERE id=1').first();
  return {
    starting_balance:finite(row?.starting_balance)??START,
    cash:finite(row?.cash)??START,
    updated_at_ms:finite(row?.updated_at_ms)??0,
    enabled:paperEnabledFlag(row?.enabled??1)
  };
}

async function writeCash(db,cash,now){
  await db.prepare('UPDATE fomo_paper_account SET cash=?, updated_at_ms=? WHERE id=1').bind(cash,now).run();
}

function atlasOrigin(env){
  const origin=String(env?.ATLAS_HQ_BACKEND_ORIGIN??'').trim().replace(/\/$/,'');
  try{
    const url=new URL(origin);
    if(url.protocol!=='https:'||url.username||url.password||url.port||url.pathname!=='/'||url.search||url.hash)return null;
    return url.origin;
  }catch{return null;}
}

function poolMint(row){
  const mint=row?.mint||row?.token||row?.base_mint||row?.baseToken?.address||row?.base_token;
  return mintOk.test(mint??'')?mint:null;
}

function geckoMint(id){
  const raw=String(id??'');
  const mint=raw.includes('_')?raw.slice(raw.indexOf('_')+1):raw;
  return mintOk.test(mint)?mint:null;
}

async function resolveMint(candidate,fetcher){
  if(mintOk.test(candidate?.mint??''))return candidate.mint;
  const pair=candidate?.pair_address||candidate?.address;
  if(!mintOk.test(pair??''))return null;
  const dex=await fetchJson(fetcher,'https://api.dexscreener.com/latest/dex/pairs/solana/'+encodeURIComponent(pair),5000);
  const found=dex.data?.pairs?.[0]||dex.data?.pair;
  const mint=found?.baseToken?.address;
  if(mintOk.test(mint??''))return mint;
  const gecko=await fetchJson(fetcher,'https://api.geckoterminal.com/api/v2/networks/solana/pools/'+encodeURIComponent(pair),5000);
  return geckoMint(gecko.data?.data?.relationships?.base_token?.data?.id);
}

async function loadCandidates(env,fetcher){
  const origin=atlasOrigin(env);
  const token=typeof env?.ATLAS_HQ_SERVICE_TOKEN==='string'?env.ATLAS_HQ_SERVICE_TOKEN.trim():'';
  if(origin&&token.length>=32){
    const headers={Accept:'application/json','Cache-Control':'no-store','X-Atlas-HQ-Service-Token':token};
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),8000);
    try{
      const response=await fetcher(origin+'/v1/fomo?filter=all',{headers,redirect:'manual',signal:controller.signal});
      if(response?.ok){
        const data=await response.json();
        const pools=Array.isArray(data?.pools)?data.pools:[];
        if(pools.length){
          const out=[];
          for(const row of pools.slice(0,20)){
            const mint=poolMint(row)||await resolveMint({address:row.address,pair_address:row.address,mint:row.mint},fetcher);
            if(!mint)continue;
            out.push({
              mint,
              symbol:short(row.symbol||row.name,24)||mint.slice(0,6),
              pair_address:mintOk.test(row.address??'')?row.address:null,
              liquidity:finite(row.liquidity),
              created_at_ms:finite(row.created_at_ms)??(Number.isFinite(Date.parse(row.created_at))?Date.parse(row.created_at):null)
            });
          }
          if(out.length)return out;
        }
      }
    }catch{}
    finally{clearTimeout(timer);}
  }
  const gecko=await fetchJson(fetcher,'https://api.geckoterminal.com/api/v2/networks/solana/trending_pools',8000);
  const rows=Array.isArray(gecko.data?.data)?gecko.data.data:[];
  const out=[];
  for(const row of rows.slice(0,20)){
    const mint=geckoMint(row?.relationships?.base_token?.data?.id);
    if(!mint)continue;
    const created=Date.parse(row?.attributes?.pool_created_at);
    out.push({
      mint,
      symbol:short(row?.attributes?.name,24)||mint.slice(0,6),
      pair_address:mintOk.test(row?.attributes?.address??'')?row.attributes.address:null,
      liquidity:finite(row?.attributes?.reserve_in_usd),
      created_at_ms:Number.isFinite(created)?created:null
    });
  }
  if(out.length)return out;
  const dex=await fetchJson(fetcher,'https://api.dexscreener.com/token-boosts/latest/v1',8000);
  const boosts=Array.isArray(dex.data)?dex.data:[];
  for(const row of boosts.slice(0,20)){
    if(String(row?.chainId||'').toLowerCase()!=='solana')continue;
    const mint=row?.tokenAddress;
    if(!mintOk.test(mint??''))continue;
    out.push({mint,symbol:short(row.symbol||row.name,24)||mint.slice(0,6),pair_address:null,liquidity:null,created_at_ms:null});
  }
  return out;
}

async function dexPair(mint,pair,fetcher){
  if(mintOk.test(pair??'')){
    const byPair=await fetchJson(fetcher,'https://api.dexscreener.com/latest/dex/pairs/solana/'+encodeURIComponent(pair),5000);
    const row=byPair.data?.pairs?.[0]||byPair.data?.pair;
    if(row)return row;
  }
  if(!mintOk.test(mint??''))return null;
  const byMint=await fetchJson(fetcher,'https://api.dexscreener.com/latest/dex/tokens/'+encodeURIComponent(mint),5000);
  const pairs=Array.isArray(byMint.data?.pairs)?byMint.data.pairs:[];
  return pairs.find(p=>String(p?.chainId||'').toLowerCase()==='solana')||pairs[0]||null;
}

function decimalsOf(pair,mint){
  if(pair?.baseToken?.address===mint)return Number.isInteger(pair.baseToken.decimals)?pair.baseToken.decimals:null;
  if(pair?.quoteToken?.address===mint)return Number.isInteger(pair.quoteToken.decimals)?pair.quoteToken.decimals:null;
  return finite(pair?.baseToken?.decimals);
}

async function jupiterQuote(inputMint,outputMint,amount,fetcher){
  if(!mintOk.test(inputMint)||!mintOk.test(outputMint)||!(Number(amount)>0))return null;
  const url=JUPITER+'?inputMint='+encodeURIComponent(inputMint)+'&outputMint='+encodeURIComponent(outputMint)+'&amount='+encodeURIComponent(String(Math.floor(Number(amount))));
  const got=await fetchJson(fetcher,url,5000);
  const out=finite(got.data?.outAmount);
  if(!got.ok||out===null||!(out>0))return null;
  return {
    outAmount:out,
    inUsd:finite(got.data?.inUsdValue),
    outUsd:finite(got.data?.outUsdValue),
    source:'jupiter'
  };
}

function authorityOn(value){
  if(value===true||value===1||value==='1')return true;
  if(typeof value==='string'&&value&&value!=='0'&&value.toLowerCase()!=='null'&&value.toLowerCase()!=='false')return mintOk.test(value)||value.length>8;
  if(value&&typeof value==='object')return authorityOn(value.status??value.authority??value.enabled);
  return false;
}

function dangerText(value){
  return /honeypot|danger|freeze|mint authority|rug|scam|malicious/i.test(String(value??''));
}

function rugcheckPresent(data){
  if(!data||typeof data!=='object'||Array.isArray(data))return false;
  return data.score!=null||data.score_normalised!=null||Array.isArray(data.risks)||
    Object.hasOwn(data,'mintAuthority')||Object.hasOwn(data,'mint_authority')||
    Object.hasOwn(data,'freezeAuthority')||Object.hasOwn(data,'freeze_authority')||
    (data.token&&typeof data.token==='object')||data.rugged===true||data.rugged===false;
}

export function evaluateRugcheck(data,opts={}){
  if(!rugcheckPresent(data))return {ok:false,reason:'RUGCHECK_EMPTY'};
  if(authorityOn(data.freezeAuthority??data.freeze_authority??data.token?.freezeAuthority))return {ok:false,reason:'FREEZE_AUTHORITY'};
  if(authorityOn(data.mintAuthority??data.mint_authority??data.token?.mintAuthority))return {ok:false,reason:'MINT_AUTHORITY'};
  const risks=Array.isArray(data.risks)?data.risks:[];
  for(const risk of risks){
    const level=String(risk?.level??'').toLowerCase();
    if(level==='danger'||level==='critical'||dangerText(risk?.name)||dangerText(risk?.description))
      return {ok:false,reason:short(risk?.name,60)||'RUGCHECK_DANGER'};
  }
  const strict=opts?.strict===true;
  const scoreCap=strict?GOPLUS_FALLBACK_RUG_SCORE:50;
  const rawCap=strict?600:1000;
  const normalised=finite(data.score_normalised);
  const raw=finite(data.score);
  if(normalised!==null&&normalised>scoreCap)return {ok:false,reason:'RUGCHECK_SCORE'};
  if(normalised===null&&raw!==null&&raw>rawCap)return {ok:false,reason:'RUGCHECK_SCORE'};
  if(data.rugged===true)return {ok:false,reason:'RUGGED'};
  if(strict){
    const summary=parseRugSummary(data);
    if(summary.lpUnlocked)return {ok:false,reason:'LP_UNLOCKED'};
  }
  return {ok:true,reason:'RUGCHECK_OK'};
}

export function evaluateGoplus(data,mint){
  const row=data?.result?.[mint]||data?.result?.[String(mint).toLowerCase()]||data?.[mint];
  if(!row||typeof row!=='object')return {ok:false,reason:'GOPLUS_EMPTY'};
  if(authorityOn(row.freezable??row.freezeable??row.freeze_authority))return {ok:false,reason:'FREEZE_AUTHORITY'};
  if(authorityOn(row.mintable??row.mint_authority))return {ok:false,reason:'MINT_AUTHORITY'};
  if(authorityOn(row.honeypot??row.is_honeypot)||dangerText(row.honeypot))return {ok:false,reason:'HONEYPOT'};
  const risks=Array.isArray(row.risks)?row.risks:Array.isArray(row.risk_items)?row.risk_items:[];
  for(const risk of risks){
    if(dangerText(risk?.name||risk)||String(risk?.level||'').toLowerCase()==='danger')
      return {ok:false,reason:short(risk?.name||risk,60)||'GOPLUS_DANGER'};
  }
  return {ok:true,reason:'GOPLUS_OK'};
}

export function fomoSlippageRate(entryUsd,liquidity){
  const usd=finite(entryUsd), liq=finite(liquidity);
  if(!(usd>0)||!(liq>0))return 0.0035;
  return Math.min(0.05,Math.max(0.0035,usd/liq*2));
}

export function parseRugSummary(data){
  if(!rugcheckPresent(data))return {unknown:true};
  const mintAuthority=authorityOn(data.mintAuthority??data.mint_authority??data.token?.mintAuthority);
  const freezeAuthority=authorityOn(data.freezeAuthority??data.freeze_authority??data.token?.freezeAuthority);
  let top10=finite(data.topHoldersPct??data.top10??data.top_10_holder_pct);
  if(top10!==null&&top10>1)top10=top10/100;
  const holders=Array.isArray(data.topHolders)?data.topHolders:Array.isArray(data.holders)?data.holders:[];
  if(top10===null&&holders.length){
    let sum=0, n=0;
    for(const row of holders.slice(0,10)){
      const pct=finite(row?.pct??row?.percentage??row?.percent);
      if(pct===null)continue;
      sum+=pct>1?pct/100:pct; n++;
    }
    if(n)top10=sum;
  }
  const risks=Array.isArray(data.risks)?data.risks:[];
  const text=risks.map(r=>String(r?.name??'')+' '+String(r?.description??'')).join(' ');
  const lpUnlocked=/lp unlocked|unlocked lp|liquidity unlocked|lp is unlocked/i.test(text)||data.lpLocked===false||data.lp_locked===false;
  const danger=risks.some(r=>{
    const level=String(r?.level??'').toLowerCase();
    return level==='danger'||level==='critical'||dangerText(r?.name)||dangerText(r?.description);
  })||data.rugged===true;
  return {unknown:false,mintAuthority,freezeAuthority,top10,lpUnlocked,danger,score:finite(data.score_normalised)??finite(data.score)};
}

export async function fetchRugSummary(mint,fetcher){
  const got=await fetchJson(fetcher,'https://api.rugcheck.xyz/v1/tokens/'+encodeURIComponent(mint)+'/report/summary',2500);
  if(!got.ok)return {unknown:true,timeout:!!got.timeout};
  return parseRugSummary(got.data);
}

export function scoreCandidate({liquidity,pair,created_at_ms,rug,now=Date.now(),threshold=SAFETY_MIN,minLiq=MIN_LIQ,requireLpLocked=false,requireRug=false}={}){
  try{
    const notes=[];
    let score=72;
    const liq=finite(liquidity)??finite(pair?.liquidity?.usd);
    const floor=Number.isFinite(minLiq)&&minLiq>0?minLiq:MIN_LIQ;
    if(liq!==null&&liq<floor)return {score:0,note:'LOW_LIQUIDITY',reject:true,reason:'LOW_LIQUIDITY'};
    if(liq!==null&&liq<SOFT_LIQ){score-=18;notes.push('thin liquidity');}
    else if(liq!==null&&liq>=80000)score+=8;
    const tx=pair?.txns||{};
    const h1=tx.h1||{}, m5=tx.m5||{};
    const buys=finite(h1.buys)??finite(m5.buys);
    const sells=finite(h1.sells)??finite(m5.sells);
    if(buys!==null&&sells!==null&&buys+sells>0){
      const ratio=buys/(buys+sells);
      if(ratio<0.35){score-=16;notes.push('sell pressure');}
      else if(ratio>=0.58)score+=6;
    }
    const vol5=finite(pair?.volume?.m5), vol1=finite(pair?.volume?.h1);
    if(vol5!==null&&vol1!==null&&vol1>0){
      const vel=vol5/vol1;
      if(vel>=0.35)score+=4;
      else if(vel<0.02){score-=6;notes.push('stale flow');}
    }
    const created=finite(created_at_ms)??(Number.isFinite(Date.parse(pair?.pairCreatedAt))?Date.parse(pair.pairCreatedAt):null);
    if(created!==null){
      const ageMin=(now-created)/60000;
      if(ageMin<5){
        const organic=(buys||0)>(sells||0)&&(vol5||0)>2000;
        if(!organic){score-=22;notes.push('launch window');}
      }else if(ageMin<30)score-=6;
      else score+=4;
    }
    const ch5=finite(pair?.priceChange?.m5), ch1=finite(pair?.priceChange?.h1);
    if((ch5!==null&&ch5>300)||(ch1!==null&&ch1>300))return {score:Math.min(score,18),note:'BLOW_OFF',reject:true,reason:'BLOW_OFF'};
    if((ch5!==null&&ch5<-40)||(ch1!==null&&ch1<-40))return {score:Math.min(score,18),note:'KNIFE',reject:true,reason:'KNIFE'};
    if((ch5!==null&&ch5>80)||(ch1!==null&&ch1>120)){score-=10;notes.push('extended');}
    if(!rug||rug.unknown){
      if(requireRug)return {score:0,note:'RUGCHECK_EMPTY',reject:true,reason:'RUGCHECK_EMPTY'};
      score-=8;notes.push('rugcheck unknown');
    }else{
      if(rug.freezeAuthority)return {score:0,note:'FREEZE_AUTHORITY',reject:true,reason:'FREEZE_AUTHORITY'};
      if(rug.mintAuthority)return {score:0,note:'MINT_AUTHORITY',reject:true,reason:'MINT_AUTHORITY'};
      if(rug.danger)return {score:5,note:'RUGCHECK_DANGER',reject:true,reason:'RUGCHECK_DANGER'};
      if(finite(rug.top10)!==null&&rug.top10>=0.5){score-=18;notes.push('concentrated holders');}
      if(rug.lpUnlocked){
        if(requireLpLocked)return {score:0,note:'LP_UNLOCKED',reject:true,reason:'LP_UNLOCKED'};
        score-=14;notes.push('unlocked LP');
      }
      else score+=4;
    }
    score=Math.max(0,Math.min(100,Math.round(score)));
    const reject=score<threshold;
    return {score,note:notes.join('; ')||'ok',reject,reason:reject?'LOW_SAFETY':'PASS'};
  }catch{
    return {score:0,note:'unknown',reject:true,reason:'SAFETY_UNAVAILABLE'};
  }
}

export function evaluateFomoExit({entry_price,peak_price,current_price,entry_liquidity,live_liquidity,opened_at_ms,now=Date.now(),partial_exit_done,profile}={}){
  const entry=finite(entry_price), price=finite(current_price);
  const peak=Math.max(finite(peak_price)??entry??0,price??0,entry??0);
  const stop=profile?.stop??STOP;
  const take=profile?.take??TAKE;
  const arm=profile?.trail_arm??TRAIL_ARM;
  const gap=profile?.trail_gap??TRAIL_GAP;
  const live=finite(live_liquidity), startLiq=finite(entry_liquidity);
  if(live!==null&&live<MIN_LIQ)return {reason:'NO_LIQUIDITY',partial:false,peak};
  if(live!==null&&startLiq!==null&&startLiq>0&&live>0&&live<startLiq*(1-LIQ_DROP))return {reason:'liquidity_drop',partial:false,peak};
  if(entry>0&&price>0){
    const change=(price-entry)/entry;
    const peakChange=(peak-entry)/entry;
    if(partial_exit_done){
      if(price<=entry)return {reason:'BREAKEVEN',partial:false,peak};
      if(peakChange>=arm&&price<=peak*(1-gap))return {reason:'trailing_stop',partial:false,peak};
    }else{
      if(change<=stop)return {reason:'STOP_LOSS',partial:false,peak};
      if(change>=take)return {reason:'take_profit_partial',partial:true,peak};
      if(peakChange>=arm&&price<=peak*(1-gap))return {reason:'trailing_stop',partial:false,peak};
    }
  }
  if(finite(opened_at_ms)!==null&&now-opened_at_ms>=MAX_HOLD_MS)return {reason:'MAX_HOLD',partial:false,peak};
  return {reason:null,partial:false,peak};
}

function utcMidnight(now){
  const d=new Date(now);
  return Date.UTC(d.getUTCFullYear(),d.getUTCMonth(),d.getUTCDate());
}

export function evaluateFomoGuardrails({enabled,starting,equity,closed,now=Date.now()}={}){
  const start=Number.isFinite(starting)&&starting>0?starting:START;
  const midnight=utcMidnight(now);
  let prior=0, dayPnl=0, streak=0, lastLoss=0;
  const rows=(closed||[]).slice().sort((a,b)=>(finite(a.closed_at_ms)??0)-(finite(b.closed_at_ms)??0));
  for(const row of rows){
    const pnl=finite(row.pnl_usd)??0;
    const stamp=finite(row.closed_at_ms)??0;
    if(stamp<midnight)prior+=pnl;
    else dayPnl+=pnl;
  }
  for(let i=rows.length-1;i>=0;i--){
    const pnl=finite(rows[i].pnl_usd)??0;
    if(pnl>0)break;
    if(pnl<0){streak++;if(!lastLoss)lastLoss=finite(rows[i].closed_at_ms)??0;}
  }
  const dayOpen=start+prior;
  const mark=Number.isFinite(equity)?equity:dayOpen+dayPnl;
  const dailyHit=dayOpen>0&&(mark-dayOpen)/dayOpen<=DAILY_DD;
  const cooling=streak>=LOSS_STREAK&&lastLoss>0&&now-lastLoss<COOLDOWN_MS;
  let blocked_reason=null;
  if(enabled===0||enabled===false)blocked_reason='disabled';
  else if(dailyHit)blocked_reason='daily_drawdown';
  else if(cooling)blocked_reason='loss_streak_cooldown';
  let status='ACTIVE';
  if(enabled===0||enabled===false)status='PAUSED';
  else if(dailyHit)status='PAUSED: Drawdown';
  else if(cooling)status='COOLDOWN';
  return {
    daily_drawdown:dailyHit,day_pnl:dayPnl,day_open:dayOpen,daily_limit:DAILY_DD,
    loss_streak:streak,loss_streak_limit:LOSS_STREAK,loss_streak_cooldown:cooling,
    cooldown_until:cooling?lastLoss+COOLDOWN_MS:null,blocked_reason,status
  };
}

export function replayFomoArena(closed,rejections,starting=START){
  return FOMO_PROFILES.map(profile=>{
    let equity=starting, peak=starting, maxDd=0, wins=0, losses=0, pnl=0;
    const rows=(closed||[]).slice().sort((a,b)=>(finite(a.closed_at_ms)??0)-(finite(b.closed_at_ms)??0));
    for(const row of rows){
      const score=finite(row.safety_score);
      if(score!==null&&score<profile.safety)continue;
      const trade=finite(row.pnl_usd)??0;
      pnl+=trade; equity+=trade;
      if(equity>peak)peak=equity;
      const dd=peak-equity; if(dd>maxDd)maxDd=dd;
      if(trade>0)wins++; else if(trade<0)losses++;
    }
    const skipped=(rejections||[]).filter(row=>{
      const score=finite(row.safety_score);
      return score!==null&&score<profile.safety;
    }).length;
    const trades=wins+losses;
    return {
      id:profile.id,label:profile.label,trades,wins,losses,
      win_rate:trades?wins/trades:null,net_pnl:pnl,
      roi_pct:starting?pnl/starting*100:0,max_drawdown:maxDd,ending_balance:equity,
      skipped
    };
  });
}

function goplusMissing(go,goEval){
  if(!go?.ok)return true;
  return !goEval||goEval.reason==='GOPLUS_EMPTY';
}

export async function checkTokenSafety(mint,fetcher){
  const rug=await fetchJson(fetcher,'https://api.rugcheck.xyz/v1/tokens/'+encodeURIComponent(mint)+'/report/summary',4000);
  const go=await fetchJson(fetcher,'https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses='+encodeURIComponent(mint),4000);
  const rugEval=rug.ok?evaluateRugcheck(rug.data):null;
  const goEval=go.ok?evaluateGoplus(go.data,mint):null;
  if(rugEval&&!rugEval.ok)return {ok:false,reason:rugEval.reason,timeout:false};
  if(goEval&&!goEval.ok&&goEval.reason!=='GOPLUS_EMPTY')return {ok:false,reason:goEval.reason,timeout:false};
  if(rugEval?.ok&&goEval?.ok)return {ok:true,reason:rugEval.reason,timeout:false,fallback:false};
  if(rugEval?.ok&&goplusMissing(go,goEval)){
    const strict=evaluateRugcheck(rug.data,{strict:true});
    if(!strict.ok)return {ok:false,reason:strict.reason,timeout:false};
    return {ok:true,reason:'RUGCHECK_OK',timeout:false,fallback:true,note:GOPLUS_FALLBACK_NOTE};
  }
  if(goEval?.ok)return {ok:true,reason:goEval.reason,timeout:false,fallback:false};
  const timeout=!!(rug.timeout||go.timeout||(!rug.ok&&!go.ok));
  return {ok:false,reason:timeout?'SAFETY_TIMEOUT':'SAFETY_UNAVAILABLE',timeout:true};
}

async function recordRejection(db,mint,symbol,reason,now,score,note){
  const recent=await db.prepare('SELECT id FROM fomo_paper_rejections WHERE mint=? AND reason=? AND checked_at_ms>=? LIMIT 1').bind(mint,reason,now-REJECT_TTL_MS).first();
  if(recent)return false;
  await db.prepare('INSERT INTO fomo_paper_rejections (mint,symbol,reason,checked_at_ms,safety_score,safety_note) VALUES (?,?,?,?,?,?)').bind(mint,symbol,reason,now,finite(score),note??reason).run();
  const rows=(await db.prepare('SELECT id FROM fomo_paper_rejections ORDER BY checked_at_ms DESC, id DESC').all()).results||[];
  for(const row of rows.slice(25))await db.prepare('DELETE FROM fomo_paper_rejections WHERE id=?').bind(row.id).run();
  return true;
}

async function quoteEntry(candidate,fetcher){
  const raw=ENTRY_USD*10**USDC_DECIMALS;
  const jup=await jupiterQuote(USDC,candidate.mint,raw,fetcher);
  const pair=await dexPair(candidate.mint,candidate.pair_address,fetcher);
  const decimals=decimalsOf(pair,candidate.mint)??6;
  const young=Number.isFinite(candidate.created_at_ms)?(Date.now()-candidate.created_at_ms)<REENTRY_MS:Number.isFinite(Date.parse(pair?.pairCreatedAt))?(Date.now()-Date.parse(pair.pairCreatedAt))<REENTRY_MS:true;
  const extraBps=young?50:0;
  if(jup){
    const tokensRaw=jup.outAmount*(1-extraBps/10000);
    const tokens=tokensRaw/10**decimals;
    if(!(tokens>0))return null;
    const fee=ENTRY_USD*(extraBps/10000);
    return {tokens,entry_price:(ENTRY_USD-fee)/tokens,entry_fee_usd:fee,quote_source:'jupiter',liquidity:finite(pair?.liquidity?.usd)??candidate.liquidity,pair_address:pair?.pairAddress||candidate.pair_address,decimals};
  }
  const price=finite(pair?.priceUsd);
  if(!(price>0))return null;
  const feeRate=0.005+(extraBps/10000);
  const slipped=price*1.02;
  const spend=ENTRY_USD*(1-feeRate);
  const tokens=spend/slipped;
  if(!(tokens>0))return null;
  return {tokens,entry_price:slipped,entry_fee_usd:ENTRY_USD*feeRate,quote_source:'dexscreener',liquidity:finite(pair?.liquidity?.usd)??candidate.liquidity,pair_address:pair?.pairAddress||candidate.pair_address,decimals};
}

async function quoteExit(position,fetcher){
  const pair=await dexPair(position.mint,position.pair_address,fetcher);
  const decimals=decimalsOf(pair,position.mint)??6;
  const raw=Math.max(1,Math.floor(Number(position.tokens)*10**decimals));
  const jup=await jupiterQuote(position.mint,USDC,raw,fetcher);
  const liquidity=finite(pair?.liquidity?.usd);
  if(jup){
    const usd=jup.outUsd??(jup.outAmount/10**USDC_DECIMALS);
    const price=position.tokens>0?usd/position.tokens:null;
    return {usd,price,fee:0,source:'jupiter',liquidity};
  }
  const price=finite(pair?.priceUsd);
  if(!(price>0)||!(position.tokens>0))return {usd:null,price:null,fee:null,source:null,liquidity};
  const gross=position.tokens*price;
  const fee=gross*0.005;
  const usd=gross*(1-0.005)*(1-0.02);
  return {usd,price:usd/position.tokens,fee,source:'dexscreener',liquidity};
}

function applyExitCosts(usd,tokensUsd,liquidity){
  const gross=Math.max(0,finite(usd)??0);
  const slip=fomoSlippageRate(tokensUsd??gross,liquidity);
  const slipped=gross*(1-slip);
  const proceeds=Math.max(0,slipped-PRIORITY_FEE);
  return {usd:proceeds,slippage_usd:gross-slipped+PRIORITY_FEE,fee:(finite(usd)??0)-proceeds};
}

async function closePosition(db,account,position,exit,reason,now){
  const proceeds=Math.max(0,finite(exit?.usd)??0);
  const partial=finite(position.partial_proceeds)??0;
  const pnl=partial+proceeds-position.entry_usd;
  const slip=(finite(position.slippage_usd)??0)+(finite(exit?.slippage_usd)??0);
  await db.prepare(`UPDATE fomo_paper_positions SET status='CLOSED', current_price=?, exit_price=?, exit_fee_usd=?, pnl_usd=?, exit_reason=?, quote_source=COALESCE(?,quote_source), closed_at_ms=?, slippage_usd=?, peak_price=COALESCE(?,peak_price)
    WHERE id=? AND status='OPEN'`).bind(finite(exit?.price),finite(exit?.price),finite(exit?.fee)??0,pnl,reason,exit?.source??null,now,slip,finite(position.peak_price),position.id).run();
  const cash=account.cash+proceeds;
  await writeCash(db,cash,now);
  account.cash=cash;
  return {pnl,reason,symbol:position.symbol,usd:position.entry_usd};
}

function fomoReasonLabel(reason){
  const raw=String(reason||'').trim();
  const key=raw.toLowerCase();
  if(key==='take_profit_partial'||key==='take_profit'||key==='take_profit_full')return 'TAKE_PROFIT';
  if(key==='trailing_stop'||key==='trail')return 'TRAIL';
  if(key==='stop_loss')return 'STOP_LOSS';
  if(key==='max_hold')return 'MAX_HOLD';
  if(key==='no_liquidity'||key==='liquidity_drop')return 'NO_LIQUIDITY';
  if(key==='breakeven')return 'BREAKEVEN';
  return (raw.replace(/[^A-Za-z0-9_]/g,'_').toUpperCase()||'CLOSED').slice(0,32);
}

async function updateOpenPositions(db,account,fetcher,now){
  const {results}=await db.prepare(`SELECT * FROM fomo_paper_positions WHERE status='OPEN' ORDER BY opened_at_ms ASC`).all();
  let marked=0, closed=0;
  const events=[];
  async function noteClose(closedRow){
    const open=await openCount(db);
    events.push({
      type:'fomo_close',
      symbol:closedRow?.symbol||'?',
      reason:fomoReasonLabel(closedRow?.reason),
      pnl:finite(closedRow?.pnl)??0,
      usd:finite(closedRow?.usd),
      open
    });
  }
  for(const position of results||[]){
    const quote=await quoteExit(position,fetcher);
    const price=finite(quote.price);
    const peak=Math.max(finite(position.peak_price)??finite(position.entry_price)??0,price??0);
    if(price!==null){
      const same=finite(position.current_price)===price&&finite(position.peak_price)===peak;
      if(!same){
        await db.prepare('UPDATE fomo_paper_positions SET current_price=?, peak_price=? WHERE id=? AND status=\'OPEN\'').bind(price,peak,position.id).run();
        marked++;
      }
      position.peak_price=peak;
      position.current_price=price;
    }
    const decision=evaluateFomoExit({
      entry_price:position.entry_price,peak_price:peak,current_price:price??position.current_price,
      entry_liquidity:position.entry_liquidity,live_liquidity:quote.liquidity,
      opened_at_ms:position.opened_at_ms,now,partial_exit_done:Number(position.partial_exit_done)===1
    });
    if(!decision.reason)continue;
    if(decision.reason==='NO_LIQUIDITY'){
      await noteClose(await closePosition(db,account,position,{usd:0,price:0,fee:0,source:quote.source||'none',slippage_usd:0},'NO_LIQUIDITY',now));
      closed++;
      continue;
    }
    if(decision.partial){
      const halfTokens=(finite(position.tokens)??0)/2;
      const rawUsd=Number.isFinite(quote.usd)?quote.usd/2:null;
      if(rawUsd===null)continue;
      const costed=applyExitCosts(rawUsd,(finite(position.entry_usd)??ENTRY_USD)/2,quote.liquidity);
      const remainTokens=(finite(position.tokens)??0)-halfTokens;
      const slip=(finite(position.slippage_usd)??0)+costed.slippage_usd;
      const partial=(finite(position.partial_proceeds)??0)+costed.usd;
      await db.prepare(`UPDATE fomo_paper_positions SET tokens=?, current_price=?, peak_price=?, partial_exit_done=1, partial_proceeds=?, slippage_usd=?, exit_fee_usd=?
        WHERE id=? AND status='OPEN'`).bind(remainTokens,price,peak,partial,slip,costed.fee,position.id).run();
      account.cash+=costed.usd;
      await writeCash(db,account.cash,now);
      continue;
    }
    if(!Number.isFinite(quote.usd)){
      await noteClose(await closePosition(db,account,position,{usd:0,price:0,fee:0,source:'none'},decision.reason==='MAX_HOLD'?'NO_LIQUIDITY':decision.reason,now));
      closed++;
      continue;
    }
    const costed=applyExitCosts(quote.usd,finite(position.entry_usd)??ENTRY_USD,quote.liquidity);
    await noteClose(await closePosition(db,account,{...position,peak_price:peak}, {usd:costed.usd,price:quote.price,fee:costed.fee,source:quote.source,slippage_usd:costed.slippage_usd}, decision.reason, now));
    closed++;
  }
  return {marked,closed,events};
}

async function recentlyTraded(db,mint,now){
  const row=await db.prepare('SELECT id FROM fomo_paper_positions WHERE mint=? AND opened_at_ms>=? LIMIT 1').bind(mint,now-REENTRY_MS).first();
  return !!row;
}

async function openCount(db){
  const row=await db.prepare(`SELECT COUNT(*) AS n FROM fomo_paper_positions WHERE status='OPEN'`).first();
  return Number(row?.n)||0;
}

async function openNewPositions(db,account,env,fetcher,now){
  if(account.enabled===0)return {opened:0,skipped:1,events:[]};
  if(account.cash<ENTRY_USD+PRIORITY_FEE)return {opened:0,skipped:1,events:[]};
  const closed=(await db.prepare(`SELECT pnl_usd, closed_at_ms FROM fomo_paper_positions WHERE status='CLOSED'`).all()).results||[];
  const openRows=(await db.prepare(`SELECT current_price, tokens, entry_usd FROM fomo_paper_positions WHERE status='OPEN'`).all()).results||[];
  const marked=openRows.reduce((sum,row)=>{
    const px=finite(row.current_price), tok=finite(row.tokens);
    return sum+(px!==null&&tok!==null?px*tok:finite(row.entry_usd)||0);
  },0);
  const guards=evaluateFomoGuardrails({enabled:account.enabled,starting:account.starting_balance,equity:account.cash+marked,closed,now});
  if(guards.blocked_reason)return {opened:0,skipped:1,events:[]};
  let open=await openCount(db);
  if(open>=MAX_OPEN)return {opened:0,skipped:1,events:[]};
  const candidates=await loadCandidates(env,fetcher);
  let opened=0, skipped=0, scanned=0;
  const events=[];
  for(const candidate of candidates){
    if(open>=MAX_OPEN||account.cash<ENTRY_USD+PRIORITY_FEE)break;
    if(scanned>=SCAN_LIMIT)break;
    scanned++;
    if(!mintOk.test(candidate.mint)){skipped++;continue;}
    if(await recentlyTraded(db,candidate.mint,now)){skipped++;continue;}
    if(Number.isFinite(candidate.liquidity)&&candidate.liquidity<MIN_LIQ){
      await recordRejection(db,candidate.mint,candidate.symbol,'LOW_LIQUIDITY',now,0,'LOW_LIQUIDITY');
      skipped++;
      continue;
    }
    const safety=await checkTokenSafety(candidate.mint,fetcher);
    if(!safety.ok){
      await recordRejection(db,candidate.mint,candidate.symbol,safety.reason,now,0,safety.reason);
      skipped++;
      continue;
    }
    const pair=await dexPair(candidate.mint,candidate.pair_address,fetcher);
    const rug=await fetchRugSummary(candidate.mint,fetcher);
    const fallback=safety.fallback===true;
    const minLiq=fallback?GOPLUS_FALLBACK_MIN_LIQ:MIN_LIQ;
    const liveLiq=finite(pair?.liquidity?.usd)??candidate.liquidity;
    if(fallback&&Number.isFinite(liveLiq)&&liveLiq<minLiq){
      await recordRejection(db,candidate.mint,candidate.symbol,'LOW_LIQUIDITY',now,0,'LOW_LIQUIDITY');
      skipped++;
      continue;
    }
    const scored=scoreCandidate({
      liquidity:liveLiq,
      pair,created_at_ms:candidate.created_at_ms,rug,now,
      threshold:fallback?GOPLUS_FALLBACK_SAFETY:SAFETY_MIN,
      minLiq,requireLpLocked:fallback,requireRug:fallback
    });
    if(scored.reject){
      await recordRejection(db,candidate.mint,candidate.symbol,scored.reason,now,scored.score,scored.note);
      skipped++;
      continue;
    }
    const fill=await quoteEntry(candidate,fetcher);
    if(!fill){
      await recordRejection(db,candidate.mint,candidate.symbol,'NO_QUOTE',now,scored.score,scored.note);
      skipped++;
      continue;
    }
    if(Number.isFinite(fill.liquidity)&&fill.liquidity<(safety.fallback===true?GOPLUS_FALLBACK_MIN_LIQ:MIN_LIQ)){
      await recordRejection(db,candidate.mint,candidate.symbol,'LOW_LIQUIDITY',now,scored.score,'LOW_LIQUIDITY');
      skipped++;
      continue;
    }
    const slipRate=fomoSlippageRate(ENTRY_USD,fill.liquidity);
    const tokens=fill.tokens*(1-slipRate);
    if(!(tokens>0)){
      await recordRejection(db,candidate.mint,candidate.symbol,'NO_QUOTE',now,scored.score,scored.note);
      skipped++;
      continue;
    }
    const slipUsd=ENTRY_USD*slipRate+PRIORITY_FEE;
    const entryPrice=ENTRY_USD/tokens;
    await db.prepare(`INSERT INTO fomo_paper_positions
      (mint,symbol,pair_address,status,entry_usd,entry_price,tokens,entry_fee_usd,current_price,safety_note,quote_source,opened_at_ms,peak_price,entry_liquidity,partial_exit_done,safety_score,slippage_usd,partial_proceeds)
      VALUES (?,?,?,'OPEN',?,?,?,?,?,?,?,?,?,?,0,?,?,0)`).bind(
        candidate.mint,candidate.symbol,fill.pair_address||candidate.pair_address,ENTRY_USD,entryPrice,tokens,fill.entry_fee_usd+PRIORITY_FEE,entryPrice,safety.fallback===true?(GOPLUS_FALLBACK_NOTE+(scored.note&&scored.note!=='ok'?'; '+scored.note:'')):(scored.note||safety.reason),fill.quote_source,now,
        entryPrice,finite(fill.liquidity),scored.score,slipUsd
      ).run();
    account.cash-=ENTRY_USD+PRIORITY_FEE;
    await writeCash(db,account.cash,now);
    open++;
    opened++;
    events.push({type:'fomo_open',symbol:candidate.symbol,usd:ENTRY_USD,open});
  }
  return {opened,skipped,events};
}

function positionPayload(row){
  const entry=finite(row.entry_usd);
  const current=finite(row.current_price);
  const tokens=finite(row.tokens);
  const mark=Number.isFinite(current)&&Number.isFinite(tokens)?current*tokens:null;
  const unrealized=row.status==='OPEN'&&mark!==null&&entry? (mark-entry)/entry : null;
  return {
    id:row.id,mint:row.mint,symbol:row.symbol,pair_address:row.pair_address,status:row.status,
    entry_usd:entry,entry_price:finite(row.entry_price),tokens,entry_fee_usd:finite(row.entry_fee_usd),
    current_price:current,exit_price:finite(row.exit_price),exit_fee_usd:finite(row.exit_fee_usd),
    pnl_usd:finite(row.pnl_usd),exit_reason:row.exit_reason,safety_note:row.safety_note,quote_source:row.quote_source,
    opened_at_ms:finite(row.opened_at_ms),closed_at_ms:finite(row.closed_at_ms),
    unrealized_pct:unrealized,mark_usd:mark,
    peak_price:finite(row.peak_price),entry_liquidity:finite(row.entry_liquidity),
    partial_exit_done:Number(row.partial_exit_done)===1,safety_score:finite(row.safety_score),
    slippage_usd:finite(row.slippage_usd),partial_proceeds:finite(row.partial_proceeds)??0
  };
}

async function readBackgroundSafe(db){
  const empty={last_run_ms:null,ok:null,oracle:null,fomo:null,discord_configured:false};
  try{
    const row=await db.prepare('SELECT last_run_ms, summary FROM atlas_background_run WHERE id=1').first();
    if(!row)return empty;
    let summary={};
    try{summary=JSON.parse(row.summary||'{}');}catch{}
    if(!summary||typeof summary!=='object'||Array.isArray(summary))summary={};
    return {
      last_run_ms:finite(row.last_run_ms),
      ok:summary.ok===true?true:summary.ok===false?false:null,
      oracle:summary.oracle&&typeof summary.oracle==='object'?summary.oracle:null,
      fomo:summary.fomo&&typeof summary.fomo==='object'?summary.fomo:null,
      discord_configured:summary.discord_configured===true
    };
  }catch{return empty;}
}

export async function readFomoPaper(db){
  const emptyBrain={guardrails:evaluateFomoGuardrails({enabled:true,starting:START,equity:START,closed:[]}),avg_safety_score:null,arena:replayFomoArena([],[],START),status:'ACTIVE',blocked_reason:null};
  const empty={starting_balance:START,cash:START,equity:START,total_pnl:0,open_positions:[],closed_trades:[],rejections:[],enabled:true,brain:emptyBrain,background:{last_run_ms:null,ok:null,oracle:null,fomo:null,discord_configured:false}};
  try{
    if(!await ensureFomoPaperTables(db))return empty;
    const account=await readAccount(db);
    const open=(await db.prepare(`SELECT * FROM fomo_paper_positions WHERE status='OPEN' ORDER BY opened_at_ms DESC`).all()).results||[];
    const closed=(await db.prepare(`SELECT * FROM fomo_paper_positions WHERE status='CLOSED' ORDER BY closed_at_ms DESC, id DESC LIMIT 12`).all()).results||[];
    const closedAll=(await db.prepare(`SELECT * FROM fomo_paper_positions WHERE status='CLOSED' ORDER BY closed_at_ms ASC, id ASC`).all()).results||[];
    const rejections=(await db.prepare(`SELECT mint,symbol,reason,checked_at_ms,safety_score,safety_note FROM fomo_paper_rejections ORDER BY checked_at_ms DESC, id DESC LIMIT 25`).all()).results||[];
    const openPayload=open.map(positionPayload);
    const marked=openPayload.reduce((sum,row)=>sum+(Number.isFinite(row.mark_usd)?row.mark_usd:row.entry_usd||0),0);
    const equity=account.cash+marked;
    const scores=[...open,...closedAll].map(row=>finite(row.safety_score)).filter(v=>v!==null);
    const avgSafety=scores.length?scores.reduce((a,b)=>a+b,0)/scores.length:null;
    const guardrails=evaluateFomoGuardrails({enabled:account.enabled,starting:account.starting_balance,equity,closed:closedAll});
    return {
      starting_balance:account.starting_balance,
      cash:account.cash,
      equity,
      total_pnl:equity-account.starting_balance,
      open_positions:openPayload,
      closed_trades:closed.map(positionPayload),
      rejections,
      enabled:account.enabled!==0,
      account:{
        starting_balance:account.starting_balance,
        cash:account.cash,
        enabled:account.enabled!==0
      },
      brain:{
        guardrails,
        avg_safety_score:avgSafety,
        arena:replayFomoArena(closedAll,rejections,account.starting_balance),
        status:guardrails.status,
        blocked_reason:guardrails.blocked_reason
      },
      background:await readBackgroundSafe(db)
    };
  }catch{return empty;}
}

export async function resetFomoPaper(db,now=Date.now(),starting){
  if(!await ensureFomoPaperTables(db))return readFomoPaper(db);
  const start=clampFomoStart(starting??START);
  await db.prepare('DELETE FROM fomo_paper_positions').run();
  await db.prepare('DELETE FROM fomo_paper_rejections').run();
  await db.prepare('INSERT INTO fomo_paper_account (id,starting_balance,cash,updated_at_ms,enabled) VALUES (1,?,?,?,1) ON CONFLICT(id) DO UPDATE SET starting_balance=excluded.starting_balance, cash=excluded.cash, updated_at_ms=excluded.updated_at_ms').bind(start,start,now).run();
  return readFomoPaper(db);
}

function parseEnabledInput(value){
  if(value===true||value===1||value==='1')return 1;
  if(value===false||value===0||value==='0')return 0;
  return null;
}

export async function updateFomoPaperConfig(db,input={}){
  if(!await ensureFomoPaperTables(db))return {ok:false,error:'FOMO paper account unavailable'};
  if(!Object.hasOwn(input,'enabled'))return {ok:true,paper:await readFomoPaper(db)};
  const enabled=parseEnabledInput(input.enabled);
  if(enabled===null)return {ok:false,error:'enabled must be a boolean'};
  await db.prepare('UPDATE fomo_paper_account SET enabled=?, updated_at_ms=? WHERE id=1').bind(enabled,Date.now()).run();
  return {ok:true,paper:await readFomoPaper(db)};
}

export async function stepFomoPaper(db,env={},fetcher=fetch,now=Date.now()){
  const summary={ok:false,opened:0,closed:0,marked:0,skipped:0,errors:0,enabled:true,events:[]};
  try{
    if(!await ensureFomoPaperTables(db)){
      summary.errors=1;
      return summary;
    }
    const account=await readAccount(db);
    summary.enabled=account.enabled!==0;
    const marks=await updateOpenPositions(db,account,fetcher,now);
    summary.marked=Number(marks?.marked)||0;
    summary.closed=Number(marks?.closed)||0;
    if(Array.isArray(marks?.events))summary.events.push(...marks.events);
    if(account.enabled!==0){
      const opened=await openNewPositions(db,account,env,fetcher,now);
      summary.opened=Number(opened?.opened)||0;
      summary.skipped=Number(opened?.skipped)||0;
      if(Array.isArray(opened?.events))summary.events.push(...opened.events);
    }else summary.skipped=1;
    summary.ok=true;
    return summary;
  }catch(err){
    summary.errors=1;
    console.error('fomo-paper-step',String(err?.message||err).slice(0,160));
    return summary;
  }
}

export async function serveFomoPaper(request,env,headers){
  const json=(data,status=200)=>Response.json(data,{status,headers:{...headers,'Cache-Control':'private, no-store'}});
  if(!['GET','HEAD'].includes(request.method))return json({error:'Method not allowed'},405);
  const body=await readFomoPaper(env?.DB);
  if(request.method==='HEAD')return new Response(null,{status:200,headers:{...headers,'Content-Type':'application/json; charset=utf-8','Cache-Control':'private, no-store'}});
  return json(body);
}

async function readJsonBody(request){
  if(!request.body)return {};
  try{
    const raw=await request.text();
    if(!raw)return {};
    const data=JSON.parse(raw);
    return data&&typeof data==='object'&&!Array.isArray(data)?data:{};
  }catch{return {};}
}

export async function serveFomoPaperReset(request,env,headers,originOkay){
  const json=(data,status=200)=>Response.json(data,{status,headers:{...headers,'Cache-Control':'private, no-store'}});
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!originOkay)return json({error:'Invalid origin'},403);
  const body=await readJsonBody(request);
  const paper=await resetFomoPaper(env?.DB,Date.now(),body.starting_balance);
  return json({ok:true,paper});
}

export async function serveFomoPaperConfig(request,env,headers,originOkay){
  const json=(data,status=200)=>Response.json(data,{status,headers:{...headers,'Cache-Control':'private, no-store'}});
  if(request.method!=='POST')return json({error:'Method not allowed'},405);
  if(!originOkay)return json({error:'Invalid origin'},403);
  const body=await readJsonBody(request);
  const result=await updateFomoPaperConfig(env?.DB,body);
  if(!result.ok)return json({error:result.error},400);
  return json({ok:true,paper:result.paper});
}
