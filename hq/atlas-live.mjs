import { recordCycle } from './atlas-scoreboard.mjs';
const fields = new Set(['BTC','ETH','SOL','XRP']);
const maxBytes = 100_000;
export function atlasHost(env){
  const key=typeof env.ATLAS_HQ_SERVICE_TOKEN==="string"?env.ATLAS_HQ_SERVICE_TOKEN.trim():null;
  if(typeof key!=='string'||key.length<32||key.length>256||!/^[\x21-\x7e]+$/.test(key))return null;
  try{
    const url=new URL(String(env.ATLAS_HQ_BACKEND_ORIGIN??"").trim());
    if(url.protocol!=='https:'||!/^[-a-z\d]+\.onrender\.com$/i.test(url.hostname)||
       url.port||url.username||url.password||url.pathname!=='/'||url.search||url.hash)return null;
    return {origin:url.origin,key};
  }catch{return null;}
}
const leviExchanges=new Set(['Kalshi','Coinbase','Kraken']);
export function sanitizeLeviathan(shadow,now){
 if(shadow?.mode!=='shadow'||shadow.forecast_weight!==0||!Array.isArray(shadow.sources))return null;
 const names=new Set();
 const sources=[];
 for(const r of shadow.sources.slice(0,3)){
  if(!leviExchanges.has(r?.exchange)||names.has(r.exchange))continue;
  names.add(r.exchange);
  const left=Math.min(finite(r.valid_for_ms)??0,3000-(now-r.source_ms));
  if(r.status!=='fresh'||!fresh(r.source_ms)||r.source_ms>now||!(left>0)){
   sources.push({exchange:r.exchange,status:'waiting',valid_for_ms:0});continue;
  }
  const five=r.windows?.['5'];
  const identity=['Possible seller absorption','Possible buyer absorption'];
  sources.push({exchange:r.exchange,status:'fresh',source_ms:r.source_ms,valid_for_ms:left,
   unit:r.exchange==='Kalshi'?'contracts':'USD notional',
   delta:finite(five?.delta),buy:finite(five?.buy),sell:finite(five?.sell),large_count:finite(r.large_count),
   absorption:identity.includes(r.absorption)?r.absorption:null,exhaustion:short(r.exhaustion,80),divergence:r.divergence===true});
 }
 return {mode:'shadow',forecast_weight:0,sources};
}
function fresh(value){return typeof value==='number'&&Number.isFinite(value);}
const unit=v=>finite(v)===null||v<0||v>1?null:v;
const signedUnit=v=>finite(v)===null||v<-1||v>1?null:v;
export function kalshiFee(price){
  if(!Number.isFinite(price)||price<=0||price>=1)return null;
  return Math.ceil(0.07*price*(1-price)*100)/100;
}
export function kalshiNetEv(fair,ask){
  const fee=kalshiFee(ask);
  if(fee===null||!Number.isFinite(fair)||fair<0||fair>1)return null;
  return fair-ask-fee;
}
export function cappedQuarterKelly(fair,ask){
  const fee=kalshiFee(ask);
  if(fee===null||!Number.isFinite(fair)||fair<0||fair>1)return null;
  const cost=ask+fee;
  if(!(cost>0&&cost<1))return 0;
  const edge=fair-cost;
  if(!(edge>0))return 0;
  return Math.min(0.05,(edge/(1-cost))/4);
}
function firstObject(...values){
  for(const value of values)if(value&&typeof value==='object'&&!Array.isArray(value))return value;
  return null;
}
function sanitizePreReversal(raw){
  if(!raw||typeof raw!=='object')return null;
  const score=unit(raw.score), signed=signedUnit(raw.signed);
  const target=['YES','NO'].includes(raw.target_side)?raw.target_side:null;
  const early=raw.early_warning===true;
  const components=Number.isInteger(raw.components)&&raw.components>=0&&raw.components<=16?raw.components:null;
  if(score===null&&signed===null&&!early&&target===null)return null;
  return {score,signed,target_side:target,early_warning:early,components,bocpd:unit(raw.bocpd),jump:unit(raw.jump)};
}
function sanitizeBocpd(raw){
  if(!raw||typeof raw!=='object')return null;
  const score=unit(raw.score), changepoint=unit(raw.changepoint_probability), collapse=unit(raw.run_length_collapse);
  if(score===null&&changepoint===null&&collapse===null)return null;
  return {score,changepoint_probability:changepoint,run_length_collapse:collapse,
    map_run_length:Number.isInteger(raw.map_run_length)?raw.map_run_length:null,
    expected_run_length:finite(raw.expected_run_length)};
}
function factorNumber(data,experimental,name,keys){
  const bags=[data?.factors?.measured,experimental?.factors?.measured,data?.reversal?.measured,experimental?.reversal_reading?.measured];
  for(const bag of bags){
    if(!bag||typeof bag!=='object')continue;
    const row=bag[name];
    const value=finite(row?.value)??finite(row);
    if(value!==null)return value;
  }
  for(const key of keys){
    const value=finite(data?.[key])??finite(experimental?.[key]);
    if(value!==null)return value;
  }
  return null;
}
function confirmedReason(value){
  if(typeof value!=='string')return null;
  if(/<\/?[a-z]/i.test(value))return null;
  const cleaned=value.replace(/[^\w\s.,:%+\-\/()¢·<>]/g,'').replace(/\s+/g,' ').trim().slice(0,80);
  return cleaned||null;
}
function sanitizeConfirmed(raw){
  if(!raw||typeof raw!=='object')return null;
  const meta=unit(raw.meta_label), conformal=finite(raw.conformal_nonconformity);
  const aware=raw.reversal_aware===true?true:raw.reversal_aware===false?false:null;
  // Backend confirmed_call uses status "eligible"|"abstain". eligible/confirmed/pass
  // booleans are accepted when a future snapshot sends them directly.
  const status=raw.status==='eligible'||raw.status==='abstain'?raw.status:null;
  const eligible=raw.eligible===true||status==='eligible';
  const confirmed=raw.confirmed===true;
  const pass=raw.pass===true;
  const pick=['YES','NO'].includes(raw.pick)?raw.pick:null;
  const reason=confirmedReason(raw.reason);
  if(meta===null&&conformal===null&&aware===null&&!status&&!eligible&&!confirmed&&!pass&&!pick&&!reason)return null;
  return {meta_label:meta,conformal_nonconformity:conformal!==null&&conformal>=0&&conformal<=4?conformal:null,
    reversal_aware:aware,status,eligible,confirmed,pass,pick,reason};
}
function sanitizeEdge(raw,yesKey,noKey){
  if(finite(raw)!==null)return {net:finite(raw)};
  if(!raw||typeof raw!=='object')return null;
  const yes=finite(raw[yesKey]??raw.yes), no=finite(raw[noKey]??raw.no), net=finite(raw.net??raw.edge??raw.stake);
  const side=['YES','NO'].includes(raw.side)?raw.side:null;
  if(yes===null&&no===null&&net===null)return null;
  return {yes,no,net,side};
}
function sanitizeKelly(raw){
  const edge=sanitizeEdge(raw,'yes','no');
  if(!edge)return null;
  const cap=v=>v===null?null:Math.min(0.05,Math.max(0,v>1?v/100:v));
  return {yes:cap(edge.yes),no:cap(edge.no),net:cap(edge.net),side:edge.side};
}
function radarSources(data,experimental){
  const reversal=firstObject(typeof data?.reversal==='object'?data.reversal:null, experimental?.reversal_reading, experimental?.radar);
  return {
    pre:sanitizePreReversal(firstObject(data?.pre_reversal,experimental?.pre_reversal,reversal?.pre_reversal)),
    bocpd:sanitizeBocpd(firstObject(data?.bocpd,experimental?.bocpd,reversal?.bocpd)),
    early:data?.early_warning===true||experimental?.early_warning===true||reversal?.early_warning===true||reversal?.pre_reversal?.early_warning===true,
    jump:unit(factorNumber(data,experimental,'Jump detection',['jump_share','jump'])),
    lead:finite(factorNumber(data,experimental,'Lead-lag',['lead_lag','leadlag'])),
    confirmed:sanitizeConfirmed(firstObject(data?.confirmed,data?.confirmed_call,experimental?.confirmed,experimental?.gates)),
    ev:sanitizeEdge(data?.ev??experimental?.ev??data?.edge??(finite(data?.ev_yes)!==null||finite(data?.ev_no)!==null?{yes:data.ev_yes,no:data.ev_no}:null),'yes','no'),
    kelly:sanitizeKelly(data?.kelly??experimental?.kelly??(finite(data?.kelly_yes)!==null||finite(data?.kelly_no)!==null?{yes:data.kelly_yes,no:data.kelly_no}:null))
  };
}
const lockedCalls=new Set(['YES','NO','SIT_OUT']);
const advisorActions=new Set(['ENTER_YES','ENTER_NO','WAIT','SIT_OUT']);
const sitOutFlagNames=['chop_box','flat_open','thin_session','wide_spread','low_volume'];
function sanitizeReason(value){
  if(typeof value!=='string')return null;
  if(/<\/?[a-z]/i.test(value))return null;
  const cleaned=value.replace(/[^\w\s.,:%+\-\/()¢·<>]/g,'').replace(/\s+/g,' ').trim().slice(0,80);
  return cleaned||null;
}
function sanitizeSitOutFlags(raw){
  const flags={};
  for(const key of sitOutFlagNames)flags[key]=raw?.[key]===true;
  return flags;
}
function sanitizeMarketFlow(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))
    return {yes_open_mid:null,yes_drift_cents:null,smart_money:null,spread_cents:null,volume:null};
  const drift=finite(raw.yes_drift_cents), spread=finite(raw.spread_cents), volume=finite(raw.volume);
  return {
    yes_open_mid:finite(raw.yes_open_mid),
    yes_drift_cents:drift,
    smart_money:raw.smart_money==='YES'||raw.smart_money==='NO'?raw.smart_money:null,
    spread_cents:spread!==null&&spread>=0?spread:null,
    volume:volume!==null&&volume>=0?volume:null
  };
}
export function sanitizeAdvisor(raw){
  if(!raw||typeof raw!=='object'||Array.isArray(raw))return null;
  if(!lockedCalls.has(raw.locked_call)||!advisorActions.has(raw.action))return null;
  const lockedAt=finite(raw.locked_at_ms);
  const hour=raw.session_utc_hour;
  const reasons=[];
  if(Array.isArray(raw.reasons)){
    for(const item of raw.reasons){
      const text=sanitizeReason(item);
      if(text)reasons.push(text);
      if(reasons.length===4)break;
    }
  }
  return {
    locked_call:raw.locked_call,
    locked_at_ms:lockedAt!==null&&lockedAt>0?lockedAt:null,
    action:raw.action,
    reasons,
    sit_out_flags:sanitizeSitOutFlags(raw.sit_out_flags),
    market_flow:sanitizeMarketFlow(raw.market_flow),
    session_utc_hour:Number.isInteger(hour)&&hour>=0&&hour<=23?hour:null,
    open_move_pct:finite(raw.open_move_pct)
  };
}
const INDEX_FRESH_MS=10000;
const CLOCK_SKEW_MS=2000;
export function sanitizeAtlas(data,asset,now=Date.now()){
  const {index,experimental,market}=data??{};
  if(data?.schema!==1||data.mode!=='live'||data.asset!==asset||!fresh(data.observed_at_ms)||
     data.observed_at_ms>now+CLOCK_SKEW_MS||now-data.observed_at_ms>INDEX_FRESH_MS||!index||
     !Array.isArray(index.series)||market?.asset!==asset||
     typeof market.ticker!=='string'||!/^KX[A-Z0-9-]{4,90}$/.test(market.ticker))return null;
  const target=Number(market.target);
  if(!Number.isFinite(target)||target<=0)return null;
  const series=index.series.slice(-90).filter(p=>fresh(p?.time_ms)&&p.time_ms<=now+CLOCK_SKEW_MS&&fresh(p.value)&&p.value>0)
    .map(({time_ms,value})=>({time_ms,value})).sort((a,b)=>a.time_ms-b.time_ms);
  const live=index.status==='fresh'&&fresh(index.source_ms)&&index.source_ms<=now+CLOCK_SKEW_MS&&now-index.source_ms<=INDEX_FRESH_MS&&
    fresh(index.value)&&index.value>0&&series.at(-1)?.time_ms===index.source_ms&&series.at(-1)?.value===index.value;
  const close=Date.parse(market.close),open=Date.parse(market.open);
  if(!(open<=now&&now<close&&close-open===900000))return null;
  const raw=experimental?.yes;
  const yes=live&&fresh(raw)&&raw>=0&&raw<=1?raw:null;
  const b=data.book,book={};
  const inContract=t=>fresh(t)&&t<=now&&t>=open;
  const quietBook=live&&b&&typeof b==='object'&&(b.time==null||inContract(b.time));
  if(quietBook){
    for(const key of ['yes_bid','no_bid','yes_ask','no_ask'])
      if(fresh(b[key])&&b[key]>=0&&b[key]<=1)book[key]=b[key];
    const age=finite(b.book_age_ms);
    book.book_age_ms=age!==null&&age>=0?age:fresh(b.time)?Math.max(0,now-b.time):null;
    if(fresh(b.volume)&&b.volume>=0&&inContract(b.volume_time))book.volume=b.volume;
    // Quiet books can sit unchanged for >3s while the Kalshi socket stays up.
    book.ttl=fresh(b.time)&&now-b.time<=3000?3000-(now-b.time):20000;
  }
  const lean=yes!==null&&['YES','NO','NEUTRAL','WEAK YES','WEAK NO'].includes(experimental.lean)?experimental.lean:null;
  const reversalText=typeof experimental?.reversal==='string'?experimental.reversal:typeof data.reversal==='string'?data.reversal:null;
  const reversal=yes!==null&&data.transport!=='rest'&&typeof reversalText==='string'&&/^[a-zA-Z -]{1,60}$/.test(reversalText)?reversalText:null;
  const radar=radarSources(data,experimental);
  return {mode:'live',asset,target,series,book,lean,reversal,remaining:close-now,
    warmup:Number.isInteger(experimental?.warmup)?experimental.warmup:null,status:live?'fresh':'waiting',ticker:market.ticker,
    observed_at_ms:data.observed_at_ms,source_ms:live?index.source_ms:null,
    valid_for_ms:live?Math.max(0,Math.min(close-now,INDEX_FRESH_MS-Math.max(0,now-index.source_ms))):0,
    value:live?index.value:null,yes,leviathan:sanitizeLeviathan(data.leviathan,now),
    transport:data.transport==='rest'?'rest':'websocket',
    pre_reversal:radar.pre,bocpd:radar.bocpd,early_warning:radar.early||radar.pre?.early_warning===true,
    jump_share:radar.jump,lead_lag:radar.lead!==null&&Math.abs(radar.lead)<=30?radar.lead:null,
    confirmed:radar.confirmed,ev:radar.ev,kelly:radar.kelly,
    advisor:sanitizeAdvisor(data.advisor??experimental?.advisor)};
}
async function readJson(response){
  if(!/^application\/json\b/i.test(response.headers.get('Content-Type')??'')||!response.body)return null;
  const reader=response.body.getReader();let length=0,body='';const decoder=new TextDecoder();
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;
    if(length>maxBytes){await reader.cancel();return null;}body+=decoder.decode(value,{stream:true});}
  return JSON.parse(body+decoder.decode());
}
export async function fetchOracleSnapshot(env,asset,fetcher=(address, init)=>fetch(address,init),now=Date.now()){
  if(!fields.has(asset))return {ok:false,code:'unsupported',error:'Unsupported market'};
  const target=atlasHost(env);
  if(!target)return {ok:false,code:'unconfigured',error:'Live backend not configured',reason:typeof env?.ATLAS_HQ_SERVICE_TOKEN!=='string'||env.ATLAS_HQ_SERVICE_TOKEN.trim().length<32?'Missing or incomplete Atlas service token':'Invalid Atlas origin or token format'};
  const controller=new AbortController();
  const deadline=setTimeout(()=>controller.abort(),5000);
  try{
    // Older Workers compatibility dates support manual redirect handling only.
    // Reject any redirect at the pinned origin rather than forwarding the token.
    const response=await fetcher(target.origin+'/v1/oracle?asset='+asset,{
      headers:{'X-Atlas-HQ-Service-Token':target.key,Accept:'application/json','Cache-Control':'no-store'},
      redirect:'manual',signal:controller.signal
    });
    if(response.status>=300&&response.status<400)
      return {ok:false,code:'redirect',error:'The live backend redirected the request'};
    if(response.status===401||response.status===403)
      return {ok:false,code:'auth',error:'Backend authorization unavailable'};
    if(response.status===503){
      const detail=await readJson(response).catch(()=>null);
      return {ok:false,code:'unavailable',error:detail?.error==='No fresh snapshot'?'Waiting for a fresh BTC snapshot':'Live backend unavailable'};
    }
    if(!response.ok)return {ok:false,code:'unavailable',error:'Live backend unavailable'};
    const model=sanitizeAtlas(await readJson(response),asset,now);
    return model?{ok:true,model}:{ok:false,code:'stale',error:'Waiting for a fresh snapshot'};
  }catch{
    return {ok:false,code:controller.signal.aborted?'timeout':'network',error:controller.signal.aborted?'Live backend request timed out':'Could not reach live backend'};
  }finally{clearTimeout(deadline);}
}
export async function serveAtlasLive(request,url,env,headers,fetcher=(address, init)=>fetch(address,init),ctx=null){
  const json=(data,status)=>Response.json(data,{status,headers});
  if(request.method!=='GET')return json({error:'Read-only endpoint'},405);
  const asset=url.searchParams.get('asset')??'BTC';
  if(!fields.has(asset))return json({error:'Unsupported market'},400);
  const snap=await fetchOracleSnapshot(env,asset,fetcher);
  if(!snap.ok){
    if(snap.code==='unconfigured')return json({error:snap.error,reason:snap.reason},503);
    return json({error:snap.error},503);
  }
  const model=snap.model;
  if(model?.ticker&&model.advisor&&['YES','NO','SIT_OUT'].includes(model.advisor.locked_call)){
    const pending=recordCycle(env?.DB,model).catch(()=>{});
    if(ctx?.waitUntil)ctx.waitUntil(pending);
  }
  return json(model,200);
}

