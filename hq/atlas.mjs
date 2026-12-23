import lightweightChartsJs from './lightweight-charts-source.mjs';
import {kalshiFee,kalshiNetEv,cappedQuarterKelly} from './atlas-live.mjs';

const root = '/admin/atlas/';
export const atlasPaths = new Set(['/admin/atlas', root, root+'index.html', root+'atlas.css', root+'atlas.js', root+'lightweight-charts.js', root+'spot', root+'snapshot']);
export const atlasPages = new Set(['/admin/atlas', root, root+'index.html']);

// Visualization only: 5s buckets of observed index ticks, not exchange OHLC bars.
export function chartPivots(samples){
  const buckets=new Map();
  for(const {time_ms,value} of samples){
    if(!Number.isFinite(time_ms)||!Number.isFinite(value)||value<=0)continue;
    const t=Math.floor(time_ms/5000);
    const b=buckets.get(t);
    if(b){b.high=Math.max(b.high,value);b.low=Math.min(b.low,value);}
    else buckets.set(t,{high:value,low:value});
  }
  const last=samples.at(-1);
  let support=null,resistance=null;
  if(!last||!Number.isFinite(last.time_ms)||!Number.isFinite(last.value))return {support,resistance};
  const newest=Math.floor(last.time_ms/5000);
  for(const [t,b] of buckets){
    if(t+1>=newest)continue; // Do not confirm against an unfinished right-hand bucket.
    const left=buckets.get(t-1),right=buckets.get(t+1);
    if(!left||!right)continue; // Never bridge a missing bucket.
    if(b.low<=last.value&&b.low<left.low&&b.low<right.low&&(support===null||b.low>support))support=b.low;
    if(b.high>=last.value&&b.high>left.high&&b.high>right.high&&(resistance===null||b.high<resistance))resistance=b.high;
  }
  return {support,resistance};
}

// Map Oracle/spot/sample ticks onto Lightweight Charts UTC seconds.
export function chartPoints(samples, timed, spot, windowSeconds, now=Date.now()){
  const series=(samples||[]).filter(p=>Number.isFinite(p.value));
  const end=timed?series.at(-1)?.time_ms:spot?series.at(-1)?.time:null;
  const values=timed||spot?series.filter(p=>Number.isFinite(end)&&end-(timed?p.time_ms:p.time)<windowSeconds*1000):series.slice(-windowSeconds);
  const points=[];
  for(let i=0;i<values.length;i++){
    const p=values[i], raw=timed?p.time_ms:spot?p.time:null;
    const time=Number.isFinite(raw)?Math.floor(raw/1000):Math.floor(now/1000)-(values.length-1-i);
    if(points.length){
      const prev=points.at(-1), prevRaw=timed?values[i-1].time_ms:spot?values[i-1].time:null;
      if((timed||spot)&&Number.isFinite(raw)&&Number.isFinite(prevRaw)&&raw-prevRaw>3000){
        const gap=prev.time+1;
        if(gap<time)points.push({time:gap});
      }
      if(time<=prev.time){
        if(prev.value!==undefined)prev.value=p.value;
        continue;
      }
    }
    points.push({time,value:p.value});
  }
  return {values,points};
}

const html = `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Project Atlas | Aztekk HQ</title><link rel="stylesheet" href="/admin/atlas/atlas.css"><script src="/admin/atlas/lightweight-charts.js" defer></script><script src="/admin/atlas/atlas.js" defer></script></head>
<body><div class="atlas-atmosphere" aria-hidden="true"><img id="themeImage" alt="" hidden></div><main>
<nav aria-label="Workspace"><a href="/admin/">← Aztekk HQ</a><span>OWNER WORKSPACE</span></nav>
<div class="modes"><button id="quick" aria-pressed="true">Quick chart</button><button id="full" aria-pressed="false">Full Atlas</button></div>
<section id="workspace" hidden aria-label="Atlas terminal"><header><div><p class="eyebrow">CRIMSON PROTOCOL</p><h1>Atlas <em>Terminal</em></h1><p class="intro">Native market scanner</p></div><span class="tag">PRIVATE HQ</span></header>
<aside id="terminalNote">Official Oracle index prices. Delayed prices never generate live estimates.</aside>
<div class="modes" aria-label="Terminal view"><button id="oracleTab" type="button" aria-pressed="true">Oracle scanner</button><button id="financeTab" type="button" aria-pressed="false">Finance 15m</button><button id="fomoTab" type="button" aria-pressed="false">FOMO Radar</button></div>
<div id="scanner" class="scan-grid" aria-label="Oracle markets"></div>
<section id="finance" hidden aria-label="Finance 15m">
<div class="controls"><label>Financial series<select id="financeSeries" disabled><option>Loading markets…</option></select></label><label>View<select id="financeMode"><option value="contracts">Active contracts</option><option value="results">Recent results</option></select></label></div>
<p id="financeState" class="intro" role="status"></p><div id="financeRows" class="scan-grid"></div></section>
<section id="fomo" hidden aria-label="FOMO Radar">
<div class="controls"><label>Pool filter<select id="fomoFilter"><option value="all">All Solana pools</option><option value="pump">Pump-related pools</option><option value="candidate">Screen matches</option></select></label></div>
<p id="fomoState" class="intro" role="status"></p><div id="fomoRows" class="scan-grid"></div></section>
<section class="card parity"><h2>Still in the old Atlas</h2><p class="intro">Paper positions, saved history and model research tools have not moved here yet. Their existing data is unchanged.</p>
<p><a href="https://projecy-atlas-vxdappvgjypyhjhqr8pl4t5.streamlit.app/" target="_blank" rel="noopener noreferrer">Open old Atlas separately ↗</a></p></section>
<footer>Atlas HQ · Read-only · No trade execution</footer></section>
<div id="quickView"><header><div><p class="eyebrow"><span class="signal"></span> CRIMSON PROTOCOL</p><h1>Project <em>Atlas</em></h1><p class="intro">Kalshi market forecasts</p></div><span class="tag">PRIVATE HQ</span></header>
<aside id="explain" aria-label="Preview disclosure"><strong>Connecting to BTC/USD…</strong></aside>
<section class="controls" aria-label="Chart controls">
<label>Data source<select id="scenario"><option value="spot">BTC/USD · Coinbase spot</option><!--live-option--><option value="eth">Oracle · ETH</option><option value="sol">Oracle · SOL</option><option value="xrp">Oracle · XRP</option><option value="socket">Sample · WebSocket</option><option value="rest">Sample · REST</option><option value="stale">Sample · Waiting</option></select></label>
<label>Chart window<select id="range"><option value="30">30 seconds</option><option value="60" selected>1 minute</option><option value="90">90 seconds</option></select></label>
</section>
<section class="card" aria-labelledby="chartHeading">
<div class="chart-header"><div><p class="eyebrow"><span id="pair">BTC / USD</span></p><h2 id="chartHeading">Kalshi · 15m</h2><strong id="price" class="price">—</strong><div id="age"></div></div><div class="feed"><span id="status" class="tag">LOADING</span><span id="earlyWarn" class="tag warn-badge" hidden>EARLY WARNING</span><p id="source">Preview data</p></div></div>
<div id="chart" role="img" aria-label="Sample BTC index chart"></div>
<div id="legend" class="legend"><span><i></i> Sample index</span><span><i></i> Example target</span></div>
<div id="levelTools" class="level-tools" hidden><label><input type="checkbox" id="levels" checked> Pivot levels</label><div id="levelLegend"></div><p class="intro">Chart only · Swing highs and lows from observed official index ticks in 5-second buckets. Not forecast inputs.</p></div>
<p id="movement" class="intro"></p>
<p class="intro tv-credit">Charting by TradingView Lightweight Charts™ · <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">tradingview.com</a></p>
</section>
<section class="metrics" aria-label="Oracle outputs">
<article><p class="eyebrow">EXPERIMENTAL ESTIMATE</p><h3 id="prob">—</h3><div class="meter"><div id="bar" role="presentation"></div></div><p id="reason" role="status"></p><p id="lastEstimate" class="intro held" hidden></p></article>
<article><p class="eyebrow">LIVE LEAN · EXPERIMENTAL</p><h3 id="lean">—</h3><p id="radar">No confirmed call</p></article>
<article><p class="eyebrow">CONTRACT CLOSE</p><h3 id="clock">—</h3><p id="gap"></p></article>
<article><p class="eyebrow">KALSHI · BID / ASK</p><p id="book">—</p><p id="edge" class="intro">EV / Kelly waiting for a live book</p><p id="kelly" class="intro"></p></article>
</section>
<section id="advisor" class="card advisor" aria-label="Call and Entry Advisor">
<div class="chart-header"><div><p class="eyebrow">ORACLE · READ ONLY</p><h2>Call &amp; Entry Advisor</h2></div><span id="advisorAction" class="tag advisor-pill">WAITING</span></div>
<p id="advisorLocked" class="advisor-locked">LOCKED: —</p>
<p id="advisorReasons" class="intro">Waiting for Oracle advisor fields.</p>
<p id="advisorFlow" class="intro">Kalshi flow waiting</p>
<p id="advisorHeld" class="intro held" hidden>Last known · delayed</p>
<div id="advisorFlags" class="advisor-flags" aria-label="Sit-out flags">
<span id="flagChopBox" class="tag advisor-flag" hidden>Chop box</span>
<span id="flagFlatOpen" class="tag advisor-flag" hidden>Flat open</span>
<span id="flagThinSession" class="tag advisor-flag" hidden>Thin session</span>
<span id="flagWideSpread" class="tag advisor-flag" hidden>Wide spread</span>
<span id="flagLowVolume" class="tag advisor-flag" hidden>Low volume</span>
</div>
</section>
<section id="prereversal" class="card radar" aria-label="Pre-reversal Radar">
<div class="chart-header"><div><p class="eyebrow">PRE-REVERSAL RADAR</p><h2>Early warning</h2></div><span id="earlyBadge" class="tag">IDLE</span></div>
<p id="radarState" class="intro">Radar idle · waiting for Oracle research fields.</p>
<div class="scan-grid" id="radarRows">
<article><p class="eyebrow">WARNING</p><h3 id="warnDir">Idle</h3><p id="warnScore">No warning score yet</p></article>
<article><p class="eyebrow">BOCPD</p><h3 id="bocpdScore">Idle</h3><p id="bocpdDetail">Regime-shift score idle</p></article>
<article><p class="eyebrow">DRIVERS</p><p id="radarDrivers">Absorption / exhaustion / CVD idle</p></article>
</div>
<p id="radarMeta" class="intro"></p>
</section>
<section id="leviathan" class="card parity" hidden aria-label="Leviathan shadow">
<h2>Leviathan</h2><p class="intro">Trade flow and pressure · Shadow only. Not part of Oracle’s probability.</p><div class="scan-grid" id="leviathanRows"></div>
</section><details id="diagnostics" class="card parity" hidden><summary>Oracle research layers</summary><p class="intro">A point-in-time read of the existing Oracle research models. These comparisons don’t change the live probability.</p>
<div class="modes"><button id="runDiagnostics" type="button">Read current research snapshot</button></div><p id="diagStatus" role="status" class="intro"></p><div id="diagRows" class="scan-grid"></div></details>
<footer>Atlas HQ · Read-only · No trade execution</footer></div>
<details class="appearance"><summary>Atlas appearance</summary><label>Private background <input id="themeFile" type="file" accept="image/png,image/gif,image/webp"></label><p id="themeStatus" class="intro" role="status">PNG, GIF or WebP, up to 750 KB. Saved only in this private dashboard.</p></details>
</main></body></html>`;

