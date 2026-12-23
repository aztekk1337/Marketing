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

const START=500;
const START_MIN=50;
const START_MAX=100000;
const ENTRY_USD=25;
const MAX_OPEN=3;
const STOP=-0.12;
const TAKE=0.25;
const MAX_HOLD_MS=6*60*60*1000;
const REENTRY_MS=24*60*60*1000;
const MIN_LIQ=10000;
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
  await db.prepare(REJECT_SQL).run();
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

export function evaluateRugcheck(data){
  if(!data||typeof data!=='object')return {ok:false,reason:'RUGCHECK_EMPTY'};
  if(authorityOn(data.freezeAuthority??data.freeze_authority??data.token?.freezeAuthority))return {ok:false,reason:'FREEZE_AUTHORITY'};
  if(authorityOn(data.mintAuthority??data.mint_authority??data.token?.mintAuthority))return {ok:false,reason:'MINT_AUTHORITY'};
  const risks=Array.isArray(data.risks)?data.risks:[];
  for(const risk of risks){
    const level=String(risk?.level??'').toLowerCase();
    if(level==='danger'||level==='critical'||dangerText(risk?.name)||dangerText(risk?.description))
      return {ok:false,reason:short(risk?.name,60)||'RUGCHECK_DANGER'};
  }
  const normalised=finite(data.score_normalised);
  const raw=finite(data.score);
  if(normalised!==null&&normalised>50)return {ok:false,reason:'RUGCHECK_SCORE'};
  if(normalised===null&&raw!==null&&raw>1000)return {ok:false,reason:'RUGCHECK_SCORE'};
  if(data.rugged===true)return {ok:false,reason:'RUGGED'};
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

export async function checkTokenSafety(mint,fetcher){
  const rug=await fetchJson(fetcher,'https://api.rugcheck.xyz/v1/tokens/'+encodeURIComponent(mint)+'/report/summary',4000);
  const go=await fetchJson(fetcher,'https://api.gopluslabs.io/api/v1/solana/token_security?contract_addresses='+encodeURIComponent(mint),4000);
  const rugEval=rug.ok?evaluateRugcheck(rug.data):null;
  const goEval=go.ok?evaluateGoplus(go.data,mint):null;
  if(rugEval&&!rugEval.ok)return {ok:false,reason:rugEval.reason,timeout:false};
  if(goEval&&!goEval.ok)return {ok:false,reason:goEval.reason,timeout:false};
  if(rugEval?.ok||goEval?.ok)return {ok:true,reason:(rugEval?.ok?rugEval.reason:goEval.reason),timeout:false};
  const timeout=!!(rug.timeout||go.timeout||(!rug.ok&&!go.ok));
  return {ok:false,reason:timeout?'SAFETY_TIMEOUT':'SAFETY_UNAVAILABLE',timeout:true};
}

async function recordRejection(db,mint,symbol,reason,now){
  await db.prepare('INSERT INTO fomo_paper_rejections (mint,symbol,reason,checked_at_ms) VALUES (?,?,?,?)').bind(mint,symbol,reason,now).run();
  const rows=(await db.prepare('SELECT id FROM fomo_paper_rejections ORDER BY checked_at_ms DESC, id DESC').all()).results||[];
  for(const row of rows.slice(25))await db.prepare('DELETE FROM fomo_paper_rejections WHERE id=?').bind(row.id).run();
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

async function closePosition(db,account,position,exit,reason,now){
  const proceeds=Math.max(0,finite(exit?.usd)??0);
  const pnl=proceeds-position.entry_usd;
  await db.prepare(`UPDATE fomo_paper_positions SET status='CLOSED', current_price=?, exit_price=?, exit_fee_usd=?, pnl_usd=?, exit_reason=?, quote_source=COALESCE(?,quote_source), closed_at_ms=?
    WHERE id=? AND status='OPEN'`).bind(finite(exit?.price),finite(exit?.price),finite(exit?.fee)??0,pnl,reason,exit?.source??null,now,position.id).run();
  const cash=account.cash+proceeds;
  await writeCash(db,cash,now);
  account.cash=cash;
}

async function updateOpenPositions(db,account,fetcher,now){
  const {results}=await db.prepare(`SELECT * FROM fomo_paper_positions WHERE status='OPEN' ORDER BY opened_at_ms ASC`).all();
  for(const position of results||[]){
    const quote=await quoteExit(position,fetcher);
    if(Number.isFinite(quote.liquidity)&&quote.liquidity<MIN_LIQ){
      await closePosition(db,account,position,{usd:0,price:0,fee:0,source:quote.source||'none'},'NO_LIQUIDITY',now);
      continue;
    }
    if(Number.isFinite(quote.price)){
      await db.prepare('UPDATE fomo_paper_positions SET current_price=? WHERE id=? AND status=\'OPEN\'').bind(quote.price,position.id).run();
    }
    const mark=Number.isFinite(quote.usd)?quote.usd:null;
    const change=mark!==null&&position.entry_usd>0?(mark-position.entry_usd)/position.entry_usd:null;
    const held=now-position.opened_at_ms;
    let reason=null;
    if(change!==null&&change<=STOP)reason='STOP_LOSS';
    else if(change!==null&&change>=TAKE)reason='TAKE_PROFIT';
    else if(held>=MAX_HOLD_MS)reason='MAX_HOLD';
    if(!reason)continue;
    if(mark===null){
      await closePosition(db,account,position,{usd:0,price:0,fee:0,source:'none'},reason==='MAX_HOLD'?'NO_LIQUIDITY':reason,now);
      continue;
    }
    await closePosition(db,account,position,quote,reason,now);
  }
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
  if(account.enabled===0)return;
  if(account.cash<ENTRY_USD)return;
  let open=await openCount(db);
  if(open>=MAX_OPEN)return;
  const candidates=await loadCandidates(env,fetcher);
  for(const candidate of candidates){
    if(open>=MAX_OPEN||account.cash<ENTRY_USD)break;
    if(!mintOk.test(candidate.mint))continue;
    if(await recentlyTraded(db,candidate.mint,now))continue;
    if(Number.isFinite(candidate.liquidity)&&candidate.liquidity<MIN_LIQ){
      await recordRejection(db,candidate.mint,candidate.symbol,'LOW_LIQUIDITY',now);
      continue;
    }
    const safety=await checkTokenSafety(candidate.mint,fetcher);
    if(!safety.ok){
      await recordRejection(db,candidate.mint,candidate.symbol,safety.reason,now);
      continue;
    }
    const fill=await quoteEntry(candidate,fetcher);
    if(!fill){
      await recordRejection(db,candidate.mint,candidate.symbol,'NO_QUOTE',now);
      continue;
    }
    if(Number.isFinite(fill.liquidity)&&fill.liquidity<MIN_LIQ){
      await recordRejection(db,candidate.mint,candidate.symbol,'LOW_LIQUIDITY',now);
      continue;
    }
    await db.prepare(`INSERT INTO fomo_paper_positions
      (mint,symbol,pair_address,status,entry_usd,entry_price,tokens,entry_fee_usd,current_price,safety_note,quote_source,opened_at_ms)
      VALUES (?,?,?,'OPEN',?,?,?,?,?,?,?,?)`).bind(
        candidate.mint,candidate.symbol,fill.pair_address||candidate.pair_address,ENTRY_USD,fill.entry_price,fill.tokens,fill.entry_fee_usd,fill.entry_price,safety.reason,fill.quote_source,now
      ).run();
    account.cash-=ENTRY_USD;
    await writeCash(db,account.cash,now);
    open++;
  }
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
    unrealized_pct:unrealized,mark_usd:mark
  };
}

export async function readFomoPaper(db){
  const empty={starting_balance:START,cash:START,equity:START,total_pnl:0,open_positions:[],closed_trades:[],rejections:[],enabled:true};
  try{
    if(!await ensureFomoPaperTables(db))return empty;
    const account=await readAccount(db);
    const open=(await db.prepare(`SELECT * FROM fomo_paper_positions WHERE status='OPEN' ORDER BY opened_at_ms DESC`).all()).results||[];
    const closed=(await db.prepare(`SELECT * FROM fomo_paper_positions WHERE status='CLOSED' ORDER BY closed_at_ms DESC, id DESC LIMIT 12`).all()).results||[];
    const rejections=(await db.prepare(`SELECT mint,symbol,reason,checked_at_ms FROM fomo_paper_rejections ORDER BY checked_at_ms DESC, id DESC LIMIT 25`).all()).results||[];
    const openPayload=open.map(positionPayload);
    const marked=openPayload.reduce((sum,row)=>sum+(Number.isFinite(row.mark_usd)?row.mark_usd:row.entry_usd||0),0);
    const equity=account.cash+marked;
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
      }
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
  try{
    if(!await ensureFomoPaperTables(db))return 0;
    const account=await readAccount(db);
    await updateOpenPositions(db,account,fetcher,now);
    if(account.enabled!==0)await openNewPositions(db,account,env,fetcher,now);
    return 1;
  }catch{return 0;}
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