const short=(v,n=180)=>typeof v==='string'?v.slice(0,n):'';
const seriesId=/^KX[A-Z0-9]{1,40}15M$/;
const contractId=/^KX[A-Z0-9-]{4,90}$/;
const finite=v=>typeof v==='number'&&Number.isFinite(v)?v:null;
const quote=v=>finite(v)===null||v<0||v>1?null:v;
function seriesInfo(v){
 if(!v||!seriesId.test(v.ticker??''))return null;
 return {ticker:v.ticker,title:short(v.title),group:short(v.group),sources:Array.isArray(v.sources)?v.sources.slice(0,8).map(x=>short(x,100)):[]};
}
export function sanitizeFinance(data,now=Date.now()){
 if(data?.schema!==1||data.mode!=='read-only'||!(data.updated_at_ms<=now+2000&&data.updated_at_ms>=now-20000))return null;
 if(Array.isArray(data.series))return {series:data.series.slice(0,120).map(seriesInfo).filter(Boolean)};
 const series=seriesInfo(data.series);if(!series)return null;
 if(Array.isArray(data.contracts))return {series,contracts:data.contracts.slice(0,20).filter(r=>contractId.test(r?.ticker??'')&&Date.parse(r.open)<=now&&Date.parse(r.close)>now&&Date.parse(r.close)-Date.parse(r.open)===900000).map(r=>{
   const useQuote=r.status==='REST snapshot'&&Date.parse(r.observed)>=now-15000&&Date.parse(r.observed)<=now+1000;
   return {ticker:r.ticker,title:short(r.title),open:r.open,close:r.close,observed:short(r.observed,50),status:useQuote?'REST snapshot':'Quote unavailable',
    yes_bid:useQuote?quote(r.yes_bid):null,yes_ask:useQuote?quote(r.yes_ask):null,no_bid:useQuote?quote(r.no_bid):null,no_ask:useQuote?quote(r.no_ask):null,
    method:short(r.method,450),reference:short(r.reference,450),rules:short(r.rules,1800),secondary_rules:short(r.secondary_rules,1200)};
 })};
 if(Array.isArray(data.results))return {series,results:data.results.slice(0,12).filter(r=>contractId.test(r?.ticker??'')).map(r=>({ticker:r.ticker,outcome:short(r.outcome,35),closed:short(r.closed,50),finalized:short(r.finalized,50),official_value:short(r.official_value,120)}))};
 if(data.book&&contractId.test(data.contract??'')){
   const b=data.book, current=Date.parse(data.observed)>=now-15000&&Date.parse(data.observed)<=now+1000;
   return {series,contract:data.contract,observed:short(data.observed,50),book:current?Object.fromEntries(['yes_bid','yes_ask','no_bid','no_ask'].map(k=>[k,quote(b[k])])):null};
 }
 return null;
}
export async function serveAtlasFinance(request,url,env,headers,fetcher=fetch){
 const out=(data,status)=>Response.json(data,{status,headers});
 if(request.method!=='GET')return out({error:'Read-only endpoint'},405);
 const entries=[...url.searchParams], opts=new URLSearchParams(entries);
 if(entries.length!==new Set(entries.map(([k])=>k)).size||entries.some(([k,v])=>!({series:seriesId,view:/^(contracts|results|book)$/,contract:contractId})[k]?.test?.(v))||
   (entries.length&&!opts.has('series'))||(opts.has('contract')!==(opts.get('view')==='book')))return out({error:'Invalid finance request'},400);
 const target=atlasHost(env);if(!target)return out({error:'Live backend not configured'},503);
 const ctl=new AbortController(), deadline=setTimeout(()=>ctl.abort(),15000);
 try{
  const r=await fetcher(target.origin+'/v1/finance'+(entries.length?'?'+opts:''),{redirect:'manual',signal:ctl.signal,headers:{'X-Atlas-HQ-Service-Token':target.key,Accept:'application/json','Cache-Control':'no-store'}});
  if(r.status===401||r.status===403)return out({error:'Backend authorization unavailable'},503);
  if(!r.ok)return out({error:r.status===404?'No matching finance market':'Finance data unavailable'},r.status===404?404:503);
  const data=sanitizeFinance(await readJson(r));
  return data?out(data,200):out({error:'Finance data unavailable'},503);
 }catch{return out({error:'Finance data unavailable'},503);}
 finally{clearTimeout(deadline);}
}

