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
function fresh(value){return typeof value==='number'&&Number.isFinite(value);}
export function sanitizeAtlas(data,asset,now=Date.now()){
  const {index,experimental,market}=data??{};
  if(data?.schema!==1||data.mode!=='live'||data.asset!==asset||!fresh(data.observed_at_ms)||
     data.observed_at_ms>now||now-data.observed_at_ms>3500||!index||
     !Array.isArray(index.series)||market?.asset!==asset||
     typeof market.ticker!=='string'||!/^KX[A-Z0-9-]{4,90}$/.test(market.ticker))return null;
  const target=Number(market.target);
  if(!Number.isFinite(target)||target<=0)return null;
  const series=index.series.slice(-90).filter(p=>fresh(p?.time_ms)&&p.time_ms<=now&&fresh(p.value)&&p.value>0)
    .map(({time_ms,value})=>({time_ms,value})).sort((a,b)=>a.time_ms-b.time_ms);
  const live=index.status==='fresh'&&fresh(index.source_ms)&&index.source_ms<=now&&now-index.source_ms<=3000&&
    fresh(index.value)&&index.value>0&&series.at(-1)?.time_ms===index.source_ms&&series.at(-1)?.value===index.value;
  const close=Date.parse(market.close),open=Date.parse(market.open);
  if(!(open<=now&&now<close&&close-open===900000))return null;
  const raw=experimental?.yes;
  const yes=live&&fresh(raw)&&raw>=0&&raw<=1?raw:null;
  const b=data.book,book={};
  const recent=t=>fresh(t)&&t<=now&&t>=now-3000;
  if(live&&recent(b?.time)){
    book.ttl=3000-(now-b.time);
    for(const key of ['yes_bid','no_bid','yes_ask','no_ask'])
      if(fresh(b[key])&&b[key]>=0&&b[key]<=1)book[key]=b[key];
    if(recent(b.volume_time)&&fresh(b.volume)&&b.volume>=0){
      book.volume=b.volume;book.ttl=Math.min(book.ttl,3000-(now-b.volume_time));
    }
  }
  const lean=yes!==null&&['YES','NO','NEUTRAL','WEAK YES','WEAK NO'].includes(experimental.lean)?experimental.lean:null;
  const reversal=yes!==null&&data.transport!=='rest'&&typeof experimental.reversal==='string'&&/^[a-zA-Z -]{1,60}$/.test(experimental.reversal)?experimental.reversal:null;
  return {mode:'live',asset,target,series,book,lean,reversal,remaining:close-now,
    warmup:Number.isInteger(experimental?.warmup)?experimental.warmup:null,status:live?'fresh':'waiting',ticker:market.ticker,
    observed_at_ms:data.observed_at_ms,source_ms:live?index.source_ms:null,
    valid_for_ms:live?Math.max(0,Math.min(close-now,3000-(now-index.source_ms))):0,
    value:live?index.value:null,yes,
    transport:data.transport==='rest'?'rest':'websocket'};
}
async function readJson(response){
  if(!/^application\/json\b/i.test(response.headers.get('Content-Type')??'')||!response.body)return null;
  const reader=response.body.getReader();let length=0,body='';const decoder=new TextDecoder();
  for(;;){const {done,value}=await reader.read();if(done)break;length+=value.length;
    if(length>maxBytes){await reader.cancel();return null;}body+=decoder.decode(value,{stream:true});}
  return JSON.parse(body+decoder.decode());
}
export async function serveAtlasLive(request,url,env,headers,fetcher=(address, init)=>fetch(address,init)){
  const json=(data,status)=>Response.json(data,{status,headers});
  if(request.method!=='GET')return json({error:'Read-only endpoint'},405);
  const asset=url.searchParams.get('asset')??'BTC';
  if(!fields.has(asset))return json({error:'Unsupported market'},400);
  const target=atlasHost(env);
  if(!target)return json({error:'Live backend not configured',reason:typeof env.ATLAS_HQ_SERVICE_TOKEN!=='string'||env.ATLAS_HQ_SERVICE_TOKEN.trim().length<32?'Missing or incomplete Atlas service token':'Invalid Atlas origin or token format'},503);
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
      return json({error:'The live backend redirected the request'},503);
    if(response.status===401||response.status===403)
      return json({error:'Backend authorization unavailable'},503);
    if(response.status===503){
      const detail=await readJson(response).catch(()=>null);
      return json({error:detail?.error==='No fresh snapshot'?'Waiting for a fresh BTC snapshot':'Live backend unavailable'},503);
    }
    if(!response.ok)return json({error:'Live backend unavailable'},503);
    const model=sanitizeAtlas(await readJson(response),asset);
    return model?json(model,200):json({error:'Waiting for a fresh snapshot'},503);
  }catch{return json({error:controller.signal.aborted?'Live backend request timed out':'Could not reach live backend'},503);}
  finally{clearTimeout(deadline);}
}