const css = `
.level-tools{margin-top:10px}.level-tools label{display:inline-flex;align-items:center;gap:8px;min-height:44px;color:#f8ecf0}.level-tools input{width:18px;height:18px}.level-tools p{margin:6px 0}.level-tools #levelLegend{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:.9rem}.level-support{color:#9bcbff}.level-resistance{color:#ffd898}.tv-credit{margin-top:8px}
.held,#prob.held,#lean.held,#clock.held,#gap.held,#book.held,#edge.held,#kelly.held,#radar.held,#advisorAction.held,#advisorLocked.held,#advisorReasons.held,#advisorFlow.held,.scan-price.held{color:#d0bfbf}#advisorHeld{color:#ffc477}#age.held{color:#ffc477}#price.held{color:#d0bfbf}.warn-badge{color:#ffd6a0;background:#38251b;border-color:#634c2b}.radar,.advisor{margin:12px 0}.radar h3,.advisor h2{margin:.4rem 0}.radar .scan-grid article{background:#1a1016}.advisor{border-color:#71394d;background:#1a1016}.advisor-locked{font:700 1.35rem ui-monospace,monospace;margin:.55rem 0 0}.advisor-pill[data-action=ENTER_YES]{color:#5ce0c2;background:#15332e;border-color:#315f53}.advisor-pill[data-action=ENTER_NO]{color:#ff8ca1;background:#3a1520;border-color:#8a3148}.advisor-pill[data-action=WAIT]{color:#ffd6a0;background:#38251b;border-color:#634c2b}.advisor-pill[data-action=SIT_OUT]{color:#d7c7a4;background:#2a2430;border-color:#6a5a48}.advisor-flags{display:flex;flex-wrap:wrap;gap:8px;margin-top:10px}.advisor-flag{color:#d7c7a4;background:#2a2430;border-color:#6a5a48}
[hidden]{display:none!important}.modes,.tools{display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin:12px 0}.modes button{cursor:pointer;color:#e7dce3;background:#1c1118;border:1px solid #492031;padding:12px 18px;font:600 14px system-ui;border-radius:12px}.modes button[aria-pressed=true]{background:#ac2346;border-color:#dc476a;color:white}.tools{justify-content:space-between}.tools a{color:#ffb7c7;font-size:14px}.scan-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:16px 0}.scan-price{font:700 1.25rem ui-monospace,monospace}.scan-grid p{font-size:.81rem}.scan-grid button{min-height:42px;border-radius:10px;border:1px solid #633247;background:#2d1723;color:#ffe5ee;padding:8px 12px;cursor:pointer}.scan-grid button:focus-visible{outline:2px solid #ff8ca1;outline-offset:3px}.parity{margin-top:12px}.scan-grid p{overflow-wrap:anywhere}.scan-grid details summary{cursor:pointer}#age{font:13px system-ui;color:#b6c4cd}#age.held{color:#ffc477}#price.held{color:#d0bfbf}

.atlas-atmosphere{position:fixed;inset:0;z-index:0;background:radial-gradient(ellipse at 8% 70%,#240b27 0%,transparent 56%),radial-gradient(ellipse at 90% 0%,#3e0c23 0%,transparent 48%),#09070b;pointer-events:none;overflow:hidden}.atlas-atmosphere img{width:100%;height:100%;object-fit:cover;object-position:37% 48%;opacity:.29;filter:sepia(.28) saturate(.76) contrast(1.15);animation:atlas-drift 19s ease-in-out infinite alternate}.atlas-atmosphere:after{content:'';position:absolute;inset:0;background:linear-gradient(90deg,#0e0711a0,#08070bbb 58%,#101929c9),repeating-linear-gradient(0deg,transparent 0 5px,#4ef0ff10 6px 7px);box-shadow:inset 0 0 180px #040307}main{position:relative;z-index:1}.appearance{margin:18px 0;color:#f1bdcc;font-size:.85rem}.appearance label{display:grid;gap:8px;margin:12px 0}.appearance summary{cursor:pointer}.appearance input{font:inherit;max-width:100%}@keyframes atlas-drift{from{transform:scale(1.01) translate3d(0,0,0)}to{transform:scale(1.08) translate3d(1%,1%,0)}}@media(prefers-reduced-motion:reduce){.atlas-atmosphere img{animation:none}.atlas-atmosphere img[data-animated=true]{visibility:hidden}}
:root{color-scheme:dark;font:16px system-ui,sans-serif;background:#09070b;color:#f8ecf0;--muted:#b9a5b2;--line:#3c2733;--red:#ff647f;--green:#5ce0c2}*{box-sizing:border-box}body{margin:0;background:radial-gradient(ellipse at 89% 0%,#360b20,transparent 45%),#09070b;min-height:100vh}main{max-width:1010px;margin:auto;padding:18px clamp(15px,4vw,44px)}nav,header,.chart-header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}nav{padding:12px 0 21px;border-bottom:1px solid var(--line);font-size:.82rem;color:var(--muted);letter-spacing:.04em}a{color:#ff8ca1;text-underline-offset:4px}header{margin:27px 0 20px}h1{font-size:clamp(2.45rem,8vw,4.5rem);line-height:1;margin:.2rem 0;letter-spacing:-.06em}em{font-style:normal;color:var(--red)}.eyebrow,.tag{font:700 .72rem ui-monospace,monospace;letter-spacing:.12em;color:#ff93a5;margin:0}.signal{display:inline-block;width:7px;height:7px;background:var(--red);border-radius:50%;box-shadow:0 0 12px #eb446c}.tag{display:inline-block;background:#34212d;border:1px solid #71394d;padding:8px 10px;border-radius:999px;white-space:nowrap}.intro,.feed p,article p,footer{color:var(--muted)}.intro{margin:.45rem 0 0}aside{background:#21121a;border:1px solid #633247;border-left:3px solid var(--red);border-radius:11px;padding:13px 14px;color:#f1c4d0;line-height:1.5}.controls{display:flex;flex-wrap:wrap;gap:12px;margin:18px 0}.controls label{display:grid;gap:6px;flex:1 1 145px;font-size:.82rem;color:var(--muted)}select{width:100%;min-height:44px;padding:10px;border:1px solid var(--line);border-radius:9px;background:#1b121b;font:inherit;color:#fff}a:focus-visible,select:focus-visible{outline:2px solid #ff8ca1;outline-offset:3px}.card,article{border:1px solid var(--line);border-radius:16px;background:#130d15;padding:clamp(13px,3vw,24px);min-width:0}h2{font-size:1.3rem;margin:.25rem 0}.price{font:700 clamp(1.8rem,7vw,2.7rem) ui-monospace,monospace}.feed p{font-size:.8rem;margin:8px 0}.feed [data-tone=good]{color:var(--green);background:#15332e;border-color:#315f53}.feed [data-tone=warn]{color:#ffd6a0;background:#38251b;border-color:#634c2b}#chart{min-height:280px;height:280px;margin-top:16px;position:relative}#chart a#tv-attr-logo{display:none}.legend{display:flex;gap:16px;flex-wrap:wrap;margin:11px 0;color:var(--muted);font-size:.75rem}.legend i{display:inline-block;width:11px;height:3px;background:var(--green);vertical-align:middle;margin-right:4px}.legend span+span i{background:var(--red)}.metrics{display:grid;grid-template-columns:1fr 1fr;gap:12px;margin:12px 0}.metrics h3{margin:.55rem 0}.metrics p:not(.eyebrow){font-size:.86rem;line-height:1.5;margin:.6rem 0 0}.meter{height:6px;background:#3c2534;border-radius:5px;overflow:hidden}.meter>div{height:100%;background:var(--green);width:0}footer{font-size:.75rem;padding:12px 0 24px}@media(max-width:520px){.metrics{grid-template-columns:1fr}.card{padding:12px}.chart-header{align-items:flex-start}.feed{margin-bottom:4px}h1{margin:.45rem 0}}
`;