export function sanitizeFomo(data,filter,now=Date.now()){
 const age=now-Date.parse(data?.as_of);
 if(!['ready','partial'].includes(data?.status)||data.filter!==filter||!(age>=-2000&&age<=90000)||!Array.isArray(data.pools))return null;
 const counts={};for(const k of ['all','pump','candidate'])counts[k]=Number.isInteger(data.counts?.[k])&&data.counts[k]>=0?data.counts[k]:0;
 const addr=/^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
 return {status:data.status,as_of:data.as_of,counts,pools:data.pools.slice(0,40).filter(v=>addr.test(v?.address??'')).map(v=>({name:short(v.name),address:v.address,source:short(v.source,40),reason:short(v.reason,65),move:finite(v.move),liquidity:finite(v.liquidity)}))};
}
export async function serveAtlasFomo(request,url,env,headers,fetcher=fetch){
 const out=(data,status)=>Response.json(data,{status,headers});
 if(request.method!=='GET')return out({error:'Read-only endpoint'},405);
 const params=[...url.searchParams],filter=url.searchParams.get('filter')??'all';
 if(params.length>1||params.some(([k])=>k!=='filter')||!['all','pump','candidate'].includes(filter))return out({error:'Invalid Radar filter'},400);
 const target=atlasHost(env);if(!target)return out({error:'Live backend not configured'},503);
 const ctl=new AbortController(),deadline=setTimeout(()=>ctl.abort(),9000);
 try{
  const r=await fetcher(target.origin+'/v1/fomo?filter='+filter,{redirect:'manual',signal:ctl.signal,headers:{'X-Atlas-HQ-Service-Token':target.key,Accept:'application/json','Cache-Control':'no-store'}});
  if(!r.ok)return out({error:'No current Radar data'},503);
  const data=sanitizeFomo(await readJson(r),filter);return data?out(data,200):out({error:'No current Radar data'},503);
 }catch{return out({error:'No current Radar data'},503);}
 finally{clearTimeout(deadline);}
}

