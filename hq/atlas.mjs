const root = '/admin/atlas/';
export const atlasPaths = new Set(['/admin/atlas', root, root+'index.html', root+'atlas.css', root+'atlas.js', root+'snapshot']);
export const atlasPages = new Set(['/admin/atlas', root, root+'index.html']);

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Project Atlas | Aztekk HQ</title><link rel="stylesheet" href="/admin/atlas/atlas.css"><script src="/admin/atlas/atlas.js" defer></script></head>
<body><main>
<nav aria-label="Workspace"><a href="/admin/">← Aztekk HQ</a><span>OWNER WORKSPACE</span></nav>
<header><div><p class="eyebrow"><span class="signal"></span> CRIMSON PROTOCOL</p><h1>Project <em>Atlas</em></h1><p class="intro">Oracle · Bitcoin reference scanner</p></div><span class="tag">PRIVATE PREVIEW</span></header>
<aside id="explain" aria-label="Preview disclosure"><strong>Sample playback only.</strong> No live prices, signals, bookings, or trade actions. The Streamlit scanner is unchanged.</aside>
<section class="controls" aria-label="Chart controls">
<label>Feed scenario<select id="scenario"><!--live-option--><option value="socket">WebSocket healthy</option><option value="rest">REST fallback</option><option value="stale">Waiting for feed</option></select></label>
<label>Chart window<select id="range"><option value="30">30 seconds</option><option value="60" selected>1 minute</option><option value="90">90 seconds</option></select></label>
</section>
<section class="card" aria-labelledby="chartHeading">
<div class="chart-header"><div><p class="eyebrow">BTC / REFERENCE INDEX</p><h2 id="chartHeading">Oracle terminal</h2><strong id="price" class="price">—</strong></div><div class="feed"><span id="status" class="tag">LOADING</span><p id="source">Preview data</p></div></div>
<div id="chart" role="img" aria-label="Sample BTC index chart"></div>
<div class="legend"><span><i></i> Sample index</span><span><i></i> Example target</span></div>
<p id="movement" class="intro"></p>
</section>
<section class="metrics" aria-label="Oracle outputs">
<article><p class="eyebrow">EXPERIMENTAL ESTIMATE</p><h3 id="prob">—</h3><div class="meter"><div id="bar" role="presentation"></div></div><p id="reason" role="status"></p></article>
<article><p class="eyebrow">CONFIRMED CALL</p><h3>Not connected</h3><p>This preview cannot issue confirmed calls, send alerts, or place trades.</p></article>
</section>
<footer>Atlas preview · Read-only · Not connected to the live scanner</footer>
</main></body></html>`;

const css = `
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
function draw(s){
  const values=s.series.filter(p=>Number.isFinite(p.value)).slice(-Number(by('range').value));
  const lo=Math.min(s.target,...values.map(p=>p.value))-7, hi=Math.max(s.target,...values.map(p=>p.value))+7;
  const x=i=>12+i*434/Math.max(1,values.length-1),y=v=>12+(hi-v)*145/(hi-lo);
  const svg=node('svg',{viewBox:'0 0 540 181','aria-hidden':'true'});
  const defs=node('defs');const grad=node('linearGradient',{id:'shade',x1:0,x2:0,y1:0,y2:1,gradientUnits:'objectBoundingBox'});
  grad.append(node('stop',{offset:'0%','stop-color':'#5ce0c2','stop-opacity':.3}),node('stop',{offset:'100%','stop-color':'#5ce0c2','stop-opacity':0}));defs.append(grad);svg.append(defs);
  for(let i=0;i<4;i++){const v=hi-(hi-lo)*i/3, yp=y(v);svg.append(node('line',{x1:12,x2:446,y1:yp,y2:yp,class:'grid'}), node('text',{x:455,y:yp+4,class:'axis'},dollars.format(v)));}
  const targetY=y(s.target);svg.append(node('line',{x1:12,x2:446,y1:targetY,y2:targetY,class:'target'}));
  if(values.length){
    const points=values.map((p,i)=>x(i)+','+y(p.value)).join(' ');
    svg.append(node('polygon',{points:x(0)+',157 '+points+' '+x(values.length-1)+',157',class:'fill'}),node('polyline',{points,class:'line'}),node('circle',{cx:x(values.length-1),cy:y(values.at(-1).value),r:4,class:'point'}));
    svg.append(node('text',{x:12,y:176,class:'axis'},'-'+(values.length-1)+'s'),node('text',{x:446,y:176,'text-anchor':'end',class:'axis'},'sample end'));
  }
  by('chart').replaceChildren(svg);
  by('chart').setAttribute('aria-label',s.label+' sample chart, target '+dollars.format(s.target)+', '+values.length+' points.');
}
function render(s){
  const live=s.mode==='live';
  by('explain').textContent=live?'Live Oracle · Read-only experimental estimates, not confirmed trade calls.':'Sample playback only. Not connected to live prices or trades.';
  by('status').textContent=s.label;
  by('status').dataset.tone=s.scenario==='stale'?'warn':'good';
  by('source').textContent=s.source;
  const last=s.series.at(-1);
  by('price').textContent=live?(s.value===null?'—':dollars.format(s.value)):(last?dollars.format(last.value):'—');
  by('movement').textContent='Example target: '+dollars.format(s.target)+(s.scenario==='stale'?' · Last sample held':'');
  by('prob').textContent=s.yes===null?'—':('YES '+s.yes+'% · NO '+(100-s.yes)+'%');
  by('bar').style.width=(s.yes??0)+'%';
  by('reason').textContent=s.reason;
  draw(s);
}
async function refresh(){
  activeRequest?.abort();clearTimeout(timer);clearTimeout(expires);
  const live=by('scenario').value==='live';
  if(live&&document.hidden)return;
  const controller=new AbortController();activeRequest=controller;
  try{
    const started=performance.now();
    const res=await fetch(live?'/admin/atlas/live?asset=BTC':'/admin/atlas/snapshot?scenario='+encodeURIComponent(by('scenario').value),{signal:controller.signal,cache:'no-store',credentials:'same-origin'});
    if(res.status===401){location.assign('/admin/');return;}
    if(!res.ok){
      if(live){by('status').textContent='WAKING / WAITING';by('prob').textContent='—';by('price').textContent='—';by('bar').style.width='0%';const problem=await res.json().catch(()=>null);if(activeRequest===controller)by('reason').textContent=typeof problem?.error==='string'?problem.error:'Waiting for fresh BTC data.';return;}
      throw Error();
    }
    const sample=await res.json();
    if(activeRequest===controller){
      if(!live){render(sample);return;}
      const valid=sample.status==='fresh'&&sample.valid_for_ms>performance.now()-started;
      const yes=valid&&sample.yes!==null?Math.round(sample.yes*100):null;
      render({...sample,yes,value:valid?sample.value:null,scenario:valid?'live':'stale',
        label:valid?'LIVE · '+(sample.transport==='rest'?'REST':'SOCKET'):'WAITING',
        source:sample.ticker,reason:valid?'Fresh official BTC index. Estimate is experimental.':'No fresh BTC observation.'});
      if(valid)expires=setTimeout(()=>{by('status').textContent='WAITING';by('price').textContent='—';
        by('prob').textContent='—';by('bar').style.width='0%';by('reason').textContent='Waiting for another fresh tick.';
      },Math.max(0,sample.valid_for_ms-(performance.now()-started)));
    }
  }catch(e){if(e.name!=='AbortError'&&activeRequest===controller){by('status').textContent='UNAVAILABLE';by('reason').textContent='Preview data could not load. Change a control to retry.';by('source').textContent='';by('price').textContent='—';by('prob').textContent='—';by('bar').style.width='0%';by('chart').replaceChildren();}}finally{if(live&&!document.hidden&&activeRequest===controller)timer=setTimeout(refresh,2500);}
}
by('scenario').addEventListener('change',refresh);
by('range').addEventListener('change',refresh);
document.addEventListener('visibilitychange',()=>{if(by('scenario').value==='live')refresh();});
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
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
  if(!['GET','HEAD'].includes(request.method))return Response.json({error:'Method not allowed'},{status:405,headers:{...headers,Allow:'GET, HEAD'}});
  const deliver=(content,type,status=200)=>new Response(request.method==='HEAD'?null:content,{status,headers:{...headers,'Content-Type':type}});
  const path=url.pathname;
  if(atlasPages.has(path))return deliver(html.replace('<!--live-option-->',liveEnabled?'<option value="live">Live Oracle · BTC</option>':''),'text/html; charset=utf-8');
  if(path===root+'atlas.css')return deliver(css,'text/css; charset=utf-8');
  if(path===root+'atlas.js')return deliver(js,'text/javascript; charset=utf-8');
  const model=sample(url.searchParams.get('scenario')??'socket');
  return model?deliver(JSON.stringify(model),'application/json; charset=utf-8'):deliver('{"error":"Unknown scenario"}','application/json; charset=utf-8',400);
}