const js = `
${chartPivots.toString()}
${chartPoints.toString()}
${kalshiFee.toString()}
${kalshiNetEv.toString()}
${cappedQuarterKelly.toString()}
const by=id=>document.getElementById(id);
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
const indexPrecision=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:5});
const indexed=v=>v<10?indexPrecision.format(v):dollars.format(v);
let activeRequest=null,timer=null,expires=null,freshUntil=0;
let historyPoints=new Map(), lastChart=null, tvChart=null, tvSeries=null, tvLines=[];
function disposeChart(){
  if(tvChart){try{tvChart.remove();}catch{} }
  tvChart=tvSeries=null;tvLines=[];
  by('chart').replaceChildren();
}
function renderTvChart(s,points,support,resistance){
  const lib=globalThis.LightweightCharts;
  if(!lib||typeof lib.createChart!=='function')return;
  if(!tvChart){
    by('chart').replaceChildren();
    tvChart=lib.createChart(by('chart'),{
      autoSize:true,
      layout:{background:{type:'solid',color:'#130d15'},textColor:'#c9b0be',attributionLogo:false,fontFamily:'ui-monospace, SFMono-Regular, Menlo, monospace'},
      grid:{vertLines:{color:'#3b2b36'},horzLines:{color:'#3b2b36'}},
      rightPriceScale:{borderColor:'#3c2733'},
      timeScale:{borderColor:'#3c2733',timeVisible:true,secondsVisible:true,rightOffset:2},
      crosshair:{vertLine:{color:'#ff93a5',labelBackgroundColor:'#ac2346'},horzLine:{color:'#ff93a5',labelBackgroundColor:'#ac2346'}}
    });
    tvSeries=tvChart.addSeries(lib.AreaSeries,{
      lineColor:'#5ce0c2',topColor:'rgba(92,224,194,.28)',bottomColor:'rgba(92,224,194,0)',
      lineWidth:2,priceLineVisible:false,lastValueVisible:true,
      priceFormat:{type:'price',precision:Number(s.target)<10?5:2,minMove:Number(s.target)<10?.00001:.01}
    });
  }
  tvSeries.applyOptions({
    lineColor:held?'#d0bfbf':'#5ce0c2',
    topColor:held?'rgba(208,191,191,.18)':'rgba(92,224,194,.28)',
    priceFormat:{type:'price',precision:Number(s.target)<10?5:2,minMove:Number(s.target)<10?.00001:.01}
  });
  tvSeries.setData(points);
  for(const line of tvLines)tvSeries.removePriceLine(line);
  tvLines=[];
  if(!s.spot&&Number.isFinite(s.target))tvLines.push(tvSeries.createPriceLine({price:s.target,color:'#ff647f',lineWidth:1,lineStyle:2,axisLabelVisible:true,title:'Target'}));
  if(support!==null)tvLines.push(tvSeries.createPriceLine({price:support,color:'#75baff',lineWidth:1,lineStyle:2,axisLabelVisible:true,title:'Support'}));
  if(resistance!==null)tvLines.push(tvSeries.createPriceLine({price:resistance,color:'#f6c46b',lineWidth:1,lineStyle:1,axisLabelVisible:true,title:'Resistance'}));
  tvChart.timeScale().fitContent();
}
function draw(s){
  lastChart=s;
  const windowSeconds=Number(by('range').value);
  const series=(s.series||[]).filter(p=>Number.isFinite(p.value));
  const timed=s.mode==='live'&&series.length&&series.every(p=>Number.isFinite(p.time_ms));
  const {values,points}=chartPoints(series,timed,!!s.spot,windowSeconds);
  const levelsVisible=!!timed&&by('levels').checked;
  const {support,resistance}=levelsVisible?chartPivots(values):{support:null,resistance:null};
  by('levelTools').hidden=s.mode!=='live'||!!s.spot;
  const legend=by('levelLegend');
  legend.hidden=!by('levels').checked;
  legend.replaceChildren();
  for(const [label,v,color] of [['Support',support,'support'],['Resistance',resistance,'resistance']]){
    if(v!==null){const el=document.createElement('span');el.className='level-'+color;el.textContent=label+' '+indexed(v);legend.append(el);}
  }
  if(levelsVisible&&support===null&&resistance===null)legend.textContent='No confirmed pivots in this window.';
  renderTvChart(s,points,support,resistance);
  by('chart').setAttribute('aria-label',s.spot?'Coinbase BTC/USD spot chart':(held?'Last known':s.label)+' chart, target '+dollars.format(s.target)+', '+values.length+' points.');
}
let lastEstimate=null;
function showLastEstimate(){
 const el=by('lastEstimate'), prior=lastEstimate;
 const visible=!!(prior&&prior.ticker===ticker&&closeAt>Date.now());
 el.hidden=!visible;
 el.textContent=visible?('Last estimate · '+new Date(prior.time).toLocaleTimeString()+' · YES '+prior.yes+'% / NO '+(100-prior.yes).toFixed(1)+'% · Not live'):'';
}
function render(s){
  const live=s.mode==='live';
  by('explain').textContent=live?'Live Oracle · Read-only experimental estimates, not confirmed trade calls.':'Sample playback only. Not connected to live prices or trades.';
  by('status').textContent=s.label;
  by('status').dataset.tone=s.scenario==='stale'?'warn':'good';
  by('source').textContent=s.source;
  const last=s.series.at(-1);
  by('price').textContent=live?(s.value===null?'—':indexed(s.value)):(last?indexed(last.value):'—');
  by('movement').textContent=(live?'Oracle target: ':'Example target: ')+indexed(s.target)+(s.scenario==='stale'?' · Last sample held':'');
  by('prob').textContent=s.yes===null?'—':('YES '+s.yes+'% · NO '+(100-s.yes).toFixed(1)+'%');
  by('bar').style.width=(s.yes??0)+'%';
  by('reason').textContent=s.reason;
  if(live&&s.yes===null)showLastEstimate();
  else{by('lastEstimate').hidden=true;by('lastEstimate').textContent='';}
  draw(s);
}
let ticks=[], lastMode='';
let bookTimer,clockTimer,holdTimer=null,lastFreshAt=0,lastBookText='',lastLean='',lastRadar='',lastGap='',lastEdge='',lastKelly='',lastAdvisor=null;
const HOLD_MS=20000;
const heldIds=['price','age','prob','lean','clock','gap','book','edge','kelly','radar','warnDir','warnScore','bocpdScore','bocpdDetail','radarDrivers','advisorAction','advisorLocked','advisorReasons','advisorFlow','advisorHeld'];
const advisorActionLabel={ENTER_YES:'ENTER YES',ENTER_NO:'ENTER NO',WAIT:'WAIT',SIT_OUT:'SIT OUT'};
const advisorLockedLabel={YES:'LOCKED: YES',NO:'LOCKED: NO',SIT_OUT:'LOCKED: SIT OUT'};
const sitOutFlagIds={chop_box:'flagChopBox',flat_open:'flagFlatOpen',thin_session:'flagThinSession',wide_spread:'flagWideSpread',low_volume:'flagLowVolume'};
function markHeld(on){
 for(const id of heldIds)by(id).classList.toggle('held',!!on);
}
function resetContract(){
 clearTimeout(bookTimer);clearInterval(clockTimer);
}
function clearContract(){
 resetContract();
 for(const id of ['clock','lean','radar','gap','book'])by(id).textContent='—';
 by('edge').textContent='EV / Kelly waiting for a live book';by('kelly').textContent='';
 lastBookText=lastLean=lastRadar=lastGap=lastEdge=lastKelly='';
 lastAdvisor=null;paintAdvisor(null,false);
}
function bookLine(b){
 const cents=v=>Number.isFinite(v)?(100*v).toFixed(1)+'¢':'—';
 if(!b||(!Number.isFinite(b.yes_bid)&&!Number.isFinite(b.yes_ask)&&!Number.isFinite(b.no_bid)&&!Number.isFinite(b.no_ask)))return '';
 return 'YES '+cents(b.yes_bid)+' / '+cents(b.yes_ask)+' · NO '+cents(b.no_bid)+' / '+cents(b.no_ask)+(b.volume?' · Vol '+b.volume:'');
}
function edgeQuote(yes,book,backendEv,backendKelly){
 if(Number.isFinite(yes)&&yes>1)yes=yes/100;
 if(!Number.isFinite(yes)||!book)return null;
 const yesAsk=book.yes_ask, noAsk=book.no_ask;
 const yesEv=Number.isFinite(backendEv?.yes)?backendEv.yes:kalshiNetEv(yes,yesAsk);
 const noEv=Number.isFinite(backendEv?.no)?backendEv.no:kalshiNetEv(1-yes,noAsk);
 const yesKelly=Number.isFinite(backendKelly?.yes)?Math.min(0.05,Math.max(0,backendKelly.yes>1?backendKelly.yes/100:backendKelly.yes)):cappedQuarterKelly(yes,yesAsk);
 const noKelly=Number.isFinite(backendKelly?.no)?Math.min(0.05,Math.max(0,backendKelly.no>1?backendKelly.no/100:backendKelly.no)):cappedQuarterKelly(1-yes,noAsk);
 if(yesEv===null&&noEv===null)return null;
 const pick=(yesEv??-Infinity)>=(noEv??-Infinity)?'YES':'NO';
 const stake=pick==='YES'?yesKelly:noKelly;
 const fmt=v=>Number.isFinite(v)?((v>=0?'+':'')+(100*v).toFixed(1)+'¢'):'—';
 return {text:'YES EV '+fmt(yesEv)+' · NO EV '+fmt(noEv)+' · net of fee',
  kelly:Number.isFinite(stake)?('Quarter-Kelly '+pick+' '+(100*stake).toFixed(2)+'% · cap 5%'):''};
}
function paintEdge(s,heldOn){
 const yes=Number.isFinite(s?.yes)?s.yes:(lastEstimate&&lastEstimate.ticker===ticker?lastEstimate.yes/100:null);
 const quote=edgeQuote(yes,s?.book&&Object.keys(s.book).length?s.book:null,s?.ev,s?.kelly);
 if(quote){
  lastEdge=quote.text;lastKelly=quote.kelly;
  by('edge').textContent=quote.text;by('kelly').textContent=quote.kelly;
 }else if(lastEdge){
  by('edge').textContent=lastEdge;by('kelly').textContent=lastKelly;
 }else{
  by('edge').textContent='EV / Kelly waiting for a live book';by('kelly').textContent='';
 }
 by('edge').classList.toggle('held',!!heldOn||!quote&&!!lastEdge);
 by('kelly').classList.toggle('held',!!heldOn||!quote&&!!lastKelly);
}
function paintRadar(s,heldOn){
 const pre=s?.pre_reversal, bocpd=s?.bocpd, early=!!(s?.early_warning||pre?.early_warning);
 const idle=!pre&&!bocpd&&!early&&s?.jump_share==null&&s?.lead_lag==null&&!s?.confirmed;
 by('earlyWarn').hidden=!early;
 by('earlyBadge').textContent=early?'EARLY WARNING':idle?'IDLE':'WATCH';
 by('earlyBadge').dataset.tone=early?'warn':idle?'':'good';
 if(idle){
  by('radarState').textContent=heldOn?'Last known · delayed':'Radar idle · waiting for Oracle research fields.';
  if(!heldOn){
   by('warnDir').textContent='Idle';by('warnScore').textContent='No warning score yet';
   by('bocpdScore').textContent='Idle';by('bocpdDetail').textContent='Regime-shift score idle';
   by('radarDrivers').textContent='Absorption / exhaustion / CVD idle';
   by('radarMeta').textContent='';
  }
 }else{
  const dir=pre?.target_side?('Toward '+pre.target_side):(s?.reversal||'Watching');
  by('warnDir').textContent=dir;
  by('warnScore').textContent=Number.isFinite(pre?.score)?('Warning score '+(100*pre.score).toFixed(0)+'%'):'Warning score pending';
  by('bocpdScore').textContent=Number.isFinite(bocpd?.score)?(100*bocpd.score).toFixed(0)+'%':'Idle';
  by('bocpdDetail').textContent=Number.isFinite(bocpd?.changepoint_probability)?('Changepoint '+(100*bocpd.changepoint_probability).toFixed(0)+'%'):'Regime-shift score idle';
  const drivers=[];
  const flow=s?.leviathan?.sources?.find(r=>r.status==='fresh')||s?.leviathan?.sources?.[0];
  if(flow?.absorption)drivers.push(flow.absorption);
  if(flow?.exhaustion)drivers.push(flow.exhaustion);
  if(flow?.divergence)drivers.push('CVD divergence');
  if(Number.isFinite(s?.jump_share))drivers.push('Jump share '+(100*s.jump_share).toFixed(0)+'%');
  if(Number.isFinite(s?.lead_lag))drivers.push('Lead-lag '+s.lead_lag.toFixed(2));
  by('radarDrivers').textContent=drivers.join(' · ')||'Absorption / exhaustion / CVD idle';
  const gates=s?.confirmed;
  by('radarMeta').textContent=[
   Number.isFinite(gates?.meta_label)?'Meta-label '+(100*gates.meta_label).toFixed(0)+'%':null,
   Number.isFinite(gates?.conformal_nonconformity)?'Conformal '+gates.conformal_nonconformity.toFixed(2):null,
   gates?.reversal_aware===true?'Reversal-aware gate':null,
   heldOn?'Last known · delayed':null
  ].filter(Boolean).join(' · ');
  by('radarState').textContent=early?'Early-warning conditions are present. Research only.':(heldOn?'Last known · delayed':'Radar watching · not a confirmed call.');
 }
 for(const id of ['warnDir','warnScore','bocpdScore','bocpdDetail','radarDrivers'])by(id).classList.toggle('held',!!heldOn);
}
function centsLabel(v,signed){
 if(!Number.isFinite(v))return '—';
 const n=v.toFixed(1)+'¢';
 return signed?(v>0?'+':'')+n:n;
}
function paintAdvisor(advisor,heldOn){
 if(!heldOn)lastAdvisor=advisor||null;
 else if(advisor)lastAdvisor=advisor;
 const shown=advisor||(heldOn?lastAdvisor:null);
 const action=by('advisorAction'), locked=by('advisorLocked'), reasons=by('advisorReasons'), flow=by('advisorFlow');
 if(!shown){
  action.textContent='WAITING';action.dataset.action='';
  locked.textContent='LOCKED: —';
  reasons.textContent='Waiting for Oracle advisor fields.';
  flow.textContent='Kalshi flow waiting';
  for(const id of Object.values(sitOutFlagIds))by(id).hidden=true;
  by('advisorHeld').hidden=true;
 }else{
  action.textContent=advisorActionLabel[shown.action]||'WAITING';
  action.dataset.action=shown.action||'';
  locked.textContent=advisorLockedLabel[shown.locked_call]||'LOCKED: —';
  reasons.textContent=(shown.reasons||[]).join(' · ')||'No advisor reasons yet';
  const mf=shown.market_flow||{};
  const bits=['YES drift '+centsLabel(mf.yes_drift_cents,true),'Spread '+centsLabel(mf.spread_cents,false),'Vol '+(Number.isFinite(mf.volume)?String(mf.volume):'—')];
  if(mf.smart_money==='YES'||mf.smart_money==='NO')bits.push('Smart-money '+mf.smart_money);
  flow.textContent=bits.join(' · ');
  const flags=shown.sit_out_flags||{};
  for(const [key,id] of Object.entries(sitOutFlagIds))by(id).hidden=flags[key]!==true;
  by('advisorHeld').hidden=!heldOn;
 }
 for(const id of ['advisorAction','advisorLocked','advisorReasons','advisorFlow','advisorHeld'])by(id).classList.toggle('held',!!heldOn&&!!shown);
}
function contract(s,elapsed){
 const end=performance.now()+(Number.isFinite(s.remaining)?s.remaining:0)-elapsed;
 const update=()=>{const t=Math.max(0,Math.ceil((end-performance.now())/1000));by('clock').textContent=Math.floor(t/60)+':'+String(t%60).padStart(2,'0')};
 if(Number.isFinite(s.remaining)){clearInterval(clockTimer);update();clockTimer=setInterval(update,500);by('clock').classList.toggle('held',false);}
 if(s.lean){lastLean=s.lean;by('lean').textContent=s.lean;by('lean').classList.toggle('held',false);}
 else if(lastLean){by('lean').textContent=lastLean;by('lean').classList.toggle('held',true);}
 if(s.reversal){lastRadar=s.reversal;by('radar').textContent=s.reversal;}
 else if(lastRadar)by('radar').textContent=lastRadar;
 else by('radar').textContent='No verified reversal reading';
 if(Number.isFinite(s.value)&&Number.isFinite(s.target)){
  lastGap=dollars.format(Math.abs(s.value-s.target))+(s.value===s.target?' at target':s.value>s.target?' above target':' below target');
  by('gap').textContent=lastGap;by('gap').classList.toggle('held',false);
 }else if(lastGap){by('gap').textContent=lastGap;by('gap').classList.toggle('held',true);}
 const line=bookLine(s.book);
 if(line){
  lastBookText=line;by('book').textContent=line;by('book').classList.toggle('held',false);
  clearTimeout(bookTimer);
  if(s.book?.ttl>elapsed)bookTimer=setTimeout(()=>{if(lastBookText){by('book').textContent=lastBookText;by('book').classList.toggle('held',true);}},s.book.ttl-elapsed);
 }else if(lastBookText){
  by('book').textContent=lastBookText;by('book').classList.toggle('held',true);
 }
 paintEdge({...s,yes:Number.isFinite(s.yes)?s.yes:(lastEstimate?lastEstimate.yes/100:null)},false);
 paintRadar(s,false);
 paintAdvisor(s.advisor,false);
}
let full=false, stamp=0, held=false, ticker='', closeAt=0;
const flowTimers=new Set();
function clearFlow(){
 for(const t of flowTimers)clearTimeout(t);
 flowTimers.clear();by('leviathan').hidden=true;by('leviathanRows').replaceChildren();
}
function drawFlow(flow,elapsed){
 clearFlow();
 if(!flow?.sources?.length||flow.mode!=='shadow')return;
 by('leviathan').hidden=false;
 const fmt=v=>Number.isFinite(v)?new Intl.NumberFormat('en-US',{maximumFractionDigits:1}).format(v):'—';
 for(const row of flow.sources){
  const cell=nodeText('article',''),title=nodeText('h3',row.exchange),line=nodeText('p','Waiting for fresh trade flow');
  cell.append(title,line);by('leviathanRows').append(cell);
  const ttl=row.valid_for_ms-elapsed;
  if(row.status!=='fresh'||!(ttl>0))continue;
  line.textContent='5s net flow: '+fmt(row.delta)+' '+row.unit+' · Large trades: '+fmt(row.large_count);
  const detail=nodeText('p',[row.absorption,row.exhaustion,row.divergence?'Flow/price divergence':null].filter(Boolean).join(' · '));
  if(detail.textContent)cell.append(detail);
  const t=setTimeout(()=>{flowTimers.delete(t);line.textContent='Waiting for fresh trade flow';detail.remove();},ttl);
  flowTimers.add(t);
 }
}
function age(){
 by('age').textContent=stamp?(held?'Last known · delayed · ':'As of ')+new Date(stamp).toLocaleTimeString()+' · '+Math.max(0,Math.floor((Date.now()-stamp)/1000))+'s ago':'';
}
function remember(time,old=false){
 stamp=time;held=old;
 for(const id of ['age','price'])by(id).classList.toggle('held',old);
 age();
}
function pause(reason){
 holdReading(reason);
}
function holdReading(reason){
 clearTimeout(expires);
 if(!ticker||!lastFreshAt||Date.now()-lastFreshAt>HOLD_MS){
  if(lastFreshAt&&Date.now()-lastFreshAt>HOLD_MS){clearReading(reason||'No fresh data for 20s.');return;}
  resetContract();remember(stamp,true);
  by('status').textContent=stamp?'DELAYED':'WAITING';
  by('status').dataset.tone='warn';
  if(!lastEstimate){by('prob').textContent='—';by('bar').style.width='0%';}
  by('reason').textContent=reason;
  showLastEstimate();
  return;
 }
 remember(stamp,true);markHeld(true);
 by('status').textContent='DELAYED';
 by('status').dataset.tone='warn';
 by('reason').textContent=reason||'Last known · delayed';
 if(lastEstimate&&lastEstimate.ticker===ticker){
  by('prob').textContent='YES '+lastEstimate.yes+'% · NO '+(100-lastEstimate.yes).toFixed(1)+'%';
  by('bar').style.width=lastEstimate.yes+'%';
 }
 if(lastLean)by('lean').textContent=lastLean;
 if(lastBookText)by('book').textContent=lastBookText;
 if(lastGap)by('gap').textContent=lastGap;
 if(lastEdge){by('edge').textContent=lastEdge;by('kelly').textContent=lastKelly;}
 if(lastAdvisor)paintAdvisor(lastAdvisor,true);
 else paintAdvisor(null,true);
 showLastEstimate();
 if(stamp)by('chart').setAttribute('aria-label','Delayed chart · last known '+by('price').textContent);
 if(stamp)by('movement').textContent='Last known · delayed';
 clearTimeout(holdTimer);
 holdTimer=setTimeout(()=>clearReading('No fresh data for 20s.'),Math.max(0,HOLD_MS-(Date.now()-lastFreshAt)));
}
function expireLive(){
 // Keep the current reading on screen while the next poll is already in flight.
 if(activeRequest&&performance.now()<freshUntil+1500){expires=setTimeout(expireLive,50);return;}
 holdReading('Waiting for another fresh tick.');
}
function livePollDelay(){
 if(held&&!stamp)return 4000;
 const left=freshUntil-performance.now();
 if(!Number.isFinite(left)||left<=0)return 0;
 return Math.min(1000,Math.max(0,left-300));
}
setInterval(()=>{
 if(full)return;
 if(closeAt&&Date.now()>=closeAt)clearReading('Contract closed. Waiting for the next market.');
 else age();
},1000);
function clearReading(reason){
 lastEstimate=null;showLastEstimate();
 clearFlow();clearTimeout(holdTimer);holdTimer=null;lastFreshAt=0;markHeld(false);
 historyPoints.clear();ticks=[];lastChart=null;by('levelTools').hidden=true;remember(0);ticker='';closeAt=0;
 clearContract();
 by('price').textContent=by('prob').textContent='—';
 by('bar').style.width='0%';disposeChart();
 by('movement').textContent=by('source').textContent='';
 by('reason').textContent=reason;by('status').textContent='WAITING';
 by('status').dataset.tone='warn';
 paintRadar(null,false);by('earlyWarn').hidden=true;
 lastAdvisor=null;paintAdvisor(null,false);
}
async function refresh(){
  activeRequest?.abort();activeRequest=null;clearTimeout(timer);
 if(full)return;
  const mode=by('scenario').value,spot=mode==='spot',live=['live','eth','sol','xrp'].includes(mode)||spot;
 const asset=spot||mode==='live'||!live?'BTC':mode.toUpperCase();by('pair').textContent=asset+(spot?' / USD':' / INDEX');
 if(lastMode!==mode){clearTimeout(expires);clearReading('Connecting…');clearDiagnostics();}
 by('diagnostics').hidden=!live||spot;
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
      clearTimeout(expires);if(live){clearFlow();pause('Retrying…');const problem=await res.json().catch(()=>null);if(activeRequest===controller)by('reason').textContent=typeof problem?.error==='string'?[problem.error,problem.reason].filter(Boolean).join(' · '):'Waiting for fresh market data.';return;}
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
 const series=ticks;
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
      if(ticker&&sample.ticker&&ticker!==sample.ticker)clearReading('New market');
      ticker=sample.ticker||ticker;
      // Display only. Never count retained points toward model warmup.
      for(const p of sample.series||[])if(Number.isFinite(p.time_ms))historyPoints.set(p.time_ms,p);
      const end=Math.max(stamp,...historyPoints.keys());
      for(const t of historyPoints.keys())if(end-t>=90000)historyPoints.delete(t);
      if(historyPoints.size)sample.series=[...historyPoints.values()].sort((a,b)=>a.time_ms-b.time_ms);
      closeAt=Date.now()+sample.remaining-(performance.now()-started);
      drawFlow(sample.leviathan,performance.now()-started);
      if(!valid||sample.source_ms<stamp){
        const prev=sample.series.at(-1);
        if(prev&&prev.time_ms>stamp){
          remember(prev.time_ms,true);by('price').textContent=dollars.format(prev.value);
          by('source').textContent=ticker;draw({...sample,label:'Last known'});
        }
        holdReading('Waiting for a fresh official index.');return;
      }
      remember(sample.source_ms);
      lastFreshAt=Date.now();clearTimeout(holdTimer);markHeld(false);
      const yes=valid&&sample.yes!==null?Math.round(sample.yes*1000)/10:null;
      if(yes!==null&&closeAt>Date.now())lastEstimate={ticker,time:sample.source_ms,yes};
      const heldEstimate=yes===null&&lastEstimate&&lastEstimate.ticker===ticker;
      const shownYes=heldEstimate?lastEstimate.yes:yes;
      render({...sample,yes:shownYes,value:valid?sample.value:null,scenario:valid?'live':'stale',
        label:valid?'LIVE · '+(sample.transport==='rest'?'REST':'SOCKET'):'WAITING',
        source:sample.ticker,reason:heldEstimate?'Last known · delayed':valid?(yes===null?(sample.warmup!=null?'Warming up · '+sample.warmup+' / 30 ticks':'Waiting for verified forecast inputs.'):'Experimental forecast · Not a confirmed call.'):'Waiting for a fresh official index.'});
      if(heldEstimate){by('prob').classList.toggle('held',true);by('lean').classList.toggle('held',true);}
      if(valid)contract({...sample,yes:sample.yes??(lastEstimate?lastEstimate.yes/100:null),lean:sample.lean||lastLean||null},performance.now()-started);
      else holdReading('Waiting for a fresh official index.');
      if(valid){
        const left=Math.max(0,sample.valid_for_ms-(performance.now()-started));
        freshUntil=performance.now()+left;
        expires=setTimeout(expireLive,left);
      }
    }
  }catch(e){if(activeRequest===controller){clearFlow();pause('Feed unavailable. Retrying…');}}finally{clearTimeout(timeout);if(live&&!document.hidden&&activeRequest===controller)timer=setTimeout(refresh,spot?2500:livePollDelay());}
}
const watchAssets={BTC:'live',ETH:'eth',SOL:'sol',XRP:'xrp'};
const scanCards={};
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
    scanCards[asset]={price,status,time,stamp:0,expiry:null,contract:'',controller:null,timer:null};
  }
}
function stopScanner(){
 for(const c of Object.values(scanCards)){
  clearTimeout(c.timer);c.timer=null;
  c.controller?.abort();c.controller=null;
  clearTimeout(c.expiry);
  c.status.textContent=c.stamp?'Delayed · updates paused':'Waiting for official index';
 }
}
async function refreshMarket(asset){
 const c=scanCards[asset];
 if(!c||!full||document.hidden||terminalView!=='oracle')return;
 clearTimeout(c.timer);c.timer=null;
 c.controller?.abort();
 const ctl=new AbortController();c.controller=ctl;
 const start=performance.now();
 const deadline=setTimeout(()=>ctl.abort(),6500);
 try{
  const res=await fetch('/admin/atlas/live?asset='+asset,{signal:ctl.signal,cache:'no-store',credentials:'same-origin'});
  if(c.controller!==ctl)return;
  if(res.status===401){location.assign('/admin/');return;}
  if(!res.ok){const problem=await res.json().catch(()=>null);throw Error(problem?.error==='Backend authorization unavailable'?'Backend connection needs attention':'Waiting for official index');}
  const data=await res.json(),left=data.valid_for_ms-(performance.now()-start);
  if(c.controller!==ctl)return;
  if(data.ticker&&c.contract&&data.ticker!==c.contract){
   c.stamp=0;
   if(c.price.textContent&&c.price.textContent!=='—'){c.price.classList.toggle('held',true);c.status.textContent='Last known · delayed';}
  }
  c.contract=data.ticker||c.contract;
  if(data.asset!==asset||data.status!=='fresh'||!(left>0)||!Number.isFinite(data.value)||!Number.isFinite(data.source_ms)||data.source_ms<c.stamp)throw Error('Waiting for official index');
  c.stamp=data.source_ms;c.price.textContent=dollars.format(data.value);c.price.classList.toggle('held',false);
  c.time.textContent='Index updated '+new Date(c.stamp).toLocaleTimeString();
  c.status.textContent='LIVE · '+(data.transport==='rest'?'official REST':'official live feed');
  clearTimeout(c.expiry);
  c.expiry=setTimeout(()=>{c.price.classList.toggle('held',true);c.status.textContent='Last known · delayed';},left);
 }catch(err){if(c.controller===ctl){clearTimeout(c.expiry);const heldPrice=c.price.textContent&&c.price.textContent!=='—';if(heldPrice)c.price.classList.toggle('held',true);c.status.textContent=heldPrice||c.stamp?'Last known · delayed':err?.message==='Backend connection needs attention'?err.message:'Waiting for official index';}}
 finally{
  clearTimeout(deadline);
  if(c.controller===ctl&&full&&!document.hidden&&terminalView==='oracle')c.timer=setTimeout(()=>refreshMarket(asset),1000);
 }
}
function runScanner(){
 if(!full||document.hidden||terminalView!=='oracle')return;
 setupScanner();
 for(const asset of Object.keys(scanCards))if(!scanCards[asset].controller&&!scanCards[asset].timer)refreshMarket(asset);
}
let terminalView='oracle',financeCtl=null,financeTimer=null,financeCatalog=false;
function nodeText(tag,value){const e=document.createElement(tag);e.textContent=value;return e;}
function stopFinance(){clearTimeout(financeTimer);financeCtl?.abort();financeCtl=null;}
function setTerminal(view){
 terminalView=view;
 for(const k of ['oracle','finance','fomo'])by(k+'Tab').setAttribute('aria-pressed',String(k===view));
 by('scanner').hidden=view!=='oracle';by('finance').hidden=view!=='finance';by('fomo').hidden=view!=='fomo';
 by('terminalNote').textContent=view==='finance'?'Kalshi Financials · Read-only quotes and finalized results. No forecast without a verified settlement reference.':view==='fomo'?'Solana discovery, not buy signals. This view never submits orders.':'Official Oracle index prices. Delayed prices never generate live estimates.';
 stopScanner();stopFinance();stopFomo();
 if(view==='finance')runFinance();else if(view==='fomo')runFomo();else runScanner();
}
function financeDate(s){return Number.isFinite(Date.parse(s))?new Date(s).toLocaleString():'—';}
function money(v){return Number.isFinite(v)?(v*100).toFixed(1)+'¢':'—';}
async function runFinance(clear=false){
 if(!full||document.hidden||terminalView!=='finance')return;
 stopFinance();const ctl=new AbortController();financeCtl=ctl;
 if(clear)by('financeRows').replaceChildren();
 async function read(q=''){
  const r=await fetch('/admin/atlas/finance'+q,{signal:ctl.signal,cache:'no-store',credentials:'same-origin'});
  if(r.status===401){location.assign('/admin/');throw Error();}
  if(!r.ok)throw Error();
  return r.json();
 }
 const timeout=setTimeout(()=>ctl.abort(),24000);
 try{
  const selector=by('financeSeries');
  if(!financeCatalog){
   by('financeState').textContent='Loading Kalshi Financials…';
   const data=await read();if(financeCtl!==ctl)return;
   const options=data.series.map(r=>{const e=nodeText('option',r.title+' · '+r.group);e.value=r.ticker;return e;});
   if(!options.length){by('financeState').textContent='No 15-minute financial series available.';return;}
   selector.replaceChildren(...options);selector.disabled=false;financeCatalog=true;
  }
  const series=selector.value, mode=by('financeMode').value;
  if(!series)return;
  const data=await read('?series='+encodeURIComponent(series)+'&view='+mode);if(financeCtl!==ctl)return;
  const rows=data[mode]||[];
  by('financeState').textContent=rows.length?'Source: Kalshi · '+(mode==='results'?'Finalized results':'REST snapshot, not a live stream'):'No '+(mode==='results'?'finalized results':'active 15-minute contracts')+' for this series.';
  by('financeRows').replaceChildren(...rows.map(r=>{
   const card=nodeText('article','');card.append(nodeText('h2',r.title||r.ticker));
   if(mode==='results')card.append(nodeText('p','Outcome: '+(r.outcome||'—')),nodeText('p','Finalized: '+financeDate(r.finalized)),nodeText('p','Official value: '+(r.official_value||'—')));
   else{
    card.append(nodeText('p',r.status+' · '+financeDate(r.observed)),nodeText('p','YES '+money(r.yes_bid)+' / '+money(r.yes_ask)+' · NO '+money(r.no_bid)+' / '+money(r.no_ask)),nodeText('p','Closes: '+financeDate(r.close)));
    if(r.method||r.rules){const more=nodeText('details','');more.append(nodeText('summary','Settlement rules'),nodeText('p',r.method),nodeText('p',r.reference),nodeText('p',r.rules),nodeText('p',r.secondary_rules));card.append(more);}
   }
   return card;
  }));
 }catch{if(financeCtl===ctl){by('financeRows').replaceChildren();by('financeState').textContent='Finance data unavailable. Retrying…';}}
 finally{clearTimeout(timeout);if(financeCtl===ctl&&full&&!document.hidden)financeTimer=setTimeout(runFinance,15000);}
}
by('oracleTab').onclick=()=>setTerminal('oracle');by('financeTab').onclick=()=>setTerminal('finance');
by('financeSeries').onchange=()=>runFinance(true);by('financeMode').onchange=()=>runFinance(true);
let fomoCtl=null,fomoTimer=null,fomoExpire=null;
function stopFomo(){clearTimeout(fomoTimer);clearTimeout(fomoExpire);fomoCtl?.abort();fomoCtl=null;by('fomoRows').replaceChildren();}
async function runFomo(){
 if(!full||document.hidden||terminalView!=='fomo')return;
 stopFomo();const ctl=new AbortController();fomoCtl=ctl;const timeout=setTimeout(()=>ctl.abort(),14000);
 by('fomoState').textContent='Discovering Solana pools…';
 try{
  const res=await fetch('/admin/atlas/fomo?filter='+encodeURIComponent(by('fomoFilter').value),{signal:ctl.signal,cache:'no-store',credentials:'same-origin'});
  if(res.status===401){location.assign('/admin/');return;}
  if(!res.ok)throw Error();
  const data=await res.json();if(fomoCtl!==ctl)return;
  by('fomoState').textContent=(data.status==='partial'?'Partial feed · ':'')+data.pools.length+' shown · '+data.counts.candidate+' screen matches · '+financeDate(data.as_of);
  by('fomoRows').replaceChildren(...data.pools.map(r=>{
   const card=nodeText('article','');const number=(v,s)=>Number.isFinite(v)?new Intl.NumberFormat('en-US',{notation:'compact',maximumFractionDigits:2}).format(v)+s:'—';
   card.append(nodeText('h2',r.name||'Solana pool'),nodeText('p',r.reason+' · '+r.source),nodeText('p','5m move: '+number(r.move,'%')+' · Liquidity: '+number(r.liquidity,' USD')),nodeText('p','Pool: '+r.address));
   return card;
  }));
  fomoExpire=setTimeout(()=>{if(fomoCtl===ctl){by('fomoRows').replaceChildren();by('fomoState').textContent='Radar snapshot expired. Waiting for fresh results.';}},Math.max(0,90000-(Date.now()-Date.parse(data.as_of))));
 }catch{if(fomoCtl===ctl)by('fomoState').textContent='No current Radar data. Retrying…';}
 finally{clearTimeout(timeout);if(fomoCtl===ctl&&full&&!document.hidden)fomoTimer=setTimeout(runFomo,60000);}
}
by('fomoTab').onclick=()=>setTerminal('fomo');by('fomoFilter').onchange=()=>runFomo();
let diagCtl=null;
function clearDiagnostics(){
 diagCtl?.abort();diagCtl=null;by('diagRows').replaceChildren();by('diagStatus').textContent='';
}
async function runDiagnostics(){
 const mode=by('scenario').value,asset=mode==='live'?'BTC':mode.toUpperCase();
 if(!Object.hasOwn(watchAssets,asset)||full)return;
 clearDiagnostics();const ctl=new AbortController();diagCtl=ctl;
 const start=performance.now(),deadline=setTimeout(()=>ctl.abort(),6000);
 by('diagStatus').textContent='Reading a fresh official forecast…';
 try{
  const response=await fetch('/admin/atlas/diagnostics?asset='+asset,{signal:ctl.signal,credentials:'same-origin',cache:'no-store'});
  if(response.status===401){location.assign('/admin/');return;}
  if(!response.ok)throw Error();
  const d=await response.json();if(diagCtl!==ctl)return;
  const ttl=d.valid_for_ms-(performance.now()-start);
  if(d.asset!==asset||!(ttl>0))throw Error();
  const overview=nodeText('article',''),models=nodeText('article',''),quality=nodeText('article','');
  overview.append(nodeText('h3','Official input'),nodeText('p',d.reference+' · '+d.transport),nodeText('p','Journal: '+d.confirmed_call));
  models.append(nodeText('h3','Model comparison'));
  for(const [label,value] of Object.entries(d.models))models.append(nodeText('p',label+': '+(Number.isFinite(value)?(100*value).toFixed(2)+'% YES':'Waiting')));
  quality.append(nodeText('h3','Feed quality'),nodeText('p','Official window samples: '+(d.window_observations??'—')),nodeText('p','Receipt lag: '+(Number.isFinite(d.receipt_lag_ms)?Math.round(d.receipt_lag_ms)+' ms':'—')));
  const cards=d.layers.map(r=>{const a=nodeText('article','');a.append(nodeText('h3',r.name),nodeText('p',r.quality||'Independently reported'),nodeText('p',r.implication),nodeText('p',r.validation));return a;});
  if(d.measured.length){
   const factors=nodeText('article',''),details=nodeText('details','');details.append(nodeText('summary','Measured factors'));
   for(const v of d.measured)details.append(nodeText('p',v.name+': '+(v.value??'—')+(v.role?' · '+v.role:'')));
   factors.append(details);cards.unshift(factors);
  }
  by('diagRows').replaceChildren(overview,models,quality,...cards);
  by('diagStatus').textContent='Research snapshot · '+new Date(d.source_ms).toLocaleTimeString()+' · Not a live or confirmed call';
 }catch{if(diagCtl===ctl)by('diagStatus').textContent='No fresh official forecast is available yet. Try again when the live estimate returns.';}
 finally{clearTimeout(deadline);}
}
by('runDiagnostics').onclick=runDiagnostics;
function toggle(next){
 if(full===next)return;
 full=next;
 by('quickView').hidden=full;by('workspace').hidden=!full;
 by('quick').setAttribute('aria-pressed',String(!full));by('full').setAttribute('aria-pressed',String(full));
 if(full){clearDiagnostics();clearFlow();pause('Paused');refresh();setTerminal(terminalView);}
 else{stopFomo();stopFinance();stopScanner();refresh();}
}
by('quick').onclick=()=>toggle(false);by('full').onclick=()=>toggle(true);
by('scenario').addEventListener('change',refresh);
for(const id of ['range','levels'])by(id).addEventListener('change',()=>{if(lastChart)draw(lastChart);});
document.addEventListener('visibilitychange',()=>{if(!full)refresh();else if(document.hidden){stopScanner();stopFinance();stopFomo();}else setTerminal(terminalView);});
const themeImg=by('themeImage'),themeStatus=by('themeStatus');
themeImg.onload=()=>{themeImg.hidden=false;};
themeImg.onerror=()=>{themeImg.hidden=true;};
themeImg.src='/admin/atlas/background';
by('themeFile').onchange=async()=>{
 const choice=by('themeFile').files?.[0];if(!choice)return;
 if(choice.size>768000){themeStatus.textContent='Choose an image under 750 KB.';return;}
 themeStatus.textContent='Saving the private background…';
 try{
  const r=await fetch('/admin/atlas/background',{method:'PUT',signal:AbortSignal.timeout(12000),credentials:'same-origin',headers:{'Content-Type':choice.type},body:choice});
  if(r.status===401){location.assign('/admin/');return;}
  if(!r.ok){const info=await r.json().catch(()=>null);throw Error(info?.error||'Background could not be saved.');}
  const imgType=(await r.json()).type;themeImg.dataset.animated=String(imgType!=='image/png');themeImg.src='/admin/atlas/background?updated='+Date.now();themeStatus.textContent='Background saved to private Atlas HQ.';
 }catch(e){themeStatus.textContent=e?.message||'Background could not be saved.';}
};
const media=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)');
if(media?.matches){themeImg.dataset.animated='true';}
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
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; frame-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
  if(!['GET','HEAD'].includes(request.method))return Response.json({error:'Method not allowed'},{status:405,headers:{...headers,Allow:'GET, HEAD'}});
  const deliver=(content,type,status=200)=>new Response(request.method==='HEAD'?null:content,{status,headers:{...headers,'Content-Type':type}});
  const path=url.pathname;
  if(atlasPages.has(path))return deliver(html.replace('<!--live-option-->','<option value="live">Oracle · BTC index</option>'),'text/html; charset=utf-8');
  if(path===root+'spot')return spotPrice(headers);
  if(path===root+'atlas.css')return deliver(css,'text/css; charset=utf-8');
  if(path===root+'atlas.js')return deliver(js,'text/javascript; charset=utf-8');
  if(path===root+'lightweight-charts.js')return deliver(lightweightChartsJs,'text/javascript; charset=utf-8');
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