const diagLayerNames=['Quant','Chronos','Sentinel','Prime','Vision','Ghost','Cortex','Phantom','Leviathan','Reversal','Hydra','Domino','Velocity','Echo','Catalyst','Nemesis','Paradox','Micro-Flow','Market Shock Radar','Evolution'];
export function sanitizeDiagnostics(data,asset,now=Date.now()){
 if(data?.schema!==1||data.mode!=='research_only'||data.forecast_weight!==0||data.asset!==asset||
   !contractId.test(data.ticker??'')||!Number.isFinite(data.source_ms)||data.source_ms>now||
   !Number.isFinite(data.valid_for_ms))return null;
 const ttl=Math.min(3000-(now-data.source_ms),data.valid_for_ms);if(!(ttl>0))return null;
 const d=data.diagnostics,feed=d?.feed;
 if(!d||!feed)return null;
 const layers=diagLayerNames.filter(n=>d.apex?.layers?.[n]).map(n=>{const row=d.apex.layers[n];return {name:n,quality:short(row.quality,80),implication:short(row.implication,220),validation:short(row.validation,100)}});
 const models=Object.fromEntries(['Gaussian','Gaussian Monte Carlo','Student-t Monte Carlo'].map(n=>[n,quote(d.prime?.independent_models?.[n])]));
 const measured=Object.entries(d.factors?.measured??{}).slice(0,22).map(([name,row])=>({name:short(name,80),value:finite(row?.value)??short(row?.value,100),role:short(row?.role,100)}));
 return {ticker:data.ticker,asset,source_ms:data.source_ms,valid_for_ms:ttl,reference:short(feed.reference,25),transport:short(feed.transport,15),
  window_observations:finite(feed.window_observations),receipt_lag_ms:finite(feed.receipt_lag_ms),layers,models,measured,confirmed_call:'Journal not connected'};
}
export async function serveAtlasDiagnostics(request,url,env,headers,fetcher=fetch){
 const out=(body,status)=>Response.json(body,{status,headers});
 if(request.method!=='GET')return out({error:'Read-only endpoint'},405);
 const args=[...url.searchParams], asset=url.searchParams.get('asset');
 if(args.length!==1||!fields.has(asset))return out({error:'Select a supported Oracle market'},400);
 const host=atlasHost(env);if(!host)return out({error:'Live backend not configured'},503);
 const ctl=new AbortController(),timer=setTimeout(()=>ctl.abort(),4500);
 try{
  const res=await fetcher(host.origin+'/v1/oracle/diagnostics?asset='+asset,{redirect:'manual',signal:ctl.signal,headers:{'X-Atlas-HQ-Service-Token':host.key,Accept:'application/json','Cache-Control':'no-store'}});
  if(!res.ok)return out({error:'Waiting for a fresh official forecast snapshot'},503);
  const data=sanitizeDiagnostics(await readJson(res),asset);return data?out(data,200):out({error:'Waiting for a fresh official forecast snapshot'},503);
 }catch{return out({error:'Research snapshot unavailable. Try again on a fresh tick.'},503);}
 finally{clearTimeout(timer);}
}
