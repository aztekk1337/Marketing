const root = '/admin/atlas/';
export const atlasPaths = new Set(['/admin/atlas', root, root+'index.html', root+'atlas.css', root+'atlas.js', root+'spot', root+'snapshot']);
export const atlasPages = new Set(['/admin/atlas', root, root+'index.html']);

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Project Atlas | Aztekk HQ</title><link rel="stylesheet" href="/admin/atlas/atlas.css"><script src="/admin/atlas/atlas.js" defer></script></head>
<body><main>
<nav aria-label="Workspace"><a href="/admin/">← Aztekk HQ</a><span>OWNER WORKSPACE</span></nav>
<div class="modes"><button id="quick" aria-pressed="true">Quick chart</button><button id="full" aria-pressed="false">Full Atlas</button></div>
<section id="workspace" hidden aria-label="Atlas terminal"><header><div><p class="eyebrow">CRIMSON PROTOCOL</p><h1>Atlas <em>Terminal</em></h1><p class="intro">Native market scanner</p></div><span class="tag">PRIVATE HQ</span></header>
<aside>Official Oracle index prices. A delayed quote stays visible with its timestamp, but never generates a live estimate.</aside>
<div id="scanner" class="scan-grid" aria-label="Oracle markets"></div>
<section class="card parity"><h2>Still in the old Atlas</h2><p class="intro">Finance 15m, FOMO Radar, paper positions, and saved history have not moved here yet. Their existing data is unchanged.</p>
<p><a href="https://projecy-atlas-vxdappvgjypyhjhqr8pl4t5.streamlit.app/" target="_blank" rel="noopener noreferrer">Open old Atlas separately ↗</a></p></section>
<footer>Atlas HQ · Read-only · No trade execution</footer></section>
<div id="quickView"><header><div><p class="eyebrow"><span class="signal"></span> CRIMSON PROTOCOL</p><h1>Project <em>Atlas</em></h1><p class="intro">Kalshi market forecasts</p></div><span class="tag">PRIVATE HQ</span></header>
<aside id="explain" aria-label="Preview disclosure"><strong>Connecting to BTC/USD…</strong></aside>
<section class="controls" aria-label="Chart controls">
<label>Data source<select id="scenario"><option value="spot">BTC/USD · Coinbase spot</option><!--live-option--><option value="eth">Oracle · ETH</option><option value="sol">Oracle · SOL</option><option value="xrp">Oracle · XRP</option><option value="socket">Sample · WebSocket</option><option value="rest">Sample · REST</option><option value="stale">Sample · Waiting</option></select></label>
<label>Chart window<select id="range"><option value="30">30 seconds</option><option value="60" selected>1 minute</option><option value="90">90 seconds</option></select></label>
</section>
<section class="card" aria-labelledby="chartHeading">
<div class="chart-header"><div><p class="eyebrow"><span id="pair">BTC / USD</span></p><h2 id="chartHeading">Kalshi · 15m</h2><strong id="price" class="price">—</strong><div id="age"></div></div><div class="feed"><span id="status" class="tag">LOADING</span><p id="source">Preview data</p></div></div>
<div id="chart" role="img" aria-label="Sample BTC index chart"></div>
<div id="legend" class="legend"><span><i></i> Sample index</span><span><i></i> Example target</span></div>
<p id="movement" class="intro"></p>
</section>
<section class="metrics" aria-label="Oracle outputs">
<article><p class="eyebrow">EXPERIMENTAL ESTIMATE</p><h3 id="prob">—</h3><div class="meter"><div id="bar" role="presentation"></div></div><p id="reason" role="status"></p></article>
<article><p class="eyebrow">LIVE LEAN · EXPERIMENTAL</p><h3 id="lean">—</h3><p id="radar">No confirmed call</p></article>
<article><p class="eyebrow">CONTRACT CLOSE</p><h3 id="clock">—</h3><p id="gap"></p></article>
<article><p class="eyebrow">KALSHI · BID / ASK</p><p id="book">—</p></article>
</section>
<footer>Atlas HQ · Read-only · No trade execution</footer></div>
</main></body></html>`;

const css = `
[hidden]{display:none!important}.modes,.tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0}.modes button{cursor:pointer;color:#e7dce3;background:#1c1118;border:1px solid #492031;padding:12px 18px;font:600 14px system-ui;border-radius:12px}.modes button[aria-pressed=true]{background:#ac2346;border-color:#dc476a;color:white}.tools{justify-content:space-between}.tools a{color:#ffb7c7;font-size:14px}.scan-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:16px 0}.scan-price{font:700 1.25rem ui-monospace,monospace}.scan-grid p{font-size:.81rem}.scan-grid button{min-height:42px;border-radius:10px;border:1px solid #633247;background:#2d1723;color:#ffe5ee;padding:8px 12px;cursor:pointer}.scan-grid button:focus-visible{outline:2px solid #ff8ca1;outline-offset:3px}.parity{margin-top:12px}#age{font:13px system-ui;color:#b6c4cd}#age.held{color:#ffc477}#price.held{color:#d0bfbf}

:root{color-scheme:dark;font:16px system-ui,sans-serif;background:#09070b;color:#f8ecf0;--muted:#b9a5b2;--line:#3c2733;--red:#ff647f;--green:#5ce0c2}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 89% 0%,#360b20,transparent 45%),#09070b;min-height:100vh}main{max-width:1010px;margin:auto;padding:18px clamp(15px,4vw,44px)}nav,header,.chart-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}nav{padding:12px 0 21px;border-bottom:1px solid var(--line);font-size:.82rem;color:var(--muted);letter-spacing:.04em}a{color:#ff8ca1;text-underline-offset:4px}header{margin:27px 0 20px}h1{font-size:clamp(2.45rem,8vw,4.5rem);line-height:1;margin:.2rem 0;letter-spacing:-.06em}em{font-style:normal;color:var(--red)}.eyebrow,.tag{font:700 .72rem ui-monospace,monospace;letter-spacing:.12em;color:#ff93a5;margin:0}.signal{display:inline-block;width:7px;height:7px;background:var(--red);border-radius:50%;box-shadow:0 0 12px #eb446c}.tag{display:inline-block;background:#34212d;border:1px solid #71394d;padding:8px 10px;border-radius:999px;white-space:nowrap}.intro,.feed p,article p,footer{color:var(--muted)}.intro{margin:.45rem 0 0}aside{background:#21121a;border:1px solid #633247;border-left:3px solid var(--red);border-radius:11px;padding:13px 14px;color:#f1c4d0;line-height:1.5}.controls{display:flex;flex-wrap:wrap;gap:12px;margin:18px 0}.controls label{display:grid;gap:6px;flex:1 1 145px;font-size:.82rem;color:var(--muted)}select{width:100%;min-height:44px;padding:10px;border:1px solid var(--line);border-radius:9px;background:#1b121b;font:inherit;color:#fff}a:focus-visible,select:focus-visible{outline:2px solid #ff8ca1;outline-offset:3px}.card,article{border:1px solid var(--line);border-radius:16px;background:#130d15;padding:clamp(13px,3vw,24px);min-width:0}h2{font-size:1.3rem;margin:.25rem 0}.price{font:700 clamp(1.8rem,7vw,2.7rem) ui-monospace,monospace}.feed p{font-size:.8rem;margin:8px 0}.feed [data-tone=good]{color:var(--green);background:#15332e;border-color:#315f53}.feed [data-tone=warn]{color:#ffd6a0;background:#38251b;border-color:#634c2b}#chart{min-height:165px;margin-top:16px}#chart svg{display:block;width:100%;height:auto;overflow:visible}.grid{stroke:#3b2b36;stroke-width:1}.target{stroke:var(--red);stroke-dasharray:5 6;stroke-width:1.5}.line{fill:none;stroke:var(--green);stroke-width:3;stroke-linejoin:round;stroke-linecap:round}.fill{fill:url(#shade)}.point{fill:var(--green)}.axis{fill:#c9b0be;font:12px ui-monospace,monospace}.legend{display:flex;gap:16px;flex-wrap:wrap;margin:11px 0;color:var(--muted);font-size:.75rem}.legend i{display:inline-block;width:11px;height:3px;background:var(--green);vertical-align:middle;margin-right:4px}.legend span+span i{background:var(--red)}.metrics{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}.metrics h3{margin:.55rem 0}.metrics p:not(.eyebrow){font-size:.86rem;line-height:1.5;margin:.6rem 0 0}.meter{height:6px;background:#3c2534;border-radius:5px;overflow:hidden}.meter>div{height:100%;background:var(--green);width:0}footer{font-size:.75rem;padding:12px 0 24px}@media(max-width:520px){.metrics{grid-template-columns:1fr}.card{padding:12px}.chart-header{align-items:flex-start}.feed{margin-bottom:4px}h1{margin:.45rem 0}}
`;

const js = `
const by=id=>document.getElementById(id);
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
const ns='http://www.w3.org/2000/svg';
let activeRequest=null,timer=null,expires=null;
function node(name,attrs={},label){
  const el=document.createElementNS(ns,name);
  for(const [key,val] of Object.entries(attrs))el.setAttribute(key,String(val));
  if(label!==undefined)el.textContent=label;
  return el;
}
let historyPoints=new Map();
function draw(s){
  const values=s.series.filter(p=>Number.isFinite(p.value)).slice(-Number(by('range').value));
  const timed=s.mode==='live'&&values.length&&values.every(p=>Number.isFinite(p.time_ms));
  const lo=Math.min(s.target,...values.map(p=>p.value))-7, hi=Math.max(s.target,...values.map(p=>p.value))+7;
  const x=i=>timed?446-434*(values.at(-1).time_ms-values[i].time_ms)/(1000*Number(by('range').value)):s.spot?446-434*(values.at(-1).time-values[i].time)/(1000*Number(by('range').value)):12+i*434/Math.max(1,values.length-1),y=v=>12+(hi-v)*145/(hi-lo);
  const svg=node('svg',{viewBox:'0 0 540 181','aria-hidden':'true'});
  const defs=node('defs');const grad=node('linearGradient',{id:'shade',x1:0,x2:0,y1:0,y2:1,gradientUnits:'objectBoundingBox'});
  grad.append(node('stop',{offset:'0%','stop-color':'#5ce0c2','stop-opacity':.3}),node('stop',{offset:'100%','stop-color':'#5ce0c2','stop-opacity':0}));defs.append(grad);svg.append(defs);
  for(let i=0;i<4;i++){const v=hi-(hi-lo)*i/3, yp=y(v);svg.append(node('line',{x1:12,x2:446,y1:yp,y2:yp,class:'grid'}), node('text',{x:455,y:yp+4,class:'axis'},dollars.format(v)));}
  if(!s.spot){const targetY=y(s.target);svg.append(node('line',{x1:12,x2:446,y1:targetY,y2:targetY,class:'target'}));}
  if(values.length){
    const groups=[[]];
    values.forEach((p,i)=>{
      if(timed&&i&&p.time_ms-values[i-1].time_ms>3000)groups.push([]);
      groups.at(-1).push(i);
    });
    for(const ids of groups){
      const points=ids.map(i=>x(i)+','+y(values[i].value)).join(' ');
    svg.append(node('polygon',{points:x(ids[0])+',157 '+points+' '+x(ids.at(-1))+',157',class:'fill'}),node('polyline',{points,class:'line'}));}svg.append(node('circle',{cx:x(values.length-1),cy:y(values.at(-1).value),r:4,class:'point'}));
    svg.append(node('text',{x:12,y:176,class:'axis'},timed?new Date(values[0].time_ms).toLocaleTimeString():s.spot?new Date(values[0].time).toLocaleTimeString():'-'+(values.length-1)+'s'),node('text',{x:446,y:176,'text-anchor':'end',class:'axis'},s.spot||s.mode==='live'?'latest':'sample end'));
  }
  by('chart').replaceChildren(svg);
  by('chart').setAttribute('aria-label',s.spot?'Coinbase BTC/USD spot chart':s.label+' chart, target '+dollars.format(s.target)+', '+values.length+' points.');
}
function render(s){
  const live=s.mode==='live';
  by('explain').textContent=live?'Live Oracle · Read-only experimental estimates, not confirmed trade calls.':'Sample playback only. Not connected to live prices or trades.';
  by('status').textContent=s.label;
  by('status').dataset.tone=s.scenario==='stale'?'warn':'good';
  by('source').textContent=s.source;
  const last=s.series.at(-1);
  by('price').textContent=live?(s.value===null?'—':dollars.format(s.value)):(last?dollars.format(last.value):'—');
  by('movement').textContent=(live?'Oracle target: ':'Example target: ')+dollars.format(s.target)+(s.scenario==='stale'?' · Last sample held':'');
  by('prob').textContent=s.yes===null?'—':('YES '+s.yes+'% · NO '+(100-s.yes).toFixed(1)+'%');
  by('bar').style.width=(s.yes??0)+'%';
  by('reason').textContent=s.reason;
  draw(s);
}
let ticks=[], lastMode='';
let bookTimer,clockTimer;
function resetContract(){
 clearTimeout(bookTimer);clearInterval(clockTimer);
 for(const id of ['clock','lean','radar','gap','book'])by(id).textContent='—';
}
function contract(s,elapsed){
 resetContract();
 const end=performance.now()+s.remaining-elapsed;
 const update=()=>{const t=Math.max(0,Math.ceil((end-performance.now())/1000));by('clock').textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
 if(Number.isFinite(end)){update();clockTimer=setInterval(update,500)}
 by('lean').textContent=s.lean||'WAITING';
 by('radar').textContent=s.reversal||'No verified reversal reading';
 by('gap').textContent=dollars.format(Math.abs(s.value-s.target))+(s.value===s.target?' at target':s.value>s.target?' above target':' below target');
 const b=s.book, cents=v=>Number.isFinite(v)?(100*v).toFixed(1)+'¢':'—';
 if(b?.ttl>elapsed){
 by('book').textContent='YES '+cents(b.yes_bid)+' / '+cents(b.yes_ask)+' · NO '+cents(b.no_bid)+' / '+cents(b.no_ask)+(b.volume?' · Vol '+b.volume:'');
 bookTimer=setTimeout(()=>by('book').textContent='—',b.ttl-elapsed);
 }
}
let full=false, stamp=0, held=false, ticker='', closeAt=0;
function age(){
 by('age').textContent=stamp?(held?'Last known · ':'As of ')+new Date(stamp).toLocaleTimeString()+' · '+Math.max(0,Math.floor((Date.now()-stamp)/1000))+'s ago':'';
}
function remember(time,old=false){
 stamp=time;held=old;
 for(const id of ['age','price'])by(id).classList.toggle('held',old);
 age();
}
function pause(reason){
 clearTimeout(expires);resetContract();remember(stamp,true);
 by('status').textContent=stamp?'DELAYED':'WAITING';
 by('status').dataset.tone='warn';by('prob').textContent='—';by('bar').style.width='0%';
 by('reason').textContent=reason;
 if(stamp)by('chart').setAttribute('aria-label','Delayed chart · last known '+by('price').textContent);
 if(stamp)by('movement').textContent='Last known price · Forecast paused';
}
setInterval(()=>{
 if(full)return;
 if(closeAt&&Date.now()>=closeAt)clearReading('Contract closed. Waiting for the next market.');
 else age();
},1000);
function clearReading(reason){
 historyPoints.clear();remember(0);ticker='';closeAt=0;
 resetContract();
 by('price').textContent=by('prob').textContent='—';
 by('bar').style.width='0%';by('chart').replaceChildren();
 by('movement').textContent=by('source').textContent='';
 by('reason').textContent=reason;by('status').textContent='WAITING';
 by('status').dataset.tone='warn';
}
async function refresh(){
  activeRequest?.abort();activeRequest=null;clearTimeout(timer);
 if(full)return;
  const mode=by('scenario').value,spot=mode==='spot',live=['live','eth','sol','xrp'].includes(mode)||spot;
 const asset=spot||mode==='live'||!live?'BTC':mode.toUpperCase();by('pair').textContent=asset+(spot?' / USD':' / INDEX');
 if(lastMode!==mode){clearTimeout(expires);clearReading('Connecting…');}
 lastMode=mode;
 by('legend').style.display=spot?'none':'';
 by('legend').firstElementChild.lastChild.textContent=live?' Official index':' Sample index';
 by('legend').lastElementChild.lastChild.textContent=live?' Oracle target':' Example target';
 by('explain').textContent=spot?'Coinbase BTC/USD spot · Separate from the official Oracle index.':live?'Oracle · Official '+asset+' index only.':'Sample playback only.';
  if(document.hidden){if(live)pause('Updates paused while hidden.');return;}
  const controller=new AbortController();activeRequest=controller;
  const timeout=setTimeout(()=>controller.abort(),10000);
  try{
    const started=performance.now();
    const res=await fetch(spot?'/admin/atlas/spot':live?'/admin/atlas/live?asset='+asset:'/admin/atlas/snapshot?scenario='+encodeURIComponent(by('scenario').value),{signal:controller.signal,cache:'no-store',credentials:'same-origin'});
    if(res.status===401){location.assign('/admin/');return;}
    if(activeRequest!==controller)return;
    if(!res.ok){
      clearTimeout(expires);if(live){pause('Retrying…');const problem=await res.json().catch(()=>null);if(activeRequest===controller)by('reason').textContent=typeof problem?.error==='string'?[problem.error,problem.reason].filter(Boolean).join(' · '):'Waiting for fresh market data.';return;}
      throw Error();
    }
    const sample=await res.json();
    if(activeRequest===controller){
      clearTimeout(expires);if(spot){
 const remaining=sample.ttl-(performance.now()-started);
 if(!(remaining>0&&Number.isFinite(sample.price)&&sample.price>0&&Number.isFinite(sample.time)))throw Error();
 if(ticks.at(-1)?.time>sample.time)throw Error();
 if(!ticks.length||ticks.at(-1).time<sample.time)ticks.push({value:sample.price,time:sample.time});
 ticks=ticks.filter(p=>p.time>=sample.time-90000);
 const series=ticks.filter(p=>p.time>=sample.time-1000*Number(by('range').value));
 remember(sample.time);by('price').textContent=dollars.format(sample.price);
 by('status').textContent='SPOT';by('status').dataset.tone='good';
 by('source').textContent='Coinbase · '+new Date(sample.time).toLocaleTimeString();
 by('movement').textContent='Last trade · BTC/USD';
 by('reason').textContent='Spot prices do not generate Oracle predictions.';
 draw({spot:true,series,target:sample.price});
 expires=setTimeout(()=>pause('Spot price expired. Retrying…'),remaining);
 return;
 }
 if(!live){render(sample);return;}
      const valid=sample.status==='fresh'&&sample.valid_for_ms>performance.now()-started;
      if(ticker&&ticker!==sample.ticker)clearReading('New market');
      ticker=sample.ticker;
      // Display only. Never count retained points toward model warmup.
      for(const p of sample.series)if(Number.isFinite(p.time_ms))historyPoints.set(p.time_ms,p);
      const end=Math.max(stamp,...historyPoints.keys());
      for(const t of historyPoints.keys())if(end-t>=90000)historyPoints.delete(t);
      if(historyPoints.size)sample.series=[...historyPoints.values()].filter(p=>end-p.time_ms<1000*Number(by('range').value)).sort((a,b)=>a.time_ms-b.time_ms);
      closeAt=Date.now()+sample.remaining-(performance.now()-started);
      if(!valid||sample.source_ms<stamp){
        const prev=sample.series.at(-1);
        if(prev&&prev.time_ms>stamp){
          remember(prev.time_ms,true);by('price').textContent=dollars.format(prev.value);
          by('source').textContent=ticker;draw({...sample,label:'Last known'});
        }
        pause('Waiting for a fresh official index.');return;
      }
      remember(sample.source_ms);
      const yes=valid&&sample.yes!==null?Math.round(sample.yes*1000)/10:null;
      render({...sample,yes,value:valid?sample.value:null,scenario:valid?'live':'stale',
        label:valid?'LIVE · '+(sample.transport==='rest'?'REST':'SOCKET'):'WAITING',
        source:sample.ticker,reason:valid?(yes===null?(sample.warmup!=null?'Warming up · '+sample.warmup+' / 30 ticks':'Waiting for verified forecast inputs.'):'Experimental forecast · Not a confirmed call.'):'Waiting for a fresh official index.'});
      if(valid)contract(sample,performance.now()-started);else resetContract();
      if(valid)expires=setTimeout(()=>pause('Waiting for another fresh tick.'),Math.max(0,sample.valid_for_ms-(performance.now()-started)));
    }
  }catch(e){if(activeRequest===controller)pause('Feed unavailable. Retrying…');}finally{clearTimeout(timeout);if(live&&!document.hidden&&activeRequest===controller)timer=setTimeout(refresh,spot?2500:held&&!stamp?4000:1000);}
}
const watchAssets={BTC:'live',ETH:'eth',SOL:'sol',XRP:'xrp'};
const scanCards={};
let scanController=null,scanTimer=null;
function setupScanner(){
  if(Object.keys(scanCards).length)return;
  for(const [asset,mode] of Object.entries(watchAssets)){
    const card=document.createElement('article'),title=document.createElement('h2'),
      price=document.createElement('strong'),status=document.createElement('p'),
      time=document.createElement('p'),button=document.createElement('button');
    title.textContent=asset+' · 15m';price.textContent='—';price.className='scan-price';
    status.className='scan-status';status.textContent='Waiting for official index';
    button.type='button';button.textContent='Open '+asset+' chart';
    button.onclick=()=>{by('scenario').value=mode;toggle(false);};
    card.append(title,price,status,time,button);by('scanner').append(card);
    scanCards[asset]={price,status,time,stamp:0,expiry:null,contract:''};
  }
}
function stopScanner(){
 clearTimeout(scanTimer);scanController?.abort();scanController=null;
 for(const c of Object.values(scanCards)){clearTimeout(c.expiry);c.status.textContent=c.stamp?'Delayed · updates paused':'Waiting for official index';}
}
async function runScanner(){
 if(!full||document.hidden)return;
 setupScanner();
 const ctl=new AbortController();scanController=ctl;
 const deadline=setTimeout(()=>ctl.abort(),6500);
 await Promise.all(Object.entries(scanCards).map(async ([asset,c])=>{
   const start=performance.now();
   try{
    const res=await fetch('/admin/atlas/live?asset='+asset,{signal:ctl.signal,cache:'no-store',credentials:'same-origin'});
    if(scanController!==ctl)return;
    if(res.status===401){location.assign('/admin/');return;}
    if(!res.ok){const problem=await res.json().catch(()=>null);throw Error(problem?.error==='Backend authorization unavailable'?'Backend connection needs attention':'Waiting for official index');}
    const data=await res.json(),left=data.valid_for_ms-(performance.now()-start);
    if(scanController!==ctl)return;
    if(data.ticker&&c.contract&&data.ticker!==c.contract){c.stamp=0;c.price.textContent='—';c.time.textContent='';}
    c.contract=data.ticker||c.contract;
    if(data.asset!==asset||data.status!=='fresh'||!(left>0)||!Number.isFinite(data.value)||!Number.isFinite(data.source_ms)||data.source_ms<c.stamp)throw Error('Waiting for official index');
    c.stamp=data.source_ms;c.price.textContent=dollars.format(data.value);
    c.time.textContent='Index updated '+new Date(c.stamp).toLocaleTimeString();
    c.status.textContent='LIVE · '+(data.transport==='rest'?'official REST':'official live feed');
    clearTimeout(c.expiry);
    c.expiry=setTimeout(()=>{c.status.textContent='Delayed · last known price';},left);
   }catch(err){if(scanController===ctl){clearTimeout(c.expiry);c.status.textContent=c.stamp?'Delayed · last known price':err?.message==='Backend connection needs attention'?err.message:'Waiting for official index';}}
 }));
 clearTimeout(deadline);
 if(scanController===ctl&&full&&!document.hidden)scanTimer=setTimeout(runScanner,2200);
}
function toggle(next){
 if(full===next)return;
 full=next;
 by('quickView').hidden=full;by('workspace').hidden=!full;
 by('quick').setAttribute('aria-pressed',String(!full));by('full').setAttribute('aria-pressed',String(full));
 if(full){pause('Paused');refresh();runScanner();}
 else{stopScanner();refresh();}
}
by('quick').onclick=()=>toggle(false);by('full').onclick=()=>toggle(true);
by('scenario').addEventListener('change',refresh);
by('range').addEventListener('change',refresh);
document.addEventListener('visibilitychange',()=>{if(!full)refresh();else if(document.hidden)stopScanner();else runScanner();});
refresh();
`;

const scenarios = {
  socket:{label:'SAMPLE · SOCKET',source:'Example: official WebSocket',yes:62,reason:'Example estimate from a healthy source. Not a real prediction.'},
  rest:{label:'SAMPLE · REST',source:'Example: official REST fallback',yes:56,reason:'Example estimate during a socket gap. The final-minute decision stays separate.'},
  stale:{label:'SAMPLE · WAITING',source:'Example: last reading held',yes:null,reason:'No estimate when official samples are stale. The chart holds the last available sample.'}
};
function sample(key){
  if(!Object.hasOwn(scenarios,key))return null;
  const n=key==='stale'?57:91;
  return {mode:'preview',scenario:key,target:45042,...scenarios[key],series:Array.from({length:n},(_,i)=>({
    value:Math.round((45005+i*.53+Math.sin(i/7)*13+Math.sin(i/2.9)*4+(key==='rest'?3:0))*100)/100
  }))};
}

export function serveAtlas(request,url,baseline,liveEnabled=false){
  const headers={...baseline,'X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; frame-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
  if(!['GET','HEAD'].includes(request.method))return Response.json({error:'Method not allowed'},{status:405,headers:{...headers,Allow:'GET, HEAD'}});
  const deliver=(content,type,status=200)=>new Response(request.method==='HEAD'?null:content,{status,headers:{...headers,'Content-Type':type}});
  const path=url.pathname;
  if(atlasPages.has(path))return deliver(html.replace('<!--live-option-->','<option value="live">Oracle · BTC index</option>'),'text/html; charset=utf-8');
  if(path===root+'spot')return spotPrice(headers);
  if(path===root+'atlas.css')return deliver(css,'text/css; charset=utf-8');
  if(path===root+'atlas.js')return deliver(js,'text/javascript; charset=utf-8');
  const model=sample(url.searchParams.get('scenario')??'socket');
  return model?deliver(JSON.stringify(model),'application/json; charset=utf-8'):deliver('{"error":"Unknown scenario"}','application/json; charset=utf-8',400);
}

async function spotPrice(headers){
 const out=(body,status)=>Response.json(body,{status,headers:{...headers,'Cache-Control':'private, no-store'}});
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),4500);
 try{
  const res=await fetch('https://api.exchange.coinbase.com/products/BTC-USD/ticker',{headers:{Accept:'application/json','Cache-Control':'no-cache'},redirect:'manual',signal:controller.signal});
  if(!res.ok)throw Error();
  const tick=await res.json(),price=Number(tick.price),time=Date.parse(tick.time),age=Date.now()-time;
  if(!Number.isFinite(price)||price<=0||!Number.isFinite(age)||age< -1000||age>=15000)
    return out({error:'No recent Coinbase trade. Retrying…'},503);
  return out({price,time,ttl:15000-Math.max(0,age)},200);
 }catch{return out({error:'Coinbase spot feed unavailable. Retrying…'},503)}
 finally{clearTimeout(timer)}
}
