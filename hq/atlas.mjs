import lightweightChartsJs from './lightweight-charts-source.mjs';
import {kalshiFee,kalshiNetEv,cappedQuarterKelly} from './atlas-live.mjs';
import {classifyHoliday} from './atlas-atmosphere.mjs';

const root = '/admin/atlas/';
export const atlasPaths = new Set(['/admin/atlas', root, root+'index.html', root+'atlas.css', root+'atlas.js', root+'atlas-intro-boot.js', root+'lightweight-charts.js', root+'spot', root+'snapshot']);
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

export function confirmationPassed(confirmed){
  return confirmed?.eligible===true||confirmed?.confirmed===true||confirmed?.pass===true||confirmed?.status==='eligible';
}
export function tradeCallLabel(action,confirmed){
  if(action==='WAIT')return 'WAIT';
  if(action==='SIT_OUT')return 'SIT OUT';
  const side=action==='ENTER_YES'?'YES':action==='ENTER_NO'?'NO':null;
  if(!side)return 'WAITING';
  const pass=confirmationPassed(confirmed)&&(!confirmed?.pick||confirmed.pick===side);
  return (pass?'CONFIRMED ':'CALL ')+side;
}
export function maxPlusEvAskCents(pSide){
  if(!Number.isFinite(pSide)||pSide<=0||pSide>=1)return null;
  let best=null;
  for(let a=1;a<=99;a++){
    const price=a/100;
    const fee=Math.ceil(0.07*price*(1-price)*100)/100;
    if(pSide-price-fee>0)best=a;
  }
  return best;
}
export function clampBankrollUsd(value){
  const n=Number(value);
  if(!Number.isFinite(n))return 500;
  return Math.min(1000000,Math.max(10,n));
}
export function suggestedTicketSize(bankroll,kelly,ask){
  const fraction=Math.min(0.05,Math.max(0,Number(kelly)||0));
  const stakeUsd=clampBankrollUsd(bankroll)*fraction;
  const contracts=Number.isFinite(ask)&&ask>0?Math.floor(stakeUsd/ask):0;
  return {stakeUsd,contracts,fraction};
}
export function kalshiMarketUrl(asset){
  const series={BTC:'kxbtc15m',ETH:'kxeth15m',SOL:'kxsol15m',XRP:'kxxrp15m'}[String(asset||'BTC').toUpperCase()]||'kxbtc15m';
  return 'https://kalshi.com/markets/'+series;
}
export function livePollDelay(held=false,stamp=0){
  if(held&&!stamp)return 4000;
  if(held)return 1500;
  return 1000;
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

export const atlasBgVideoSrc='/media/atlas-bg.mp4';

const html = `<!doctype html>
<html lang="en" data-fx="on"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><meta name="referrer" content="strict-origin-when-cross-origin"><title>Project Atlas | Aztekk HQ</title><link rel="stylesheet" href="/admin/atlas/atlas.css"><script src="/admin/atlas/lightweight-charts.js" defer></script><script src="/admin/atlas/atlas.js" defer></script></head>
<body><div id="atlasIntro" class="atlas-intro" hidden role="dialog" aria-modal="true" aria-labelledby="atlasIntroTitle" aria-describedby="atlasIntroStatus">
<div class="atlas-intro-grid" aria-hidden="true"></div>
<div class="atlas-intro-vignette" aria-hidden="true"></div>
<div class="atlas-intro-scan" aria-hidden="true"></div>
<div class="atlas-intro-stage">
<span class="atlas-intro-corner atlas-intro-corner-tl" aria-hidden="true"></span>
<span class="atlas-intro-corner atlas-intro-corner-tr" aria-hidden="true"></span>
<span class="atlas-intro-corner atlas-intro-corner-bl" aria-hidden="true"></span>
<span class="atlas-intro-corner atlas-intro-corner-br" aria-hidden="true"></span>
<div class="atlas-intro-card">
<svg class="atlas-intro-emblem" viewBox="0 0 80 80" width="72" height="72" aria-hidden="true" focusable="false">
<circle class="atlas-intro-orbit atlas-intro-orbit-outer" cx="40" cy="40" r="34" fill="none" stroke="rgba(142,182,255,.58)" stroke-width="1.15" stroke-dasharray="7 5"/>
<circle class="atlas-intro-orbit atlas-intro-orbit-inner" cx="40" cy="40" r="23.5" fill="none" stroke="rgba(61,220,151,.78)" stroke-width="1.35" stroke-dasharray="38 110"/>
<circle class="atlas-intro-reticle" cx="40" cy="40" r="13.5" fill="none" stroke="#E8EEF8" stroke-width="1.25" stroke-dasharray="86" stroke-dashoffset="86"/>
<path d="M40 7.5v11M40 61.5v11M7.5 40h11M61.5 40h11" fill="none" stroke="rgba(214,228,255,.82)" stroke-width="1.15"/>
<circle cx="40" cy="40" r="2.15" fill="#8EB6FF"/>
</svg>
<p class="atlas-intro-kicker">PROJECT ORACLE</p>
<h1 id="atlasIntroTitle" class="atlas-intro-title">ATLAS TERMINAL</h1>
<p class="atlas-intro-sub">Private HQ · Kalshi 15m Signal Desk</p>
<p class="atlas-intro-brand">AZTEKK HQ</p>
<p id="atlasIntroBadge" class="atlas-intro-badge" data-state="booting">BOOTING</p>
<ol class="atlas-intro-checks" aria-label="Atlas boot telemetry">
<li id="atlasIntroVideo" class="atlas-intro-check is-wait"><span class="atlas-intro-check-name">Video Background</span><span class="atlas-intro-check-state" id="atlasIntroVideoState">Checking…</span></li>
<li id="atlasIntroOracle" class="atlas-intro-check is-wait"><span class="atlas-intro-check-name">Oracle Engine</span><span class="atlas-intro-check-state" id="atlasIntroOracleState">Syncing…</span></li>
<li id="atlasIntroPaper" class="atlas-intro-check is-wait"><span class="atlas-intro-check-name">Paper Engine</span><span class="atlas-intro-check-state" id="atlasIntroPaperState">Queued</span></li>
<li id="atlasIntroFx" class="atlas-intro-check is-wait"><span class="atlas-intro-check-name">FX &amp; Atmosphere</span><span class="atlas-intro-check-state" id="atlasIntroFxState">Loading…</span></li>
</ol>
<div class="atlas-intro-rail">
<div class="atlas-intro-bar" aria-hidden="true"><span id="atlasIntroBarFill" class="atlas-intro-bar-fill" data-p="0"></span></div>
<p class="atlas-intro-pct"><span id="atlasIntroPct">0%</span></p>
</div>
<p id="atlasIntroStatus" class="atlas-intro-status">Booting Atlas…</p>
<button type="button" id="atlasIntroSkip" class="atlas-intro-skip">Skip</button>
</div>
</div>
</div>
<script src="/admin/atlas/atlas-intro-boot.js"></script>
<div id="fxLayer" aria-hidden="true"></div><div class="atlas-atmosphere" aria-hidden="true"><video id="bgVideo" class="atlas-bg-video" autoplay muted loop playsinline preload="metadata" aria-hidden="true" tabindex="-1"><source src="/media/atlas-bg.mp4" type="video/mp4"></video><div class="atlas-scrim"></div><img id="themeImage" alt="" hidden></div><main>
<header class="topbar" aria-label="Atlas command bar">
<a class="brand" href="/admin/">Aztekk HQ</a>
<div class="asset-pills" role="tablist" aria-label="Oracle assets">
<button type="button" class="asset-pill" data-mode="live" aria-pressed="true">BTC</button>
<button type="button" class="asset-pill" data-mode="eth" aria-pressed="false">ETH</button>
<button type="button" class="asset-pill" data-mode="sol" aria-pressed="false">SOL</button>
<button type="button" class="asset-pill" data-mode="xrp" aria-pressed="false">XRP</button>
</div>
<div class="top-tools">
<span id="connOrb" class="conn-orb" data-tone="warn" title="Connection status" aria-hidden="true"></span>
<label class="pill-select">Source<select id="scenario"><option value="spot">BTC/USD · Coinbase spot</option><!--live-option--><option value="eth">Oracle · ETH</option><option value="sol">Oracle · SOL</option><option value="xrp">Oracle · XRP</option><option value="socket">Sample · WebSocket</option><option value="rest">Sample · REST</option><option value="stale">Sample · Waiting</option></select></label>
<label class="pill-select">Window<select id="range"><option value="30">30 seconds</option><option value="60" selected>1 minute</option><option value="90">90 seconds</option></select></label>
<button type="button" id="chimeToggle" class="chime-toggle" aria-pressed="false">Chime: Off</button>
<button type="button" id="fxToggle" class="chime-toggle fx-toggle" aria-pressed="true">FX: Holiday</button>
<button type="button" id="bgToggle" class="chime-toggle bg-toggle" aria-pressed="true">BG: Video</button>
</div>
</header>
<section id="scanner" class="scan-strip" aria-label="Multi-asset advisor scanner"></section>
<div class="modes"><button id="quick" aria-pressed="true">Quick chart</button><button id="full" aria-pressed="false">Full Atlas</button></div>
<section id="workspace" hidden aria-label="Atlas terminal"><header class="workspace-head"><div><p class="eyebrow">PROJECT ORACLE</p><h1>Atlas Terminal</h1><p class="intro">Native market scanner</p></div><span class="tag">PRIVATE HQ</span></header>
<aside id="terminalNote">Official Oracle index prices. Delayed prices never generate live estimates.</aside>
<div class="modes" aria-label="Terminal view"><button id="oracleTab" type="button" aria-pressed="true">Oracle scanner</button><button id="financeTab" type="button" aria-pressed="false">Finance 15m</button><button id="fomoTab" type="button" aria-pressed="false">FOMO Radar</button></div>
<p class="intro" id="workspaceScanNote">Live BTC, ETH, SOL and XRP advisor tiles stay in the scanner strip above.</p>
<section id="finance" hidden aria-label="Finance 15m">
<div class="controls"><label>Financial series<select id="financeSeries" disabled><option>Loading markets…</option></select></label><label>View<select id="financeMode"><option value="contracts">Active contracts</option><option value="results">Recent results</option></select></label></div>
<p id="financeState" class="intro" role="status"></p><div id="financeRows" class="scan-grid"></div></section>
<section id="fomo" hidden aria-label="FOMO Radar">
<section id="fomoPaper" class="card paper-card" aria-label="Solana FOMO Paper Bot">
<div class="chart-header"><div><p class="eyebrow">$0 SIM · NO WALLET KEYS</p><h2>Solana FOMO Paper Bot ($500 Sim)</h2></div><span id="fomoPaperTag" class="tag num">PAPER</span></div>
<p id="fomoPaperState" class="intro" role="status">Virtual cash starts at $500. Entries wait for the token safety gate.</p>
<div class="score-grid paper-grid">
<article><p class="eyebrow">VIRTUAL CASH</p><h3 id="fomoPaperCash" class="num">$500.00</h3></article>
<article><p class="eyebrow">EQUITY</p><h3 id="fomoPaperEquity" class="num">$500.00</h3></article>
<article><p class="eyebrow">TOTAL P&amp;L</p><h3 id="fomoPaperPnl" class="num">$0.00</h3></article>
<article><p class="eyebrow">OPEN POSITIONS</p><h3 id="fomoPaperOpenCount" class="num">0</h3></article>
</div>
<div id="fomoPaperOpen" class="paper-list" aria-label="Open FOMO paper positions"></div>
<div id="fomoPaperClosed" class="paper-list" aria-label="Closed FOMO paper trades"></div>
<div id="fomoPaperRugs" class="paper-list" aria-label="Rugs dodged"></div>
<button type="button" id="fomoPaperReset" class="replay-open">Reset $500</button>
</section>
<div class="controls"><label>Pool filter<select id="fomoFilter"><option value="all">All Solana pools</option><option value="pump">Pump-related pools</option><option value="candidate">Screen matches</option></select></label></div>
<p id="fomoState" class="intro" role="status"></p><div id="fomoRows" class="scan-grid"></div></section>
<section class="card parity"><h2>Still in the old Atlas</h2><p class="intro">Paper positions, saved history and model research tools have not moved here yet. Their existing data is unchanged.</p>
<p><a href="https://projecy-atlas-vxdappvgjypyhjhqr8pl4t5.streamlit.app/" target="_blank" rel="noopener noreferrer">Open old Atlas separately ↗</a></p></section>
<footer>Atlas HQ · Trade signals · Manual execution on Kalshi</footer></section>
<div id="quickView">
<div class="page-kicker"><p class="eyebrow">PROJECT ORACLE</p><h1>Atlas</h1><p class="intro">Kalshi 15-minute trade calls · manual execution</p></div>
<aside id="explain" aria-label="Preview disclosure"><strong>Connecting to BTC/USD…</strong></aside>
<div class="bento">
<section class="card chart-card bento-chart" id="chartCard" aria-labelledby="chartHeading">
<div class="chart-header"><div><p class="eyebrow"><span id="pair">BTC / USD</span></p><h2 id="chartHeading">Kalshi · 15m</h2><strong id="price" class="price">—</strong><div id="age"></div></div>
<div class="kpi-row"><div class="kpi"><span>Delta vs target</span><strong id="gap" class="num">—</strong></div><div class="kpi"><span>Contract close</span><strong id="clock" class="num">—</strong></div></div>
<div class="feed"><span id="status" class="tag">LOADING</span><span id="earlyWarn" class="tag warn-badge" hidden>EARLY WARNING</span><p id="source">Preview data</p></div></div>
<div id="chart" role="img" aria-label="Sample BTC index chart"></div>
<div id="legend" class="legend"><span><i></i> Sample index</span><span><i></i> Example target</span></div>
<div id="levelTools" class="level-tools" hidden><label><input type="checkbox" id="levels" checked> Support / resistance</label><div id="levelLegend"></div><p class="intro">Chart only · Swing highs and lows from observed official index ticks in 5-second buckets. Not forecast inputs.</p></div>
<p id="movement" class="intro"></p>
<p class="intro tv-credit">Charting by TradingView Lightweight Charts™ · <a href="https://www.tradingview.com/" target="_blank" rel="noopener noreferrer">tradingview.com</a></p>
</section>
<section id="advisor" class="card advisor bento-advisor" aria-label="Call and Entry Advisor">
<div class="chart-header"><div><p class="eyebrow">LIVE TRADE CALL</p><h2>Call &amp; Entry Advisor</h2></div><span id="advisorAction" class="tag advisor-pill">WAITING</span></div>
<p id="advisorLocked" class="advisor-locked">LOCKED: —</p>
<div class="metrics" aria-label="Oracle outputs">
<article><p class="eyebrow">MODEL PROBABILITY</p><h3 id="prob" class="num">—</h3><div class="meter"><div id="bar" role="presentation"></div></div><p id="reason" role="status"></p><p id="lastEstimate" class="intro held" hidden></p></article>
<article><p class="eyebrow">LIVE BIAS</p><h3 id="lean">—</h3><p id="radar">Watching live bias</p></article>
<article><p class="eyebrow">NET EV / QUARTER-KELLY</p><p id="edge" class="intro num">EV / Kelly waiting for a live book</p><p id="kelly" class="intro num"></p></article>
<article><p class="eyebrow">KALSHI · BID / ASK</p><p id="book" class="num">—</p></article>
</div>
<div id="tradeTicket" class="trade-ticket" aria-label="Live trade call ticket">
<div class="ticket-metrics">
<article><p class="eyebrow">ENTRY ASK</p><strong id="ticketAsk" class="num">—</strong></article>
<article><p class="eyebrow">MAX +EV ASK</p><strong id="ticketCeiling" class="num">—</strong></article>
<article><p class="eyebrow">SUGGESTED STAKE</p><strong id="ticketStake" class="num">—</strong></article>
</div>
<div class="ticket-actions">
<label class="bankroll-field">Bankroll ($)<input id="atlasBankroll" type="number" min="10" max="1000000" step="1" inputmode="decimal" value="500"></label>
<a id="kalshiLink" class="kalshi-open" href="https://kalshi.com/markets/kxbtc15m" target="_blank" rel="noopener noreferrer">Open on Kalshi</a>
</div>
<p id="ticketGates" class="intro ticket-gates" hidden></p>
</div>
<p id="advisorReasons" class="intro">Waiting for Oracle advisor fields.</p>
<div id="advisorFlow" class="flow-pills intro">Kalshi flow waiting</div>
<p id="advisorHeld" class="intro held" hidden>Last known · delayed</p>
<div id="advisorFlags" class="advisor-flags" aria-label="Sit-out flags">
<span id="flagChopBox" class="tag advisor-flag" hidden>Chop box</span>
<span id="flagFlatOpen" class="tag advisor-flag" hidden>Flat open</span>
<span id="flagThinSession" class="tag advisor-flag" hidden>Thin session</span>
<span id="flagWideSpread" class="tag advisor-flag" hidden>Wide spread</span>
<span id="flagLowVolume" class="tag advisor-flag" hidden>Low volume</span>
</div>
</section>
<section id="scoreboard" class="card scoreboard bento-score" aria-label="Live Verified Scoreboard">
<div class="chart-header"><div><p class="eyebrow">KALSHI SETTLED</p><h2>Live Verified Scoreboard</h2></div><span id="scoreboardRate" class="tag num">—</span></div>
<p id="scoreboardState" class="intro" role="status">Waiting for first resolved cycle</p>
<div class="score-grid">
<article><p class="eyebrow">WIN RATE</p><h3 id="scoreboardWinRate" class="num">—</h3></article>
<article><p class="eyebrow">RESOLVED</p><h3 id="scoreboardResolved" class="num">0</h3></article>
<article><p class="eyebrow">SIT-OUT SKIPS</p><h3 id="scoreboardSitOuts" class="num">0</h3></article>
<article><p class="eyebrow">STREAK</p><h3 id="scoreboardStreak" class="num">0</h3></article>
</div>
<div id="scoreboardRecent" class="outcome-row" aria-label="Last eight cycle outcomes"></div>
<button type="button" id="latestReplay" class="replay-open" hidden>Latest replay</button>
</section>
<section id="paperTrader" class="card paper-card bento-paper" aria-label="Paper Auto-Trader">
<div class="chart-header"><div><p class="eyebrow">$0 SIM · KALSHI 15M</p><h2>Paper Auto-Trader ($500 Sim)</h2></div><span id="paperTag" class="tag num">PAPER</span></div>
<p id="paperState" class="intro" role="status">Quarter-Kelly paper fills lock with ENTER calls. No real-money execution.</p>
<div class="score-grid paper-grid">
<article><p class="eyebrow">VIRTUAL BALANCE</p><h3 id="paperBalance" class="num">$500.00</h3></article>
<article><p class="eyebrow">NET P&amp;L / ROI</p><h3 id="paperPnl" class="num">$0.00 · 0%</h3></article>
<article><p class="eyebrow">MAX DRAWDOWN</p><h3 id="paperDrawdown" class="num">$0.00</h3></article>
<article><p class="eyebrow">OPEN / SETTLED</p><h3 id="paperTrades" class="num">0 / 0</h3></article>
</div>
<div id="paperRecent" class="paper-list" aria-label="Recent paper fills"></div>
<button type="button" id="paperReset" class="replay-open">Reset $500</button>
</section>
<section id="prereversal" class="card radar bento-radar" aria-label="Pre-reversal Radar">
<div class="chart-header"><div><p class="eyebrow">PRE-REVERSAL RADAR</p><h2>Early warning</h2></div><span id="earlyBadge" class="tag">IDLE</span></div>
<p id="radarState" class="intro">Radar idle · waiting for Oracle research fields.</p>
<div class="scan-grid" id="radarRows">
<article><p class="eyebrow">WARNING</p><h3 id="warnDir">Idle</h3><p id="warnScore">No warning score yet</p></article>
<article><p class="eyebrow">BOCPD</p><h3 id="bocpdScore" class="num">Idle</h3><div class="meter bocpd-meter"><div id="bocpdBar" role="presentation"></div></div><p id="bocpdDetail">Regime-shift score idle</p></article>
<article><p class="eyebrow">DRIVERS</p><p id="radarDrivers">Absorption / exhaustion / CVD idle</p></article>
</div>
<p id="radarMeta" class="intro"></p>
<p id="radarBook" class="intro num">Kalshi bid/ask waiting · book age —</p>
</section>
</div>
<aside id="replayDrawer" class="replay-drawer" hidden aria-label="Round Replay">
<div class="chart-header"><div><p class="eyebrow">ROUND REPLAY</p><h2 id="replayTitle">Cycle path</h2></div><button type="button" id="replayClose">Close</button></div>
<div class="replay-kpis">
<span id="replayCall" class="tag">Call —</span>
<span id="replayAsk" class="tag num">Ask —</span>
<span id="replayEv" class="tag num">EV —</span>
<span id="replaySettle" class="tag">Settlement —</span>
</div>
<svg id="replayChart" class="replay-chart" viewBox="0 0 640 240" role="img" aria-label="Round replay chart"></svg>
<p id="replayState" class="intro">Select a settled cycle to replay the 15-minute path.</p>
</aside>
<section id="leviathan" class="card parity" hidden aria-label="Leviathan shadow">
<h2>Leviathan</h2><p class="intro">Trade flow and pressure · Shadow only. Not part of Oracle’s probability.</p><div class="scan-grid" id="leviathanRows"></div>
</section><details id="diagnostics" class="card parity" hidden><summary>Oracle research layers</summary><p class="intro">A point-in-time read of the existing Oracle research models. These comparisons don’t change the live probability.</p>
<div class="modes"><button id="runDiagnostics" type="button">Read current research snapshot</button></div><p id="diagStatus" role="status" class="intro"></p><div id="diagRows" class="scan-grid"></div></details>
<footer>Atlas HQ · Trade signals · Manual execution on Kalshi</footer></div>
<details class="appearance"><summary>Atlas appearance</summary><label>Private background <input id="themeFile" type="file" accept="image/png,image/gif,image/webp"></label><p id="themeStatus" class="intro" role="status">PNG, GIF or WebP, up to 750 KB. Saved only in this private dashboard.</p></details>
</main>
<aside id="paperGui" class="paper-gui" data-open="false" data-desk="oracle" aria-label="Paper Trader HUD">
<button type="button" id="paperGuiToggle" class="paper-gui-pill" aria-expanded="false" aria-controls="paperGuiPanel">
<span id="paperGuiDot" class="paper-gui-dot" data-on="true" aria-hidden="true"></span>
<span class="paper-gui-kicker">PAPER</span>
<strong id="paperGuiBalance" class="num">$500.00</strong>
<span id="paperGuiPnl" class="num" data-tone="muted">+$0.00</span>
<span class="paper-gui-chevron" aria-hidden="true"></span>
</button>
<div id="paperGuiPanel" class="paper-gui-panel" hidden>
<div class="paper-gui-head"><p class="eyebrow">$0 SIM · PAPER TRADER</p><span id="paperGuiStatus" class="tag">AUTO ON</span></div>
<p id="paperGuiBg" class="intro" role="status">BG runner · waiting</p>
<div class="paper-gui-tabs" role="tablist" aria-label="Paper desks">
<button type="button" id="paperGuiTabOracle" class="paper-gui-tab" aria-pressed="true">Oracle 15m</button>
<button type="button" id="paperGuiTabFomo" class="paper-gui-tab" aria-pressed="false">FOMO Sol</button>
</div>
<div class="paper-gui-stats">
<article><p class="eyebrow">BALANCE</p><strong id="paperGuiStatBalance" class="num">$500.00</strong></article>
<article><p class="eyebrow">NET P&amp;L / ROI</p><strong id="paperGuiStatPnl" class="num">+$0.00 · 0%</strong></article>
<article><p class="eyebrow">WIN RATE</p><strong id="paperGuiStatWin" class="num">0/0</strong></article>
<article><p class="eyebrow">OPEN</p><strong id="paperGuiStatOpen" class="num">0</strong></article>
<article><p class="eyebrow">MAX DD</p><strong id="paperGuiStatDd" class="num">$0.00</strong></article>
</div>
<div id="paperGuiOracleControls" class="paper-gui-controls">
<button type="button" id="paperGuiAuto" class="paper-gui-auto" aria-pressed="true">Auto-Paper: ON</button>
<div class="paper-gui-size" role="group" aria-label="Oracle sizing mode">
<button type="button" id="paperGuiKelly" class="paper-gui-chip" aria-pressed="true">Quarter-Kelly (5% cap)</button>
<button type="button" id="paperGuiFixed" class="paper-gui-chip" aria-pressed="false">Fixed Stake</button>
</div>
<div id="paperGuiStakes" class="paper-gui-stakes" hidden>
<button type="button" class="paper-gui-chip" data-stake="10" aria-pressed="false">$10</button>
<button type="button" class="paper-gui-chip" data-stake="25" aria-pressed="true">$25</button>
<button type="button" class="paper-gui-chip" data-stake="50" aria-pressed="false">$50</button>
</div>
<div class="paper-gui-presets" role="group" aria-label="Oracle bankroll presets">
<button type="button" class="paper-gui-chip" data-paper-preset="100">$100</button>
<button type="button" class="paper-gui-chip" data-paper-preset="500">$500</button>
<button type="button" class="paper-gui-chip" data-paper-preset="1000">$1,000</button>
<button type="button" id="paperGuiReset" class="paper-gui-chip">Reset</button>
</div>
</div>
<div id="paperGuiFomoControls" class="paper-gui-controls" hidden>
<button type="button" id="paperGuiFomoAuto" class="paper-gui-auto" aria-pressed="true">Auto-Paper: ON</button>
<div class="paper-gui-fomo-meta">
<span id="paperGuiFomoCash" class="num">Cash $500.00</span>
<span id="paperGuiFomoEquity" class="num">Equity $500.00</span>
<span id="paperGuiFomoRugs" class="num">Rugs dodged 0</span>
</div>
<div class="paper-gui-presets" role="group" aria-label="FOMO bankroll presets">
<button type="button" class="paper-gui-chip" data-fomo-preset="100">$100</button>
<button type="button" class="paper-gui-chip" data-fomo-preset="500">$500</button>
<button type="button" class="paper-gui-chip" data-fomo-preset="1000">$1,000</button>
<button type="button" id="paperGuiFomoReset" class="paper-gui-chip">Reset</button>
</div>
</div>
<details id="paperGuiBrain" class="paper-gui-brain">
<summary>Brain &amp; Arena</summary>
<div class="paper-gui-brain-meta">
<span id="paperGuiBrainStatus" class="tag">CALIBRATING</span>
<p id="paperGuiBrainCalib" class="intro">Waiting for brain readout</p>
</div>
<div id="paperGuiArena" class="paper-gui-arena" aria-label="Shadow strategy arena"></div>
</details>
<div id="paperGuiFeed" class="paper-gui-feed" aria-label="Recent paper activity"></div>
</div>
</aside>
</body></html>`;

const css = `
:root{color-scheme:dark;--bg:#090B0E;--card:rgba(10,14,22,.24);--card-2:rgba(10,14,22,.22);--line:rgba(255,255,255,.36);--text:#F8FAFC;--muted:#D5DEEA;--emerald:#3DDC97;--rose:#FF6B8A;--amber:#F5C16C;--slate:#C5CEDB;--focus:#8EB6FF;--glass:rgba(10,14,22,.24);--glass-btn:linear-gradient(180deg,rgba(255,255,255,.16) 0%,rgba(255,255,255,.05) 42%,rgba(255,255,255,.02) 55%,rgba(255,255,255,.07) 100%);font:16px/1.45 system-ui,-apple-system,Segoe UI,sans-serif;background:transparent;color:var(--text)}
*{box-sizing:border-box}[hidden]{display:none!important}
html{background:#090B0E}
body{margin:0;min-height:100vh;background:transparent;color:var(--text);text-shadow:0 1px 3px rgba(0,0,0,.65)}
.atlas-atmosphere{position:fixed;inset:0;z-index:0;pointer-events:none;overflow:hidden;isolation:isolate;contain:paint;background:radial-gradient(ellipse at 12% -10%,rgba(61,220,151,.08),transparent 42%),radial-gradient(ellipse at 90% 0%,rgba(142,182,255,.07),transparent 38%),#090B0E}
.atlas-atmosphere video.atlas-bg-video,.atlas-bg-video{position:absolute;inset:0;z-index:0;width:100%;height:100%;object-fit:cover;pointer-events:none;border:0;background:transparent}
.atlas-scrim{position:absolute;inset:0;z-index:1;pointer-events:none;background:radial-gradient(ellipse at center,rgba(5,7,11,.10) 0%,rgba(5,7,11,.26) 55%,rgba(5,7,11,.44) 100%)}
.atlas-atmosphere img{position:relative;z-index:1;width:100%;height:100%;object-fit:cover;opacity:.16;filter:saturate(.7) contrast(1.05)}
main{position:relative;z-index:3;max-width:1280px;margin:auto;padding:16px clamp(14px,3vw,28px) 32px}
a{color:#D6E4FF;text-underline-offset:3px}a:focus-visible,button:focus-visible,select:focus-visible,input:focus-visible,summary:focus-visible{outline:2px solid var(--focus);outline-offset:3px}
.topbar{display:flex;align-items:center;gap:12px;flex-wrap:wrap;padding:10px 12px;border:1px solid rgba(255,255,255,.38);border-radius:20px;background:rgba(10,14,22,.26);backdrop-filter:blur(12px) saturate(145%);-webkit-backdrop-filter:blur(12px) saturate(145%);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 0 18px rgba(255,255,255,.08)}
.brand{font-weight:700;letter-spacing:-.03em;color:var(--text);text-decoration:none;padding:8px 10px}
.asset-pills,.top-tools,.modes,.kpi-row,.score-grid,.outcome-row,.advisor-flags,.flow-pills{display:flex;flex-wrap:wrap;gap:8px;align-items:center}
.asset-pills{margin-right:auto}
.asset-pill,.chime-toggle,.modes button,.scan-strip button{cursor:pointer;border:1px solid rgba(255,255,255,.28);background:var(--glass-btn);color:#F8FAFC;border-radius:999px;min-height:40px;padding:8px 14px;font:650 13px system-ui}
.asset-pill[aria-pressed=true],.modes button[aria-pressed=true],.chime-toggle[aria-pressed=true]{background:linear-gradient(180deg,rgba(186,214,255,.34) 0%,rgba(142,182,255,.16) 46%,rgba(142,182,255,.08) 100%);border-color:rgba(186,214,255,.5);color:#fff;box-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 0 16px rgba(142,182,255,.28)}
.conn-orb{width:10px;height:10px;border-radius:50%;background:var(--slate);box-shadow:0 0 0 4px rgba(154,166,184,.12)}
.conn-orb[data-tone=good]{background:var(--emerald);box-shadow:0 0 12px rgba(61,220,151,.55)}
.conn-orb[data-tone=warn]{background:var(--amber);box-shadow:0 0 12px rgba(245,193,108,.4)}
.pill-select{display:grid;gap:4px;font-size:.72rem;color:var(--muted)}
select{min-height:40px;padding:8px 10px;border:1px solid rgba(255,255,255,.28);border-radius:12px;background:var(--glass-btn);color:#F8FAFC;font:inherit;backdrop-filter:blur(8px) saturate(150%);-webkit-backdrop-filter:blur(8px) saturate(150%);box-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 0 12px rgba(255,255,255,.08)}
.page-kicker{margin:18px 0 8px}.page-kicker h1,.workspace-head h1{margin:.15rem 0;font-size:clamp(1.8rem,4vw,2.6rem);letter-spacing:-.05em}
.eyebrow,.tag{font:700 .7rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;color:var(--muted);margin:0}
.tag{display:inline-flex;align-items:center;background:rgba(10,14,22,.26);border:1px solid rgba(255,255,255,.32);padding:7px 10px;border-radius:999px;white-space:nowrap;color:var(--text);backdrop-filter:blur(8px) saturate(140%);-webkit-backdrop-filter:blur(8px) saturate(140%)}
.intro,.feed p,article p,footer,.kpi span{color:var(--muted)}.intro{margin:.45rem 0 0}
aside{background:rgba(10,14,22,.24);border:1px solid rgba(255,255,255,.36);border-radius:16px;padding:12px 14px;color:#F8FAFC;line-height:1.5}
.scan-strip{display:grid;grid-template-columns:1fr;gap:10px;margin:14px 0}
.scan-strip article,.card,article{border:1px solid rgba(255,255,255,.36);border-radius:18px;background:rgba(10,14,22,.24);padding:14px 16px;min-width:0}
.card,.scan-strip article,aside,.replay-drawer,.appearance{background:rgba(10,14,22,.24);backdrop-filter:blur(10px) saturate(140%);-webkit-backdrop-filter:blur(10px) saturate(140%);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 0 18px rgba(255,255,255,.08)}
.scan-strip article{background:rgba(10,14,22,.22);display:grid;gap:8px;cursor:pointer;padding:12px 14px}
.scan-strip h2{margin:0;font-size:.82rem;letter-spacing:.08em;color:var(--muted)}
.scan-strip .scan-status,.scan-strip article>p:not(.scan-prob),.scan-strip button{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}
.scan-strip article{position:relative}
.scan-price,.price,.num,#clock,#gap,#prob,#lean,#book,#edge,#kelly,#ticketAsk,#ticketCeiling,#ticketStake,#scoreboardRate,#scoreboardWinRate,#scoreboardResolved,#scoreboardSitOuts,#scoreboardStreak,#paperBalance,#paperPnl,#paperDrawdown,#paperTrades,#fomoPaperCash,#fomoPaperEquity,#fomoPaperPnl,#fomoPaperOpenCount,#paperGuiBalance,#paperGuiPnl,#paperGuiStatBalance,#paperGuiStatPnl,#paperGuiStatWin,#paperGuiStatOpen,#paperGuiStatDd,#paperGuiFomoCash,#paperGuiFomoEquity,#paperGuiFomoRugs,.advisor-locked{font-variant-numeric:tabular-nums;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.scan-price{font-weight:700;font-size:1.2rem}
.scan-prob{color:var(--muted);font-size:.85rem;margin:0}
.scan-pill{justify-self:start}
.bento{display:grid;grid-template-columns:1fr;gap:12px}
.chart-header,.workspace-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;flex-wrap:wrap}
.kpi-row{gap:18px;margin-top:8px}
.kpi{display:grid;gap:2px;min-width:128px}.kpi span{font-size:.72rem;letter-spacing:.08em;text-transform:uppercase}.kpi strong{font-size:1.05rem}
.price{display:block;font-weight:750;font-size:clamp(1.8rem,5vw,2.6rem);letter-spacing:-.04em}
#chart{min-height:280px;height:280px;margin-top:14px;position:relative;background:transparent}#chart a#tv-attr-logo{display:none}#chart table,#chart canvas{background:transparent!important}
.legend{display:flex;gap:16px;flex-wrap:wrap;margin:11px 0;color:var(--muted);font-size:.75rem}
.legend i{display:inline-block;width:11px;height:3px;background:var(--emerald);vertical-align:middle;margin-right:4px}
.legend span+span i{background:var(--rose)}
.level-tools{margin-top:10px}.level-tools label{display:inline-flex;align-items:center;gap:8px;min-height:44px;color:var(--text)}
.level-tools input{width:18px;height:18px}.level-tools p{margin:6px 0}
.level-tools #levelLegend{display:flex;gap:6px 14px;flex-wrap:wrap;font-size:.9rem}
.level-support{color:#8EB6FF}.level-resistance{color:var(--amber)}.tv-credit{margin-top:8px}
.metrics{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
.metrics article{background:rgba(10,14,22,.22);border:1px solid rgba(255,255,255,.28);border-radius:14px;padding:12px;backdrop-filter:blur(8px) saturate(140%);-webkit-backdrop-filter:blur(8px) saturate(140%)}
.metrics h3{margin:.45rem 0}
.meter{height:7px;background:rgba(255,255,255,.14);border-radius:99px;overflow:hidden}
.meter>div{height:100%;width:0;background:linear-gradient(90deg,#2BBF86,var(--emerald))}
.bocpd-meter{margin:.45rem 0}
.advisor{position:relative;overflow:hidden}
.advisor:before,.chart-card:before{content:'';position:absolute;inset:auto auto 55% -10%;width:220px;height:220px;border-radius:50%;filter:blur(40px);opacity:.0;pointer-events:none}
.advisor[data-action=ENTER_YES]:before,.chart-card[data-action=ENTER_YES]:before{opacity:.28;background:radial-gradient(circle,rgba(61,220,151,.85),transparent 70%)}
.advisor[data-action=ENTER_NO]:before,.chart-card[data-action=ENTER_NO]:before{opacity:.28;background:radial-gradient(circle,rgba(255,107,138,.85),transparent 70%)}
.advisor[data-action=WAIT]:before,.chart-card[data-action=WAIT]:before{opacity:.22;background:radial-gradient(circle,rgba(245,193,108,.8),transparent 70%)}
.advisor[data-action=SIT_OUT]:before,.chart-card[data-action=SIT_OUT]:before{opacity:.16;background:radial-gradient(circle,rgba(154,166,184,.7),transparent 70%)}
.advisor-locked{font-weight:750;font-size:1.35rem;margin:.55rem 0 0}
.advisor-pill[data-action=ENTER_YES],.scan-pill[data-action=ENTER_YES]{color:#06281C;background:var(--emerald);border-color:#2BBF86}
.advisor-pill[data-action=ENTER_NO],.scan-pill[data-action=ENTER_NO]{color:#3A0B16;background:var(--rose);border-color:#E25574}
.advisor-pill[data-action=WAIT],.scan-pill[data-action=WAIT]{color:#2A1E08;background:var(--amber);border-color:#D7A44E}
.advisor-pill[data-action=SIT_OUT],.scan-pill[data-action=SIT_OUT]{color:#10141C;background:var(--slate);border-color:#7E8A9C}
.advisor-pill[data-tier=confirmed][data-action=ENTER_YES],.scan-pill[data-tier=confirmed][data-action=ENTER_YES]{box-shadow:0 0 16px rgba(61,220,151,.55)}
.advisor-pill[data-tier=confirmed][data-action=ENTER_NO],.scan-pill[data-tier=confirmed][data-action=ENTER_NO]{box-shadow:0 0 16px rgba(255,107,138,.55)}
.advisor-flag{color:var(--slate);background:rgba(10,14,22,.24);border:1px solid rgba(255,255,255,.28)}
.trade-ticket{margin:12px 0 4px;padding:12px;border:1px solid rgba(255,255,255,.32);border-radius:14px;background:rgba(10,14,22,.24);backdrop-filter:blur(8px) saturate(140%);-webkit-backdrop-filter:blur(8px) saturate(140%)}
.ticket-metrics{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.ticket-metrics article{background:rgba(10,14,22,.22);border:1px solid rgba(255,255,255,.28);border-radius:12px;padding:10px}
.ticket-metrics article:last-child{grid-column:1/-1}
.ticket-metrics strong{display:block;margin-top:6px;font-size:.88rem;white-space:nowrap}
.ticket-actions{display:flex;flex-wrap:wrap;gap:10px;align-items:end;margin-top:10px}
.bankroll-field{display:grid;gap:4px;font-size:.72rem;color:var(--muted);flex:1 1 120px}
.bankroll-field input{min-height:40px;padding:8px 10px;border:1px solid rgba(255,255,255,.32);border-radius:12px;background:rgba(10,14,22,.26);color:var(--text);font:inherit;max-width:160px;backdrop-filter:blur(8px) saturate(140%);-webkit-backdrop-filter:blur(8px) saturate(140%)}
.kalshi-open{display:inline-flex;align-items:center;justify-content:center;min-height:40px;padding:8px 14px;border-radius:999px;border:1px solid rgba(186,214,255,.48);background:linear-gradient(180deg,rgba(186,214,255,.28) 0%,rgba(142,182,255,.12) 48%,rgba(255,255,255,.06) 100%);color:#fff;text-decoration:none;font:650 13px system-ui}
.ticket-gates{margin-top:8px}
.advisor[data-tier=confirmed][data-action=ENTER_YES]:before,.chart-card[data-tier=confirmed][data-action=ENTER_YES]:before{opacity:.4}
.advisor[data-tier=confirmed][data-action=ENTER_NO]:before,.chart-card[data-tier=confirmed][data-action=ENTER_NO]:before{opacity:.4}
.flow-pills{margin-top:8px}
.score-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin:12px 0}
.score-grid article{background:rgba(10,14,22,.22);border:1px solid rgba(255,255,255,.28)}
.paper-card{margin:0}
.paper-grid{margin-top:12px}
.paper-list{display:grid;gap:8px;margin:10px 0}
.paper-fill{display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap;padding:8px 10px;border:1px solid rgba(255,255,255,.32);border-radius:12px;background:rgba(10,14,22,.24);font:650 .78rem ui-monospace,SFMono-Regular,Menlo,monospace;backdrop-filter:blur(8px) saturate(140%);-webkit-backdrop-filter:blur(8px) saturate(140%)}
.paper-fill[data-tone=good]{color:var(--emerald)}
.paper-fill[data-tone=bad]{color:var(--rose)}
.paper-fill[data-tone=muted]{color:var(--slate)}
.outcome-pill{display:inline-flex;align-items:center;justify-content:center;min-width:42px;min-height:28px;padding:4px 8px;border-radius:999px;border:1px solid rgba(255,255,255,.2);font:700 .72rem ui-monospace,monospace}
.outcome-pill[data-correct=yes]{background:linear-gradient(180deg,rgba(61,220,151,.34),rgba(61,220,151,.12) 52%,rgba(8,28,20,.28));color:var(--emerald);border-color:rgba(61,220,151,.42)}
.outcome-pill[data-correct=no]{background:linear-gradient(180deg,rgba(255,107,138,.34),rgba(255,107,138,.12) 52%,rgba(40,10,18,.28));color:var(--rose);border-color:rgba(255,107,138,.42)}
.outcome-pill[data-correct=skip]{background:linear-gradient(180deg,rgba(154,166,184,.24),rgba(154,166,184,.1) 52%,rgba(16,20,28,.28));color:var(--slate)}
.outcome-pill{cursor:pointer}
.replay-open,.replay-drawer button{cursor:pointer;border:1px solid rgba(255,255,255,.28);background:var(--glass-btn);color:#F8FAFC;border-radius:999px;min-height:40px;padding:8px 14px;font:650 13px system-ui}
.replay-drawer{margin:12px 0;border:1px solid rgba(255,255,255,.38);border-radius:20px;background:rgba(10,14,22,.26);padding:16px 18px;grid-column:1/-1;backdrop-filter:blur(10px) saturate(140%);-webkit-backdrop-filter:blur(10px) saturate(140%);box-shadow:inset 0 1px 0 rgba(255,255,255,.22),0 0 18px rgba(255,255,255,.08)}
.replay-kpis{display:flex;flex-wrap:wrap;gap:8px;margin:12px 0}
.replay-chart{width:100%;height:240px;display:block;background:rgba(10,14,22,.22);border:1px solid rgba(255,255,255,.32);border-radius:16px}
.replay-chart .replay-grid{stroke:rgba(255,255,255,.07);stroke-width:1}
.replay-chart .replay-target{stroke:#FF6B8A;stroke-width:1.5;stroke-dasharray:5 5}
.replay-chart .replay-path{fill:none;stroke:#3DDC97;stroke-width:2.4}
.replay-chart .replay-call{stroke:#8EB6FF;stroke-width:1.5;stroke-dasharray:3 4}
.replay-chart .replay-label{fill:#93A0B5;font:11px ui-monospace,SFMono-Regular,Menlo,monospace}
.held,#prob.held,#lean.held,#clock.held,#gap.held,#book.held,#edge.held,#kelly.held,#radar.held,#advisorAction.held,#advisorLocked.held,#advisorReasons.held,#advisorFlow.held,#ticketAsk.held,#ticketCeiling.held,#ticketStake.held,#ticketGates.held,.scan-price.held,.scan-prob.held,.scan-pill.held{color:#C5CEDB}
#advisorHeld,#age.held{color:var(--amber)}#price.held{color:#C5CEDB}
.warn-badge{color:#2A1E08;background:var(--amber);border-color:#D7A44E}
.feed [data-tone=good]{color:#06281C;background:var(--emerald);border-color:#2BBF86}
.feed [data-tone=warn]{color:#2A1E08;background:var(--amber);border-color:#D7A44E}
#age{font:13px system-ui;color:var(--muted)}
.scan-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,190px),1fr));gap:12px;margin:16px 0}
.scan-grid p,.scan-strip p{font-size:.81rem;overflow-wrap:anywhere}
.scan-grid button,.scan-strip button{min-height:40px}
.controls{display:flex;flex-wrap:wrap;gap:12px;margin:18px 0}
.controls label{display:grid;gap:6px;flex:1 1 145px;font-size:.82rem;color:var(--muted)}
.modes{margin:12px 0}.parity{margin-top:12px}.scan-grid details summary,.appearance summary{cursor:pointer}
.appearance{margin:18px 0;color:var(--muted);font-size:.85rem}.appearance label{display:grid;gap:8px;margin:12px 0}.appearance input{font:inherit;max-width:100%}
footer{font-size:.75rem;padding:12px 0 88px}
.paper-gui,aside.paper-gui{position:fixed;z-index:40;right:18px;bottom:18px;display:flex;flex-direction:column-reverse;align-items:flex-end;gap:8px;max-width:min(380px,calc(100vw - 24px));pointer-events:none;background:transparent;backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:none}
.paper-gui>*{pointer-events:auto}
.paper-gui-pill,.paper-gui-tab,.paper-gui-auto,.paper-gui-chip{cursor:pointer;border:1px solid rgba(255,255,255,.28);background:var(--glass-btn);color:#F8FAFC;font:650 12px system-ui}
.paper-gui-pill{display:flex;align-items:center;gap:8px;min-height:44px;padding:8px 12px 8px 10px;border-radius:999px;background:var(--glass-btn);backdrop-filter:blur(8px) saturate(150%);-webkit-backdrop-filter:blur(8px) saturate(150%);box-shadow:0 12px 40px rgba(0,0,0,.22),inset 0 1px 0 rgba(255,255,255,.42)}
.paper-gui-kicker{font:700 .62rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.14em;color:var(--muted)}
.paper-gui-dot{width:8px;height:8px;border-radius:50%;background:var(--slate);box-shadow:0 0 0 4px rgba(154,166,184,.12)}
.paper-gui-dot[data-on=true]{background:var(--emerald);box-shadow:0 0 10px rgba(61,220,151,.55)}
.paper-gui-chevron{width:8px;height:8px;border-right:2px solid var(--muted);border-bottom:2px solid var(--muted);transform:rotate(-135deg);margin:4px 2px 0 2px}
.paper-gui[data-open=true] .paper-gui-chevron{transform:rotate(45deg);margin-top:-2px}
.paper-gui-pill strong{font-size:.92rem}
.paper-gui-pill [data-tone=good],.paper-gui-stat-good,#paperGuiPnl[data-tone=good],#paperGuiStatPnl[data-tone=good]{color:var(--emerald)}
.paper-gui-pill [data-tone=bad],#paperGuiPnl[data-tone=bad],#paperGuiStatPnl[data-tone=bad]{color:var(--rose)}
.paper-gui-panel{width:min(348px,calc(100vw - 24px));padding:10px;border:1px solid rgba(255,255,255,.4);border-radius:18px;background:rgba(10,14,22,.32);backdrop-filter:blur(14px) saturate(150%);-webkit-backdrop-filter:blur(14px) saturate(150%);box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 0 22px rgba(255,255,255,.1),0 18px 50px rgba(0,0,0,.22);display:grid;gap:8px}
.paper-gui-head{display:flex;align-items:center;justify-content:space-between;gap:8px}
.paper-gui-tabs,.paper-gui-size,.paper-gui-stakes,.paper-gui-presets,.paper-gui-fomo-meta{display:flex;flex-wrap:wrap;gap:6px}
.paper-gui-tab,.paper-gui-chip,.paper-gui-auto{min-height:34px;padding:6px 10px;border-radius:999px}
.paper-gui-tab[aria-pressed=true],.paper-gui-chip[aria-pressed=true],.paper-gui-auto[aria-pressed=true]{background:linear-gradient(180deg,rgba(186,214,255,.34) 0%,rgba(142,182,255,.16) 46%,rgba(142,182,255,.08) 100%);border-color:rgba(186,214,255,.5);color:#fff}
.paper-gui-auto[aria-pressed=true]{background:linear-gradient(180deg,rgba(61,220,151,.34),rgba(61,220,151,.14) 50%,rgba(61,220,151,.08) 100%);border-color:rgba(61,220,151,.46);color:#E9FFF4;box-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 0 14px rgba(61,220,151,.28)}
.paper-gui-auto[aria-pressed=false]{color:var(--slate);background:linear-gradient(180deg,rgba(255,107,138,.18),rgba(255,255,255,.05) 52%,rgba(255,255,255,.04) 100%);border-color:rgba(255,107,138,.38)}
.paper-gui-stats{display:grid;grid-template-columns:1fr 1fr;gap:8px}
.paper-gui-stats article{background:rgba(10,14,22,.24);border:1px solid rgba(255,255,255,.28);border-radius:12px;padding:7px 9px}
.paper-gui-stats strong{display:block;margin-top:3px;font-size:.82rem}
.paper-gui-controls{display:grid;gap:8px}
.paper-gui-fomo-meta{color:var(--muted);font-size:.75rem}
.paper-gui-feed{display:grid;gap:6px}
.paper-gui-feed .paper-fill{padding:7px 9px;font-size:.72rem}
.paper-gui-brain{border:1px solid var(--line);border-radius:12px;padding:6px 8px;background:rgba(14,18,24,.55)}
.paper-gui-brain summary{cursor:pointer;font:700 .7rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.12em;color:var(--muted)}
.paper-gui-brain-meta{display:grid;gap:6px;margin-top:6px}
.paper-gui-arena{display:grid;gap:4px;margin-top:6px}
.paper-gui-arena div{display:flex;justify-content:space-between;gap:8px;font-size:.72rem;color:var(--muted)}
.paper-gui-arena strong{color:var(--text);font-weight:650}
@media(min-width:760px){.scan-strip{grid-template-columns:repeat(4,1fr)}}
@media(min-width:980px){
.bento{grid-template-columns:repeat(12,1fr)}
.bento-chart{grid-column:span 8}
.bento-advisor{grid-column:span 4}
.bento-score,.bento-paper{grid-column:span 6}
.bento-radar{grid-column:1/-1}
}
@media(max-width:720px){.metrics,.score-grid,.ticket-metrics{grid-template-columns:1fr}.ticket-metrics article:last-child{grid-column:auto}.topbar{border-radius:16px}.card{padding:12px}
.paper-gui{left:10px;right:10px;bottom:10px;max-width:none;justify-items:stretch}
.paper-gui-pill{width:100%;justify-content:space-between;border-radius:16px}
.paper-gui-panel{width:100%;max-height:min(62vh,520px);overflow:auto;border-radius:18px}
}
@media(prefers-reduced-motion:reduce){.atlas-atmosphere img{animation:none}.atlas-bg-video{animation:none}.advisor:before,.chart-card:before{filter:none}}
button,.kalshi-open,.outcome-pill,select{backdrop-filter:blur(8px) saturate(150%);-webkit-backdrop-filter:blur(8px) saturate(150%);box-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 0 12px rgba(255,255,255,.08);text-shadow:0 1px 3px rgba(0,0,0,.65);transition:box-shadow .18s ease,border-color .18s ease,background .18s ease,filter .18s ease}
button:hover,.kalshi-open:hover,.outcome-pill:hover,select:hover{border-color:rgba(255,255,255,.48);box-shadow:inset 0 1px 0 rgba(255,255,255,.5),0 0 16px rgba(186,214,255,.28),0 0 10px rgba(255,255,255,.12)}
button[aria-pressed=true],.kalshi-open{box-shadow:inset 0 1px 0 rgba(255,255,255,.46),0 0 16px rgba(142,182,255,.28),0 0 10px rgba(255,255,255,.1)}
#fxLayer{position:fixed;inset:0;z-index:4;pointer-events:none;overflow:hidden;isolation:isolate;contain:strict}
html[data-fx=off] #fxLayer{display:none}
html[data-page-hidden="1"] #fxLayer,html[data-page-hidden="1"] #fxLayer .fx-flake,html[data-page-hidden="1"] #fxLayer .fx-drop,html[data-page-hidden="1"][data-fx=on] .topbar::after,html[data-page-hidden="1"][data-fx=on] .card::after,html[data-page-hidden="1"][data-fx=on] .paper-gui-panel::after{animation-play-state:paused}
.topbar button,.topbar select,.topbar .tag,.card button,.card select,.card .tag,.card .kalshi-open,.card .metrics article,.card .trade-ticket,.card .bankroll-field input,.card .paper-fill,.scan-strip article .tag,.scan-strip article button,.modes button,.replay-drawer button,.replay-drawer .tag,.paper-gui-panel button,.paper-gui-panel .tag,.paper-gui-panel .paper-fill,.paper-gui-stats article,.atlas-intro-card button,main .controls select{backdrop-filter:none;-webkit-backdrop-filter:none}
.fx-toggle{min-width:9.5rem}
html[data-fx=on] .topbar,html[data-fx=on] .card,html[data-fx=on] .paper-gui-panel,html[data-fx=on] .scan-strip article,html[data-fx=on] .replay-drawer{position:relative}
html[data-fx=on] .topbar::after,html[data-fx=on] .card::after,html[data-fx=on] .paper-gui-panel::after{content:'';position:absolute;left:12px;right:12px;top:0;height:3px;border-radius:0 0 4px 4px;pointer-events:none;background-size:220% 100%;animation:fxGarland 7s linear infinite}
html[data-fx=on][data-holiday=christmas] .topbar::after,html[data-fx=on][data-holiday=christmas] .card::after,html[data-fx=on][data-holiday=christmas] .paper-gui-panel::after{background-image:linear-gradient(90deg,#9b1c2e,#1f8a4c,#d4af37,#9b1c2e,#1f8a4c,#d4af37)}
html[data-fx=on][data-holiday=newyear] .topbar::after,html[data-fx=on][data-holiday=newyear] .card::after,html[data-fx=on][data-holiday=newyear] .paper-gui-panel::after{background-image:linear-gradient(90deg,#f3e0b5,#8ec8ff,#fff6d8,#c9a227,#8ec8ff)}
html[data-fx=on][data-holiday=halloween] .topbar::after,html[data-fx=on][data-holiday=halloween] .card::after,html[data-fx=on][data-holiday=halloween] .paper-gui-panel::after{background-image:linear-gradient(90deg,#d97706,#7c3aed,#f59e0b,#6d28d9,#d97706)}
html[data-fx=on][data-holiday=valentine] .topbar::after,html[data-fx=on][data-holiday=valentine] .card::after,html[data-fx=on][data-holiday=valentine] .paper-gui-panel::after{background-image:linear-gradient(90deg,#fb7185,#e11d48,#fecdd3,#be123c,#fb7185)}
html[data-fx=on][data-holiday=july4] .topbar::after,html[data-fx=on][data-holiday=july4] .card::after,html[data-fx=on][data-holiday=july4] .paper-gui-panel::after{background-image:linear-gradient(90deg,#1d4ed8,#f8fafc,#dc2626,#1d4ed8,#f8fafc,#dc2626)}
html[data-fx=on][data-holiday=seasonal] .topbar::after,html[data-fx=on][data-holiday=seasonal] .card::after,html[data-fx=on][data-holiday=seasonal] .paper-gui-panel::after{background-image:linear-gradient(90deg,#3ddc97,#8eb6ff,#f5c16c,#3ddc97)}
html[data-fx=on][data-holiday=christmas] .topbar,html[data-fx=on][data-holiday=christmas] .card,html[data-fx=on][data-holiday=christmas] .paper-gui-panel,html[data-fx=on][data-holiday=christmas] .scan-strip article,html[data-fx=on][data-holiday=christmas] .replay-drawer{border-color:rgba(196,64,74,.42);box-shadow:0 0 0 1px rgba(46,160,90,.16),0 0 18px rgba(212,175,55,.14)}
html[data-fx=on][data-holiday=newyear] .topbar,html[data-fx=on][data-holiday=newyear] .card,html[data-fx=on][data-holiday=newyear] .paper-gui-panel,html[data-fx=on][data-holiday=newyear] .scan-strip article,html[data-fx=on][data-holiday=newyear] .replay-drawer{border-color:rgba(201,162,39,.42);box-shadow:0 0 0 1px rgba(142,200,255,.18),0 0 18px rgba(243,224,181,.14)}
html[data-fx=on][data-holiday=halloween] .topbar,html[data-fx=on][data-holiday=halloween] .card,html[data-fx=on][data-holiday=halloween] .paper-gui-panel,html[data-fx=on][data-holiday=halloween] .scan-strip article,html[data-fx=on][data-holiday=halloween] .replay-drawer{border-color:rgba(217,119,6,.45);box-shadow:0 0 0 1px rgba(124,58,237,.2),0 0 18px rgba(245,158,11,.16)}
html[data-fx=on][data-holiday=valentine] .topbar,html[data-fx=on][data-holiday=valentine] .card,html[data-fx=on][data-holiday=valentine] .paper-gui-panel,html[data-fx=on][data-holiday=valentine] .scan-strip article,html[data-fx=on][data-holiday=valentine] .replay-drawer{border-color:rgba(225,29,72,.42);box-shadow:0 0 0 1px rgba(251,113,133,.2),0 0 18px rgba(190,18,60,.14)}
html[data-fx=on][data-holiday=july4] .topbar,html[data-fx=on][data-holiday=july4] .card,html[data-fx=on][data-holiday=july4] .paper-gui-panel,html[data-fx=on][data-holiday=july4] .scan-strip article,html[data-fx=on][data-holiday=july4] .replay-drawer{border-color:rgba(29,78,216,.42);box-shadow:0 0 0 1px rgba(220,38,38,.18),0 0 18px rgba(248,250,252,.1)}
html[data-fx=on][data-holiday=seasonal] .topbar,html[data-fx=on][data-holiday=seasonal] .card,html[data-fx=on][data-holiday=seasonal] .paper-gui-panel,html[data-fx=on][data-holiday=seasonal] .scan-strip article,html[data-fx=on][data-holiday=seasonal] .replay-drawer{border-color:rgba(142,182,255,.28);box-shadow:0 0 16px rgba(61,220,151,.1)}
html[data-fx=on] .asset-pill,html[data-fx=on] .chime-toggle,html[data-fx=on] .modes button,html[data-fx=on] .kalshi-open,html[data-fx=on] .replay-open,html[data-fx=on] .paper-gui-pill,html[data-fx=on] .paper-gui-tab,html[data-fx=on] .paper-gui-auto,html[data-fx=on] .paper-gui-chip{transition:box-shadow .18s ease,border-color .18s ease,filter .18s ease}
html[data-fx=on][data-holiday=christmas] .asset-pill,html[data-fx=on][data-holiday=christmas] .chime-toggle,html[data-fx=on][data-holiday=christmas] .modes button,html[data-fx=on][data-holiday=christmas] .kalshi-open,html[data-fx=on][data-holiday=christmas] .replay-open,html[data-fx=on][data-holiday=christmas] .paper-gui-pill,html[data-fx=on][data-holiday=christmas] .paper-gui-tab,html[data-fx=on][data-holiday=christmas] .paper-gui-auto,html[data-fx=on][data-holiday=christmas] .paper-gui-chip{border-color:rgba(212,175,55,.38)}
html[data-fx=on][data-holiday=newyear] .asset-pill,html[data-fx=on][data-holiday=newyear] .chime-toggle,html[data-fx=on][data-holiday=newyear] .modes button,html[data-fx=on][data-holiday=newyear] .kalshi-open,html[data-fx=on][data-holiday=newyear] .replay-open,html[data-fx=on][data-holiday=newyear] .paper-gui-pill,html[data-fx=on][data-holiday=newyear] .paper-gui-tab,html[data-fx=on][data-holiday=newyear] .paper-gui-auto,html[data-fx=on][data-holiday=newyear] .paper-gui-chip{border-color:rgba(201,162,39,.4)}
html[data-fx=on][data-holiday=halloween] .asset-pill,html[data-fx=on][data-holiday=halloween] .chime-toggle,html[data-fx=on][data-holiday=halloween] .modes button,html[data-fx=on][data-holiday=halloween] .kalshi-open,html[data-fx=on][data-holiday=halloween] .replay-open,html[data-fx=on][data-holiday=halloween] .paper-gui-pill,html[data-fx=on][data-holiday=halloween] .paper-gui-tab,html[data-fx=on][data-holiday=halloween] .paper-gui-auto,html[data-fx=on][data-holiday=halloween] .paper-gui-chip{border-color:rgba(217,119,6,.42)}
html[data-fx=on][data-holiday=valentine] .asset-pill,html[data-fx=on][data-holiday=valentine] .chime-toggle,html[data-fx=on][data-holiday=valentine] .modes button,html[data-fx=on][data-holiday=valentine] .kalshi-open,html[data-fx=on][data-holiday=valentine] .replay-open,html[data-fx=on][data-holiday=valentine] .paper-gui-pill,html[data-fx=on][data-holiday=valentine] .paper-gui-tab,html[data-fx=on][data-holiday=valentine] .paper-gui-auto,html[data-fx=on][data-holiday=valentine] .paper-gui-chip{border-color:rgba(251,113,133,.42)}
html[data-fx=on][data-holiday=july4] .asset-pill,html[data-fx=on][data-holiday=july4] .chime-toggle,html[data-fx=on][data-holiday=july4] .modes button,html[data-fx=on][data-holiday=july4] .kalshi-open,html[data-fx=on][data-holiday=july4] .replay-open,html[data-fx=on][data-holiday=july4] .paper-gui-pill,html[data-fx=on][data-holiday=july4] .paper-gui-tab,html[data-fx=on][data-holiday=july4] .paper-gui-auto,html[data-fx=on][data-holiday=july4] .paper-gui-chip{border-color:rgba(96,165,250,.42)}
html[data-fx=on][data-weather=snow] .topbar,html[data-fx=on][data-weather=snow] .card,html[data-fx=on][data-weather=snow] .paper-gui-panel,html[data-fx=on][data-weather=snow] .scan-strip article,html[data-fx=on][data-weather=snow] .replay-drawer{box-shadow:inset 0 2px 0 rgba(230,244,255,.55),0 0 16px rgba(186,230,253,.16)}
html[data-fx=on][data-weather=snow] button,html[data-fx=on][data-weather=snow] .kalshi-open,html[data-fx=on][data-weather=snow] .outcome-pill{box-shadow:inset 0 1px 0 rgba(255,255,255,.34),inset 0 2px 0 rgba(230,244,255,.55),0 8px 22px rgba(0,0,0,.22),0 0 16px rgba(186,230,253,.16)}
html[data-fx=on][data-weather=snow] button:hover,html[data-fx=on][data-weather=snow] .kalshi-open:hover,html[data-fx=on][data-weather=snow] .outcome-pill:hover{filter:brightness(1.08);box-shadow:inset 0 1px 0 rgba(255,255,255,.46),inset 0 2px 0 rgba(230,244,255,.7),0 0 12px rgba(186,230,253,.35),0 10px 24px rgba(0,0,0,.24)}
html[data-fx=on][data-weather=rain] .topbar,html[data-fx=on][data-weather=rain] .card,html[data-fx=on][data-weather=rain] .paper-gui-panel,html[data-fx=on][data-weather=rain] .scan-strip article,html[data-fx=on][data-weather=rain] .replay-drawer{border-color:rgba(125,211,252,.38);box-shadow:0 0 0 1px rgba(56,189,248,.16),inset 0 1px 0 rgba(186,230,253,.28)}
html[data-fx=on][data-weather=rain] button,html[data-fx=on][data-weather=rain] .kalshi-open,html[data-fx=on][data-weather=rain] .outcome-pill{box-shadow:inset 0 1px 0 rgba(255,255,255,.3),0 0 0 1px rgba(125,211,252,.28),0 0 10px rgba(56,189,248,.18),0 8px 22px rgba(0,0,0,.22)}
html[data-fx=on][data-weather=clear] .topbar::after,html[data-fx=on][data-weather=clear] .card::after,html[data-fx=on][data-weather=clear] .paper-gui-panel::after{background-image:radial-gradient(circle at 8px 50%,#f5c16c 0 2px,transparent 3px),radial-gradient(circle at 24px 50%,#3ddc97 0 2px,transparent 3px),radial-gradient(circle at 40px 50%,#ff6b8a 0 2px,transparent 3px),linear-gradient(90deg,rgba(245,193,108,.15),rgba(61,220,151,.12),rgba(255,107,138,.15));background-size:48px 100%,48px 100%,48px 100%,220% 100%;animation:fxTwinkle 2.4s ease-in-out infinite,fxGarland 9s linear infinite}
html[data-fx=on][data-weather=clear] button:hover,html[data-fx=on][data-weather=clear] .kalshi-open:hover,html[data-fx=on][data-weather=clear] .outcome-pill:hover{box-shadow:inset 0 1px 0 rgba(255,255,255,.44),0 0 14px rgba(245,193,108,.38),0 0 8px rgba(61,220,151,.22),0 10px 24px rgba(0,0,0,.24)}
html[data-fx=on][data-weather=cloudy] .topbar,html[data-fx=on][data-weather=cloudy] .card,html[data-fx=on][data-weather=cloudy] .paper-gui-panel,html[data-fx=on][data-weather=cloudy] .scan-strip article,html[data-fx=on][data-weather=cloudy] .replay-drawer{box-shadow:0 0 0 1px rgba(226,232,240,.12),0 0 22px rgba(245,193,108,.12),inset 0 0 18px rgba(226,232,240,.05)}
html[data-fx=on][data-weather=cloudy] button,html[data-fx=on][data-weather=cloudy] .kalshi-open,html[data-fx=on][data-weather=cloudy] .outcome-pill{border-color:rgba(245,193,108,.34);box-shadow:inset 0 1px 0 rgba(255,255,255,.3),inset 0 1px 0 rgba(61,220,151,.18),0 8px 22px rgba(0,0,0,.22)}
.fx-flake,.fx-drop{position:absolute;top:-12px;pointer-events:none}
.fx-flake{width:6px;height:6px;border-radius:50%;background:rgba(236,246,255,.88);box-shadow:0 0 6px rgba(186,230,253,.45);animation:fxSnow 9s linear infinite}
.fx-drop{width:1.5px;height:16px;border-radius:2px;background:linear-gradient(180deg,transparent,rgba(186,230,253,.7));transform:rotate(18deg);animation:fxRain 1.1s linear infinite}
.fx-flake[data-i="0"],.fx-drop[data-i="0"]{left:3%;animation-duration:8.2s;animation-delay:-1.1s}
.fx-flake[data-i="1"],.fx-drop[data-i="1"]{left:8%;animation-duration:10.4s;animation-delay:-2.4s}
.fx-flake[data-i="2"],.fx-drop[data-i="2"]{left:13%;animation-duration:7.6s;animation-delay:-.4s}
.fx-flake[data-i="3"],.fx-drop[data-i="3"]{left:18%;animation-duration:9.8s;animation-delay:-3.2s}
.fx-flake[data-i="4"],.fx-drop[data-i="4"]{left:23%;animation-duration:11s;animation-delay:-1.8s}
.fx-flake[data-i="5"],.fx-drop[data-i="5"]{left:28%;animation-duration:8.6s;animation-delay:-4.1s}
.fx-flake[data-i="6"],.fx-drop[data-i="6"]{left:33%;animation-duration:9.2s;animation-delay:-.9s}
.fx-flake[data-i="7"],.fx-drop[data-i="7"]{left:38%;animation-duration:7.9s;animation-delay:-2.7s}
.fx-flake[data-i="8"],.fx-drop[data-i="8"]{left:43%;animation-duration:10.8s;animation-delay:-3.6s}
.fx-flake[data-i="9"],.fx-drop[data-i="9"]{left:48%;animation-duration:8.8s;animation-delay:-1.5s}
.fx-flake[data-i="10"],.fx-drop[data-i="10"]{left:53%;animation-duration:9.6s;animation-delay:-4.8s}
.fx-flake[data-i="11"],.fx-drop[data-i="11"]{left:58%;animation-duration:7.4s;animation-delay:-2.1s}
.fx-flake[data-i="12"],.fx-drop[data-i="12"]{left:63%;animation-duration:10.1s;animation-delay:-.6s}
.fx-flake[data-i="13"],.fx-drop[data-i="13"]{left:68%;animation-duration:8.4s;animation-delay:-3.9s}
.fx-flake[data-i="14"],.fx-drop[data-i="14"]{left:73%;animation-duration:11.2s;animation-delay:-1.3s}
.fx-flake[data-i="15"],.fx-drop[data-i="15"]{left:78%;animation-duration:9s;animation-delay:-2.9s}
.fx-flake[data-i="16"],.fx-drop[data-i="16"]{left:83%;animation-duration:7.8s;animation-delay:-4.4s}
.fx-flake[data-i="17"],.fx-drop[data-i="17"]{left:88%;animation-duration:10.6s;animation-delay:-.2s}
.fx-flake[data-i="18"],.fx-drop[data-i="18"]{left:93%;animation-duration:8.9s;animation-delay:-3.3s}
.fx-flake[data-i="19"],.fx-drop[data-i="19"]{left:97%;animation-duration:9.4s;animation-delay:-1.7s}
.fx-flake[data-i="20"],.fx-drop[data-i="20"]{left:6%;animation-duration:12s;animation-delay:-5.2s;opacity:.7}
.fx-flake[data-i="21"],.fx-drop[data-i="21"]{left:21%;animation-duration:11.6s;animation-delay:-6s;opacity:.65}
.fx-flake[data-i="22"],.fx-drop[data-i="22"]{left:46%;animation-duration:12.4s;animation-delay:-5.6s;opacity:.72}
.fx-flake[data-i="23"],.fx-drop[data-i="23"]{left:71%;animation-duration:11.8s;animation-delay:-6.4s;opacity:.68}
.fx-flake[data-i="24"],.fx-drop[data-i="24"]{left:86%;animation-duration:12.8s;animation-delay:-4.9s;opacity:.6}
.fx-flake[data-i="25"],.fx-drop[data-i="25"]{left:11%;animation-duration:13s;animation-delay:-7.1s;width:4px;height:4px}
.fx-flake[data-i="26"],.fx-drop[data-i="26"]{left:56%;animation-duration:12.2s;animation-delay:-6.8s;width:4px;height:4px}
.fx-flake[data-i="27"],.fx-drop[data-i="27"]{left:91%;animation-duration:13.4s;animation-delay:-5.5s;width:5px;height:5px}
@keyframes fxGarland{0%{background-position:0 0}100%{background-position:220% 0}}
@keyframes fxTwinkle{0%,100%{opacity:.55}50%{opacity:1}}
@keyframes fxSnow{0%{transform:translate3d(0,-8vh,0)}100%{transform:translate3d(18px,110vh,0)}}
@keyframes fxRain{0%{transform:translate3d(0,-10vh,0) rotate(18deg)}100%{transform:translate3d(-28px,112vh,0) rotate(18deg)}}
@media(prefers-reduced-motion:reduce){
html[data-fx=on] .topbar::after,html[data-fx=on] .card::after,html[data-fx=on] .paper-gui-panel::after,.fx-flake,.fx-drop{animation:none}
.fx-flake,.fx-drop{opacity:.4}
}
.atlas-intro{position:fixed;inset:0;z-index:80;display:grid;place-items:center;padding:24px 16px;background:#05070b;pointer-events:auto;overflow:hidden}
.atlas-intro[hidden]{display:none!important;pointer-events:none}
.atlas-intro.is-leaving{opacity:0;pointer-events:none;transition:opacity .28s ease}
.atlas-intro-grid,.atlas-intro-vignette,.atlas-intro-scan{position:absolute;inset:0;pointer-events:none}
.atlas-intro-grid{background-image:linear-gradient(rgba(142,182,255,.055) 1px,transparent 1px),linear-gradient(90deg,rgba(142,182,255,.055) 1px,transparent 1px);background-size:42px 42px;opacity:.9}
.atlas-intro-vignette{background:radial-gradient(ellipse at center,rgba(5,7,11,.08) 0%,rgba(5,7,11,.42) 58%,rgba(2,3,6,.88) 100%)}
.atlas-intro-scan{height:22%;background:linear-gradient(180deg,transparent,rgba(142,182,255,.10) 46%,rgba(232,238,248,.16) 50%,rgba(61,220,151,.08) 54%,transparent);transform:translate3d(0,-120%,0);opacity:0}
.atlas-intro.is-on .atlas-intro-scan{animation:atlasIntroScan 2.4s linear infinite}
.atlas-intro-stage{position:relative;width:min(468px,100%);padding:18px;transform:translate3d(0,10px,0) scale(.985);opacity:0}
.atlas-intro.is-on .atlas-intro-stage{animation:atlasIntroStageIn .42s ease forwards}
.atlas-intro.is-leaving .atlas-intro-stage{animation:none;transform:translate3d(0,-12px,0) scale(.978);opacity:0;transition:transform .28s ease,opacity .28s ease}
.atlas-intro-corner{position:absolute;width:18px;height:18px;pointer-events:none;opacity:.86}
.atlas-intro-corner-tl{top:0;left:0;border-top:1.5px solid rgba(142,182,255,.78);border-left:1.5px solid rgba(142,182,255,.78)}
.atlas-intro-corner-tr{top:0;right:0;border-top:1.5px solid rgba(142,182,255,.78);border-right:1.5px solid rgba(142,182,255,.78)}
.atlas-intro-corner-bl{bottom:0;left:0;border-bottom:1.5px solid rgba(61,220,151,.7);border-left:1.5px solid rgba(61,220,151,.7)}
.atlas-intro-corner-br{bottom:0;right:0;border-bottom:1.5px solid rgba(61,220,151,.7);border-right:1.5px solid rgba(61,220,151,.7)}
.atlas-intro-card{width:min(460px,100%);margin:0 auto;padding:26px 22px 20px;border:1px solid rgba(255,255,255,.38);border-radius:22px;background:linear-gradient(180deg,rgba(255,255,255,.14) 0%,rgba(255,255,255,.04) 42%,rgba(10,14,22,.28) 100%);backdrop-filter:blur(10px) saturate(145%);-webkit-backdrop-filter:blur(10px) saturate(145%);box-shadow:inset 0 1px 0 rgba(255,255,255,.34),0 0 22px rgba(255,255,255,.1),0 18px 48px rgba(0,0,0,.22);text-align:center}
.atlas-intro-emblem{display:block;margin:0 auto 10px;overflow:visible}
.atlas-intro-orbit{transform-box:fill-box;transform-origin:center}
.atlas-intro.is-on .atlas-intro-orbit-outer{animation:atlasIntroSpin 9s linear infinite}
.atlas-intro.is-on .atlas-intro-orbit-inner{animation:atlasIntroSpin 6.4s linear infinite reverse}
.atlas-intro.is-on .atlas-intro-reticle{animation:atlasIntroStroke 1.05s ease forwards}
.atlas-intro-kicker{margin:0;font:700 .68rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.22em;color:#D6E4FF}
.atlas-intro-title{margin:.34rem 0 0;font-size:clamp(1.38rem,5.5vw,2.02rem);letter-spacing:.14em;font-weight:750;line-height:1.05;white-space:nowrap;opacity:0;transform:translate3d(0,8px,0)}
.atlas-intro.is-on .atlas-intro-title{animation:atlasIntroTitleIn .5s ease .08s forwards}
.atlas-intro-sub{margin:.5rem 0 0;font:650 .78rem system-ui,-apple-system,Segoe UI,sans-serif;letter-spacing:.02em;color:#D5DEEA}
.atlas-intro-brand{margin:.28rem 0 0;font:700 .64rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.18em;color:var(--muted)}
.atlas-intro-badge{display:inline-block;margin:12px 0 0;padding:4px 10px;border-radius:999px;border:1px solid rgba(245,193,108,.42);background:rgba(245,193,108,.1);color:#F5C16C;font:700 .66rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.16em}
.atlas-intro-badge[data-state=ready]{border-color:rgba(61,220,151,.48);background:rgba(61,220,151,.12);color:#3DDC97}
.atlas-intro-checks{margin:16px 0 0;padding:0;list-style:none;text-align:left}
.atlas-intro-check{display:flex;justify-content:space-between;gap:12px;align-items:baseline;padding:7px 0;border-top:1px solid rgba(255,255,255,.08);font:650 .72rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.04em}
.atlas-intro-check:first-child{border-top:0}
.atlas-intro-check-name{color:#E8EEF8}
.atlas-intro-check-state{color:var(--muted);text-align:right}
.atlas-intro-check.is-wait .atlas-intro-check-state{color:#F5C16C}
.atlas-intro-check.is-ok .atlas-intro-check-state{color:#3DDC97}
.atlas-intro-check.is-warn .atlas-intro-check-state{color:#F5C16C}
.atlas-intro-rail{display:grid;grid-template-columns:1fr auto;gap:10px;align-items:center;margin:14px 0 0}
.atlas-intro-bar{margin:0;width:100%;height:4px;border-radius:999px;overflow:hidden;background:repeating-linear-gradient(90deg,rgba(255,255,255,.10) 0 9px,transparent 9px 12px),rgba(255,255,255,.08);box-shadow:inset 0 0 0 1px rgba(255,255,255,.16)}
.atlas-intro-bar-fill{display:block;height:100%;width:100%;border-radius:inherit;background:linear-gradient(90deg,rgba(142,182,255,.4),#8EB6FF 42%,#3DDC97);box-shadow:0 0 10px rgba(142,182,255,.45);transform:scaleX(0);transform-origin:left center;transition:transform .16s linear}
.atlas-intro-bar-fill[data-p="5"]{transform:scaleX(.05)}
.atlas-intro-bar-fill[data-p="10"]{transform:scaleX(.1)}
.atlas-intro-bar-fill[data-p="15"]{transform:scaleX(.15)}
.atlas-intro-bar-fill[data-p="20"]{transform:scaleX(.2)}
.atlas-intro-bar-fill[data-p="25"]{transform:scaleX(.25)}
.atlas-intro-bar-fill[data-p="30"]{transform:scaleX(.3)}
.atlas-intro-bar-fill[data-p="35"]{transform:scaleX(.35)}
.atlas-intro-bar-fill[data-p="40"]{transform:scaleX(.4)}
.atlas-intro-bar-fill[data-p="45"]{transform:scaleX(.45)}
.atlas-intro-bar-fill[data-p="50"]{transform:scaleX(.5)}
.atlas-intro-bar-fill[data-p="55"]{transform:scaleX(.55)}
.atlas-intro-bar-fill[data-p="60"]{transform:scaleX(.6)}
.atlas-intro-bar-fill[data-p="65"]{transform:scaleX(.65)}
.atlas-intro-bar-fill[data-p="70"]{transform:scaleX(.7)}
.atlas-intro-bar-fill[data-p="75"]{transform:scaleX(.75)}
.atlas-intro-bar-fill[data-p="80"]{transform:scaleX(.8)}
.atlas-intro-bar-fill[data-p="85"]{transform:scaleX(.85)}
.atlas-intro-bar-fill[data-p="90"]{transform:scaleX(.9)}
.atlas-intro-bar-fill[data-p="95"]{transform:scaleX(.95)}
.atlas-intro-bar-fill[data-p="100"]{transform:scaleX(1)}
.atlas-intro-pct{margin:0;min-width:2.6rem;font:700 .72rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.06em;color:#D6E4FF;text-align:right}
.atlas-intro-status{margin:10px 0 0;font:650 .78rem ui-monospace,SFMono-Regular,Menlo,monospace;letter-spacing:.08em;color:var(--muted)}
.atlas-intro-skip{margin-top:14px;min-height:40px;padding:8px 16px;border-radius:999px;border:1px solid rgba(255,255,255,.28);background:var(--glass-btn);color:#F8FAFC;font:650 13px system-ui;cursor:pointer}
.atlas-intro.is-on:not(.is-leaving){animation:atlasIntroFailsafe 3.4s forwards}
.atlas-intro[hidden] .atlas-intro-scan,.atlas-intro[hidden] .atlas-intro-orbit,.atlas-intro[hidden] .atlas-intro-reticle,.atlas-intro[hidden] .atlas-intro-stage,.atlas-intro[hidden] .atlas-intro-title,.atlas-intro:not(.is-on) .atlas-intro-scan,.atlas-intro:not(.is-on) .atlas-intro-orbit,.atlas-intro.is-leaving .atlas-intro-scan,.atlas-intro.is-leaving .atlas-intro-orbit,.atlas-intro.is-leaving .atlas-intro-reticle,html[data-page-hidden="1"] .atlas-intro-scan,html[data-page-hidden="1"] .atlas-intro-orbit,html[data-page-hidden="1"] .atlas-intro-reticle,html[data-page-hidden="1"] .atlas-intro-stage,html[data-page-hidden="1"] .atlas-intro-title{animation-play-state:paused}
@keyframes atlasIntroScan{0%{transform:translate3d(0,-120%,0);opacity:0}12%{opacity:.7}100%{transform:translate3d(0,520%,0);opacity:0}}
@keyframes atlasIntroStageIn{from{opacity:0;transform:translate3d(0,10px,0) scale(.985)}to{opacity:1;transform:translate3d(0,0,0) scale(1)}}
@keyframes atlasIntroTitleIn{from{opacity:0;transform:translate3d(0,8px,0)}to{opacity:1;transform:translate3d(0,0,0)}}
@keyframes atlasIntroSpin{to{transform:rotate(360deg)}}
@keyframes atlasIntroStroke{to{stroke-dashoffset:0}}
@keyframes atlasIntroFailsafe{0%,88%{opacity:1;visibility:visible}100%{opacity:0;visibility:hidden;pointer-events:none}}
@media(max-width:720px){
.atlas-intro{padding:18px 12px}
.atlas-intro-stage{padding:14px}
.atlas-intro-card{padding:22px 16px 18px;border-radius:18px;backdrop-filter:blur(8px) saturate(140%);-webkit-backdrop-filter:blur(8px) saturate(140%)}
.atlas-intro-title{letter-spacing:.12em}
.atlas-intro-check{font-size:.68rem}
}
@media(prefers-reduced-motion:reduce){
.atlas-intro,.atlas-intro.is-on,.atlas-intro-bar-fill,.atlas-intro.is-on .atlas-intro-bar-fill,.atlas-intro-scan,.atlas-intro-orbit,.atlas-intro-reticle,.atlas-intro-stage,.atlas-intro-title,.atlas-intro.is-on .atlas-intro-scan,.atlas-intro.is-on .atlas-intro-orbit-outer,.atlas-intro.is-on .atlas-intro-orbit-inner,.atlas-intro.is-on .atlas-intro-reticle,.atlas-intro.is-on .atlas-intro-stage,.atlas-intro.is-on .atlas-intro-title{animation:none;transition:none}
.atlas-intro{display:none!important;pointer-events:none}
}
@media(max-width:900px),(hover:none) and (pointer:coarse){
.topbar,.card,.scan-strip article,aside,.replay-drawer,.appearance,.atlas-intro-card{background:linear-gradient(180deg,rgba(255,255,255,.12) 0%,rgba(255,255,255,.04) 38%,rgba(10,14,22,.48) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.34),inset 0 0 0 1px rgba(255,255,255,.08)}
.paper-gui-panel{background:linear-gradient(180deg,rgba(18,22,30,.94) 0%,rgba(10,14,22,.90) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.34),inset 0 0 0 1px rgba(255,255,255,.10),0 18px 40px rgba(0,0,0,.38)}
.tag,.metrics article,.trade-ticket,.paper-fill,.score-grid article,.ticket-metrics article,.paper-gui-stats article,.bankroll-field input{background:linear-gradient(180deg,rgba(255,255,255,.08) 0%,rgba(10,14,22,.42) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.22)}
button,.kalshi-open,.outcome-pill,select,.paper-gui-pill,.asset-pill,.chime-toggle,.modes button,.replay-open,.paper-gui-tab,.paper-gui-auto,.paper-gui-chip{background:linear-gradient(180deg,rgba(255,255,255,.18) 0%,rgba(255,255,255,.06) 46%,rgba(10,14,22,.40) 100%);box-shadow:inset 0 1px 0 rgba(255,255,255,.42),0 0 0 1px rgba(255,255,255,.08)}
.topbar,.card,.scan-strip article,aside,.replay-drawer,.appearance,.tag,.metrics article,.trade-ticket,.bankroll-field input,.paper-fill,.paper-gui-pill,.paper-gui-panel,.atlas-intro-card,button,.kalshi-open,.outcome-pill,select{backdrop-filter:none;-webkit-backdrop-filter:none}
.advisor:before,.chart-card:before{filter:none}
html[data-fx=on] .topbar::after,html[data-fx=on] .card::after,html[data-fx=on] .paper-gui-panel::after{animation:none}
.fx-flake,.fx-drop{box-shadow:none}
}
`;

const js = `
${chartPivots.toString()}
${chartPoints.toString()}
${kalshiFee.toString()}
${kalshiNetEv.toString()}
${cappedQuarterKelly.toString()}
${confirmationPassed.toString()}
${tradeCallLabel.toString()}
${maxPlusEvAskCents.toString()}
${clampBankrollUsd.toString()}
${suggestedTicketSize.toString()}
${kalshiMarketUrl.toString()}
${livePollDelay.toString()}
${classifyHoliday.toString()}
const ATLAS_BG_VIDEO_SRC=${JSON.stringify(atlasBgVideoSrc)};
const by=id=>document.getElementById(id);
const dollars=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2});
const indexPrecision=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD',minimumFractionDigits:2,maximumFractionDigits:5});
const indexed=v=>v<10?indexPrecision.format(v):dollars.format(v);
let activeRequest=null,timer=null,expires=null,freshUntil=0;
let historyPoints=new Map(), lastChart=null, tvChart=null, tvSeries=null, tvLines=[];
let tvChartWidth=0,tvChartHeight=0,tvNeedFit=true;
function disposeChart(){
  if(tvChart){try{tvChart.remove();}catch{} }
  tvChart=tvSeries=null;tvLines=[];
  tvChartWidth=tvChartHeight=0;tvNeedFit=true;
  by('chart').replaceChildren();
}
function syncChartSize(){
  if(!tvChart)return;
  const host=by('chart');
  if(!host)return;
  const width=Math.round(host.clientWidth||0), height=Math.round(host.clientHeight||0);
  if(!(width>0&&height>0))return;
  if(width===tvChartWidth&&height===tvChartHeight)return;
  tvChartWidth=width;tvChartHeight=height;
}
function renderTvChart(s,points,support,resistance){
  const lib=globalThis.LightweightCharts;
  if(!lib||typeof lib.createChart!=='function')return;
  if(!tvChart){
    by('chart').replaceChildren();
    tvChart=lib.createChart(by('chart'),{
      autoSize:true,
      layout:{background:{type:'solid',color:'transparent'},textColor:'#F8FAFC',attributionLogo:false,fontFamily:'ui-monospace, SFMono-Regular, Menlo, monospace'},
      grid:{vertLines:{color:'rgba(255,255,255,.18)'},horzLines:{color:'rgba(255,255,255,.18)'}},
      rightPriceScale:{borderColor:'rgba(255,255,255,.28)'},
      timeScale:{borderColor:'rgba(255,255,255,.28)',timeVisible:true,secondsVisible:true,rightOffset:2},
      crosshair:{vertLine:{color:'#8EB6FF',labelBackgroundColor:'#1C2430'},horzLine:{color:'#8EB6FF',labelBackgroundColor:'#1C2430'}}
    });
    tvSeries=tvChart.addSeries(lib.AreaSeries,{
      lineColor:'#3DDC97',topColor:'rgba(61,220,151,.28)',bottomColor:'rgba(61,220,151,0)',
      lineWidth:2,priceLineVisible:false,lastValueVisible:true,
      priceFormat:{type:'price',precision:Number(s.target)<10?5:2,minMove:Number(s.target)<10?.00001:.01}
    });
  }
  tvSeries.applyOptions({
    lineColor:held?'#C5CEDB':'#3DDC97',
    topColor:held?'rgba(197,206,219,.18)':'rgba(61,220,151,.28)',
    priceFormat:{type:'price',precision:Number(s.target)<10?5:2,minMove:Number(s.target)<10?.00001:.01}
  });
  tvSeries.setData(points);
  for(const line of tvLines)tvSeries.removePriceLine(line);
  tvLines=[];
  if(!s.spot&&Number.isFinite(s.target))tvLines.push(tvSeries.createPriceLine({price:s.target,color:'#FF6B8A',lineWidth:1,lineStyle:2,axisLabelVisible:true,title:'Target'}));
  if(support!==null)tvLines.push(tvSeries.createPriceLine({price:support,color:'#8EB6FF',lineWidth:1,lineStyle:2,axisLabelVisible:true,title:'Support'}));
  if(resistance!==null)tvLines.push(tvSeries.createPriceLine({price:resistance,color:'#F5C16C',lineWidth:1,lineStyle:1,axisLabelVisible:true,title:'Resistance'}));
  syncChartSize();
  if(tvNeedFit){try{tvChart.timeScale().fitContent();}catch{} tvNeedFit=false;}
  else{try{tvChart.timeScale().scrollToRealTime();}catch{}}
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
  by('explain').textContent=live?'Live Oracle · Trade call signals (manual execution on Kalshi)':'Sample playback only. Not connected to live prices or trades.';
  by('status').textContent=s.label;
  by('status').dataset.tone=s.scenario==='stale'?'warn':'good';
  paintConn(s.scenario==='stale'?'warn':'good');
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
let bookTimer,clockTimer,holdTimer=null,lastFreshAt=0,lastBookText='',lastLean='',lastRadar='',lastGap='',lastEdge='',lastKelly='',lastAdvisor=null,lastTicketSnap=null;
const HOLD_MS=20000;
const BANKROLL_KEY='atlas_bankroll_usd';
const heldIds=['price','age','prob','lean','clock','gap','book','edge','kelly','radar','warnDir','warnScore','bocpdScore','bocpdDetail','radarDrivers','advisorAction','advisorLocked','advisorReasons','advisorFlow','advisorHeld','ticketAsk','ticketCeiling','ticketStake','ticketGates'];
const advisorActionLabel={ENTER_YES:'CALL YES',ENTER_NO:'CALL NO',WAIT:'WAIT',SIT_OUT:'SIT OUT'};
const advisorLockedLabel={YES:'LOCKED: YES',NO:'LOCKED: NO',SIT_OUT:'LOCKED: SIT OUT'};
const sitOutFlagIds={chop_box:'flagChopBox',flat_open:'flagFlatOpen',thin_session:'flagThinSession',wide_spread:'flagWideSpread',low_volume:'flagLowVolume'};
const CHIME_KEY='atlas-entry-chime';
const chimedEntries=new Set();
let chimeCtx=null,scoreTimer=null,lastBookAge=null;
function paintConn(tone){
 const orb=by('connOrb');
 if(orb)orb.dataset.tone=tone==='good'?'good':'warn';
}
function paintGlow(action,tier){
 const next=action||'';
 if(by('advisor')){by('advisor').dataset.action=next;by('advisor').dataset.tier=tier||'';}
 if(by('chartCard')){by('chartCard').dataset.action=next;by('chartCard').dataset.tier=tier||'';}
}
function chimeEnabled(){
 try{return localStorage.getItem(CHIME_KEY)==='on';}catch{return false;}
}
function syncChimeButton(){
 const on=chimeEnabled(), btn=by('chimeToggle');
 if(!btn)return;
 btn.setAttribute('aria-pressed',String(on));
 btn.textContent=on?'Chime: On':'Chime: Off';
}
function playChime(){
 if(!chimeEnabled())return;
 try{
  const Ctor=globalThis.AudioContext||globalThis.webkitAudioContext;
  if(!Ctor)return;
  chimeCtx=chimeCtx||new Ctor();
  if(chimeCtx.state==='suspended')chimeCtx.resume();
  const now=chimeCtx.currentTime;
  const osc=chimeCtx.createOscillator(), gain=chimeCtx.createGain();
  osc.type='sine';osc.frequency.setValueAtTime(880,now);
  gain.gain.setValueAtTime(0.0001,now);
  gain.gain.exponentialRampToValueAtTime(0.07,now+0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001,now+0.28);
  osc.connect(gain);gain.connect(chimeCtx.destination);
  osc.start(now);osc.stop(now+0.3);
 }catch{}
}
function maybeChime(asset,pair,action){
 if(action!=='ENTER_YES'&&action!=='ENTER_NO')return;
 const key=asset+':'+(pair||'')+':'+action;
 if(chimedEntries.has(key))return;
 chimedEntries.add(key);
 playChime();
}
function syncAssetPills(){
 if(typeof document.querySelectorAll!=='function')return;
 const mode=by('scenario').value;
 for(const btn of document.querySelectorAll('.asset-pill')){
  const on=btn.dataset.mode===mode||(mode==='spot'&&btn.dataset.mode==='live');
  btn.setAttribute('aria-pressed',String(!!on&&mode!=='socket'&&mode!=='rest'&&mode!=='stale'));
 }
}
function paintScoreboard(data){
 const resolved=Number(data?.resolved)||0;
 by('scoreboardResolved').textContent=String(resolved);
 by('scoreboardSitOuts').textContent=String(Number(data?.sit_outs)||0);
 by('scoreboardStreak').textContent=String(Number(data?.streak)||0);
 const rate=data?.win_rate;
 const rateText=Number.isFinite(rate)?(100*rate).toFixed(0)+'%':'—';
 by('scoreboardWinRate').textContent=rateText;
 by('scoreboardRate').textContent=resolved?rateText:'—';
 by('scoreboardState').textContent=resolved?'Kalshi-settled Oracle calls':'Waiting for first resolved cycle';
 const row=by('scoreboardRecent');
 row.replaceChildren();
 for(const item of data?.recent||[]){
  const pill=document.createElement('button');
  pill.type='button';
  pill.className='outcome-pill';
  pill.dataset.correct=item.correct===true?'yes':item.correct===false?'no':'skip';
  pill.dataset.ticker=item.ticker||'';
  pill.textContent=(item.asset||'')+' '+(item.locked_call==='SIT_OUT'?'SIT':(item.outcome||'—'));
  pill.onclick=()=>openReplay(item.ticker,item.replay);
  row.append(pill);
 }
 const latest=by('latestReplay');
 if(latest){
  latest.hidden=!data?.latest_replay;
  latest.onclick=()=>openReplay(data.latest_replay);
 }
 if(data?.background)lastBackground=data.background;
 paintPaper(data?.paper);
 lastOracleBrain=data?.brain||lastOracleBrain;
 paintPaperGui();
}
function moneyUsd(v){return Number.isFinite(v)?dollars.format(v):'—';}
function paintPaper(paper){
 lastOraclePaper=paper||lastOraclePaper;
 if(!by('paperBalance'))return;
 const start=Number(paper?.starting_balance);
 const balance=Number(paper?.balance);
 const pnl=Number(paper?.total_pnl);
 const roi=Number(paper?.roi);
 const dd=Number(paper?.max_drawdown);
 by('paperBalance').textContent=moneyUsd(Number.isFinite(balance)?balance:500);
 by('paperPnl').textContent=(Number.isFinite(pnl)?((pnl>=0?'+':'')+dollars.format(pnl)):'$0.00')+' · '+(Number.isFinite(roi)?(100*roi).toFixed(1)+'%':'0%');
 by('paperDrawdown').textContent=moneyUsd(Number.isFinite(dd)?dd:0);
 by('paperTrades').textContent=String(Number(paper?.open_trades)||0)+' / '+String(Number(paper?.trades)||0);
 by('paperState').textContent=(Number.isFinite(start)?'Virtual bankroll '+dollars.format(start)+' · paper fills only':'Quarter-Kelly paper fills lock with ENTER calls. No real-money execution.')+' · '+bgRunnerLabel(lastBackground);
 const list=by('paperRecent');
 if(!list){paintPaperGui();return;}
 list.replaceChildren();
 for(const item of (paper?.recent_trades||[]).slice(0,8)){
  const row=document.createElement('div');
  row.className='paper-fill';
  const pnlItem=Number(item.paper_pnl);
  row.dataset.tone=item.open?'muted':pnlItem>0?'good':pnlItem<0?'bad':'muted';
  row.textContent=(item.asset||'')+' '+(item.locked_call||'')+' · '+(item.paper_contracts||0)+' @ '+(Number.isFinite(item.call_ask)?(100*item.call_ask).toFixed(1)+'¢':'—')+(item.open?' · OPEN':Number.isFinite(pnlItem)?' · '+(pnlItem>=0?'+':'')+dollars.format(pnlItem):'');
  list.append(row);
 }
 if(!list.children.length){
  const empty=document.createElement('p');
  empty.className='intro';
  empty.textContent='No paper fills yet. SIT OUT and WAIT never enter.';
  list.append(empty);
 }
 paintPaperGui();
}
function paintFomoPaper(data){
 if(!by('fomoPaperCash'))return;
 by('fomoPaperCash').textContent=moneyUsd(Number(data?.cash));
 by('fomoPaperEquity').textContent=moneyUsd(Number(data?.equity));
 const pnl=Number(data?.total_pnl);
 by('fomoPaperPnl').textContent=Number.isFinite(pnl)?((pnl>=0?'+':'')+dollars.format(pnl)):'$0.00';
 const open=data?.open_positions||[];
 by('fomoPaperOpenCount').textContent=String(open.length);
 by('fomoPaperState').textContent=(open.length?open.length+' open paper position'+(open.length===1?'':'s')+' · safety-gated entries':'Virtual cash starts at $500. Entries wait for the token safety gate.')+' · '+bgRunnerLabel(data?.background||lastBackground);
 const fill=(id,rows,empty,render)=>{
  const list=by(id);if(!list)return;
  list.replaceChildren();
  if(!rows.length){const p=document.createElement('p');p.className='intro';p.textContent=empty;list.append(p);return;}
  for(const item of rows){
   const row=document.createElement('div');
   row.className='paper-fill';
   render(row,item);
   list.append(row);
  }
 };
 fill('fomoPaperOpen',open.slice(0,12),'No open paper positions.',(row,item)=>{
  const pct=Number(item.unrealized_pct);
  row.dataset.tone=pct>0?'good':pct<0?'bad':'muted';
  row.textContent=(item.symbol||item.mint||'TOKEN')+' · '+(Number.isFinite(pct)?((pct>=0?'+':'')+(100*pct).toFixed(1)+'%'):'mark pending')+' · '+moneyUsd(item.entry_usd);
 });
 fill('fomoPaperClosed',(data?.closed_trades||[]).slice(0,12),'No closed paper trades yet.',(row,item)=>{
  const pnlItem=Number(item.pnl_usd);
  row.dataset.tone=pnlItem>0?'good':pnlItem<0?'bad':'muted';
  row.textContent=(item.symbol||'TOKEN')+' · '+(item.exit_reason||'CLOSED')+' · '+(Number.isFinite(pnlItem)?((pnlItem>=0?'+':'')+dollars.format(pnlItem)):'—');
 });
 fill('fomoPaperRugs',(data?.rejections||[]).slice(0,25),'No safety rejections recorded yet.',(row,item)=>{
  row.dataset.tone='muted';
  row.textContent=(item.symbol||'TOKEN')+' · '+(item.reason||'REJECTED');
 });
 lastFomoPaper=data||lastFomoPaper;
 if(data?.background)lastBackground=data.background;
 paintPaperGui();
}
async function refreshFomoPaper(){
 try{
  const res=await fetch('/admin/atlas/fomo-paper.json',{cache:'no-store',credentials:'same-origin'});
  if(res.status===401){location.assign('/admin/');return;}
  if(!res.ok)return;
  paintFomoPaper(await res.json());
 }catch{}
}
async function resetPaper(path,refresh,starting){
 try{
  const body=Number.isFinite(Number(starting))?{starting_balance:Number(starting)}:{};
  const res=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
  if(res.status===401){location.assign('/admin/');return;}
  if(res.ok)await refresh();
 }catch{}
}
const PAPER_GUI_KEY='atlas_paper_gui_open';
let lastOraclePaper=null,lastFomoPaper=null,lastOracleBrain=null,lastBackground=null,paperGuiDesk='oracle',paperGuiTimer=null;
function bgRunnerLabel(bg){
 const at=Number(bg?.last_run_ms);
 if(!Number.isFinite(at)||at<=0)return 'BG runner · waiting';
 const ago=Math.max(0,Date.now()-at);
 const mins=Math.max(1,Math.round(ago/60000));
 const when=ago<45000?'just now':mins===1?'1m ago':mins+'m ago';
 const state=bg?.ok===false?'error':ago>5*60000?'stale':'active';
 return 'BG runner · '+state+' · '+when+(bg?.discord_configured===true?' · Discord on':'');
}
function paperGuiMobile(){
 try{
  if(typeof window!=='undefined'&&Number.isFinite(window.innerWidth)&&window.innerWidth>0)return window.innerWidth<=720;
  if(typeof matchMedia==='function'){
   const mq=matchMedia('(max-width:720px)');
   return mq&&mq.media==='(max-width:720px)'&&!!mq.matches;
  }
 }catch{}
 return false;
}
function readPaperGuiOpen(){
 try{
  const raw=localStorage.getItem(PAPER_GUI_KEY);
  if(raw==='1'||raw==='true')return true;
  if(raw==='0'||raw==='false')return false;
 }catch{}
 return !paperGuiMobile();
}
function writePaperGuiOpen(open){
 try{localStorage.setItem(PAPER_GUI_KEY,open?'1':'0');}catch{}
}
function signedMoney(v){
 if(!Number.isFinite(v))return '$0.00';
 return (v>=0?'+':'')+dollars.format(v);
}
function paperTone(v){return v>0?'good':v<0?'bad':'muted';}
function setPaperGuiOpen(open){
 const gui=by('paperGui'), panel=by('paperGuiPanel'), toggle=by('paperGuiToggle');
 if(!gui||!panel||!toggle)return;
 gui.dataset.open=open?'true':'false';
 panel.hidden=!open;
 toggle.setAttribute('aria-expanded',String(!!open));
 writePaperGuiOpen(!!open);
}
function setPaperGuiDesk(desk){
 paperGuiDesk=desk==='fomo'?'fomo':'oracle';
 const gui=by('paperGui');
 if(gui)gui.dataset.desk=paperGuiDesk;
 if(by('paperGuiTabOracle'))by('paperGuiTabOracle').setAttribute('aria-pressed',String(paperGuiDesk==='oracle'));
 if(by('paperGuiTabFomo'))by('paperGuiTabFomo').setAttribute('aria-pressed',String(paperGuiDesk==='fomo'));
 if(by('paperGuiOracleControls'))by('paperGuiOracleControls').hidden=paperGuiDesk!=='oracle';
 if(by('paperGuiFomoControls'))by('paperGuiFomoControls').hidden=paperGuiDesk!=='fomo';
 paintPaperGui();
}
function fomoWinLoss(data){
 let wins=0,losses=0;
 for(const row of data?.closed_trades||[]){
  const pnl=Number(row.pnl_usd);
  if(pnl>0)wins++;
  else if(pnl<0)losses++;
 }
 return {wins,losses};
}
function fomoDrawdown(data){
 const start=Number(data?.starting_balance);
 let equity=Number.isFinite(start)?start:500,peak=equity,maxDd=0;
 const closed=[...(data?.closed_trades||[])].slice().reverse();
 for(const row of closed){
  equity+=Number(row.pnl_usd)||0;
  if(equity>peak)peak=equity;
  const dd=peak-equity;
  if(dd>maxDd)maxDd=dd;
 }
 return maxDd;
}
function paintPaperGui(){
 if(!by('paperGuiToggle'))return;
 const oracle=lastOraclePaper||{};
 const fomo=lastFomoPaper||{};
 const desk=paperGuiDesk;
 const enabled=desk==='fomo'?fomo.enabled!==false:oracle.enabled!==false;
 const balance=desk==='fomo'?Number(fomo.equity??fomo.cash):Number(oracle.balance);
 const pnl=desk==='fomo'?Number(fomo.total_pnl):Number(oracle.total_pnl);
 const start=desk==='fomo'?Number(fomo.starting_balance):Number(oracle.starting_balance);
 const roi=desk==='fomo'?(Number.isFinite(start)&&start?pnl/start:0):Number(oracle.roi);
 if(by('paperGuiDot'))by('paperGuiDot').dataset.on=enabled?'true':'false';
 if(by('paperGuiBalance'))by('paperGuiBalance').textContent=moneyUsd(Number.isFinite(balance)?balance:500);
 if(by('paperGuiPnl')){
  by('paperGuiPnl').textContent=signedMoney(Number.isFinite(pnl)?pnl:0);
  by('paperGuiPnl').dataset.tone=paperTone(Number.isFinite(pnl)?pnl:0);
 }
 if(by('paperGuiStatus'))by('paperGuiStatus').textContent=enabled?'AUTO ON':'PAUSED';
 if(by('paperGuiBg'))by('paperGuiBg').textContent=bgRunnerLabel(lastBackground);
 if(by('paperGuiStatBalance'))by('paperGuiStatBalance').textContent=moneyUsd(Number.isFinite(balance)?balance:500);
 if(by('paperGuiStatPnl')){
  const roiText=Number.isFinite(roi)?(100*roi).toFixed(1)+'%':'0%';
  by('paperGuiStatPnl').textContent=signedMoney(Number.isFinite(pnl)?pnl:0)+' · '+roiText;
  by('paperGuiStatPnl').dataset.tone=paperTone(Number.isFinite(pnl)?pnl:0);
 }
 if(desk==='fomo'){
  const {wins,losses}=fomoWinLoss(fomo);
  if(by('paperGuiStatWin'))by('paperGuiStatWin').textContent=wins+'/'+losses;
  if(by('paperGuiStatOpen'))by('paperGuiStatOpen').textContent=String((fomo.open_positions||[]).length);
  if(by('paperGuiStatDd'))by('paperGuiStatDd').textContent=moneyUsd(fomoDrawdown(fomo));
  if(by('paperGuiFomoAuto')){
   by('paperGuiFomoAuto').setAttribute('aria-pressed',String(enabled));
   by('paperGuiFomoAuto').textContent=enabled?'Auto-Paper: ON':'Auto-Paper: PAUSED';
  }
  if(by('paperGuiFomoCash'))by('paperGuiFomoCash').textContent='Cash '+moneyUsd(Number(fomo.cash));
  if(by('paperGuiFomoEquity'))by('paperGuiFomoEquity').textContent='Equity '+moneyUsd(Number(fomo.equity));
  if(by('paperGuiFomoRugs'))by('paperGuiFomoRugs').textContent='Rugs dodged '+String((fomo.rejections||[]).length);
 }else{
  const wins=Number(oracle.wins)||0, losses=Number(oracle.losses)||0;
  if(by('paperGuiStatWin'))by('paperGuiStatWin').textContent=wins+'/'+losses;
  if(by('paperGuiStatOpen'))by('paperGuiStatOpen').textContent=String(Number(oracle.open_trades)||0);
  if(by('paperGuiStatDd'))by('paperGuiStatDd').textContent=moneyUsd(Number(oracle.max_drawdown)||0);
  const kelly=oracle.sizing_mode!=='fixed';
  if(by('paperGuiAuto')){
   by('paperGuiAuto').setAttribute('aria-pressed',String(enabled));
   by('paperGuiAuto').textContent=enabled?'Auto-Paper: ON':'Auto-Paper: PAUSED';
  }
  if(by('paperGuiKelly'))by('paperGuiKelly').setAttribute('aria-pressed',String(kelly));
  if(by('paperGuiFixed'))by('paperGuiFixed').setAttribute('aria-pressed',String(!kelly));
  if(by('paperGuiStakes'))by('paperGuiStakes').hidden=kelly;
  const stake=Number(oracle.fixed_stake)||25;
  if(typeof document.querySelectorAll==='function'){
   for(const btn of document.querySelectorAll('#paperGuiStakes [data-stake]'))btn.setAttribute('aria-pressed',String(Number(btn.dataset.stake)===stake));
  }
 }
 const feed=by('paperGuiFeed');
 if(!feed||typeof document.createElement!=='function')return;
 feed.replaceChildren();
 const rows=[];
 if(desk==='fomo'){
  for(const item of (fomo.open_positions||[]).slice(0,12))rows.push({label:(item.symbol||'TOKEN')+' · OPEN · '+moneyUsd(item.entry_usd),tone:'muted',pnl:null});
  for(const item of (fomo.closed_trades||[]).slice(0,12))rows.push({label:(item.symbol||'TOKEN')+' · '+(item.exit_reason||'CLOSED'),tone:paperTone(Number(item.pnl_usd)),pnl:Number(item.pnl_usd)});
 }else{
  for(const item of (oracle.recent_trades||[]).slice(0,8)){
   const pnlItem=Number(item.paper_pnl);
   rows.push({
    label:(item.asset||'')+' '+(item.locked_call||'')+' · '+moneyUsd(item.paper_stake)+(item.open?' · OPEN':''),
    tone:item.open?'muted':paperTone(pnlItem),
    pnl:item.open?null:pnlItem
   });
  }
 }
 for(const item of rows.slice(0,4)){
  const row=document.createElement('div');
  row.className='paper-fill';
  row.dataset.tone=item.tone;
  row.textContent=item.label+(Number.isFinite(item.pnl)?' · '+signedMoney(item.pnl):'');
  feed.append(row);
 }
 if(!feed.children.length){
  const empty=document.createElement('p');
  empty.className='intro';
  empty.textContent=desk==='fomo'?'No FOMO paper fills yet.':'No Oracle paper fills yet.';
  feed.append(empty);
 }
 paintPaperBrain();
}
function brainStatusLabel(brain,enabled){
 if(enabled===false)return 'PAUSED';
 const status=brain?.status||'';
 if(status==='PAUSED: Drawdown'||brain?.blocked_reason==='daily_drawdown'||brain?.guardrails?.daily_drawdown)return 'PAUSED: Drawdown';
 if(status==='COOLDOWN'||brain?.blocked_reason==='loss_streak_cooldown'||brain?.guardrails?.loss_streak_cooldown)return 'COOLDOWN';
 if(status==='CALIBRATING'||brain?.calibration?.sit_out)return 'CALIBRATING';
 if(status)return status;
 return 'ACTIVE';
}
function paintPaperBrain(){
 const desk=paperGuiDesk;
 const brain=desk==='fomo'?(lastFomoPaper?.brain||{}):(lastOracleBrain||{});
 const enabled=desk==='fomo'?lastFomoPaper?.enabled!==false:lastOraclePaper?.enabled!==false;
 if(by('paperGuiBrainStatus'))by('paperGuiBrainStatus').textContent=brainStatusLabel(brain,enabled);
 if(by('paperGuiBrainCalib')){
  if(desk==='fomo'){
   const avg=Number(brain.avg_safety_score);
   by('paperGuiBrainCalib').textContent=Number.isFinite(avg)?'Avg safety score '+avg.toFixed(0)+' / 100':'Avg safety score —';
  }else{
   const cal=brain.calibration||{};
   const wr=Number.isFinite(cal.win_rate)?(100*cal.win_rate).toFixed(0)+'%':'—';
   const be=Number.isFinite(cal.avg_ask)?(100*cal.avg_ask).toFixed(0)+'%':'—';
   const brier=Number.isFinite(cal.brier_score)?cal.brier_score.toFixed(3):'—';
   const kelly=Number.isFinite(cal.kelly_multiplier)?cal.kelly_multiplier.toFixed(2):'1.00';
   by('paperGuiBrainCalib').textContent='Win '+wr+' vs breakeven '+be+' · Brier '+brier+' · Kelly x'+kelly;
  }
 }
 const arena=by('paperGuiArena');
 if(!arena||typeof document.createElement!=='function')return;
 arena.replaceChildren();
 for(const row of brain.arena||[]){
  const line=document.createElement('div');
  const pnl=Number(row.net_pnl);
  const wr=Number.isFinite(row.win_rate)?(100*row.win_rate).toFixed(0)+'%':'—';
  const dd=Number.isFinite(row.max_drawdown)?moneyUsd(row.max_drawdown):'—';
  const name=document.createElement('strong');
  name.textContent=row.label||row.id||'Profile';
  const stats=document.createElement('span');
  stats.className='num';
  stats.textContent=(Number.isFinite(pnl)?signedMoney(pnl):'—')+' · '+wr+' · DD '+dd;
  line.append(name,stats);
  arena.append(line);
 }
}
async function postPaperJson(path,body){
 try{
  const res=await fetch(path,{method:'POST',credentials:'same-origin',headers:{'Content-Type':'application/json'},body:JSON.stringify(body||{})});
  if(res.status===401){location.assign('/admin/');return null;}
  if(!res.ok)return null;
  return await res.json();
 }catch{return null;}
}
async function refreshPaperGui(){
 await refreshScoreboard();
 await refreshFomoPaper();
 paintPaperGui();
}
function bindPaperGui(){
 if(!by('paperGuiToggle'))return;
 setPaperGuiOpen(readPaperGuiOpen());
 setPaperGuiDesk('oracle');
 by('paperGuiToggle').onclick=()=>setPaperGuiOpen(by('paperGui')?.dataset.open!=='true');
 if(by('paperGuiTabOracle'))by('paperGuiTabOracle').onclick=()=>setPaperGuiDesk('oracle');
 if(by('paperGuiTabFomo'))by('paperGuiTabFomo').onclick=()=>setPaperGuiDesk('fomo');
 if(by('paperGuiAuto'))by('paperGuiAuto').onclick=async()=>{
  const next=!(lastOraclePaper?.enabled!==false);
  const data=await postPaperJson('/admin/atlas/paper/config',{enabled:next});
  if(data?.paper){lastOraclePaper=data.paper;paintPaper(data.paper);}
  else await refreshScoreboard();
 };
 if(by('paperGuiFomoAuto'))by('paperGuiFomoAuto').onclick=async()=>{
  const next=!(lastFomoPaper?.enabled!==false);
  const data=await postPaperJson('/admin/atlas/fomo-paper/config',{enabled:next});
  if(data?.paper){lastFomoPaper=data.paper;paintFomoPaper(data.paper);}
  else await refreshFomoPaper();
 };
 if(by('paperGuiKelly'))by('paperGuiKelly').onclick=async()=>{
  const data=await postPaperJson('/admin/atlas/paper/config',{sizing_mode:'kelly'});
  if(data?.paper){lastOraclePaper=data.paper;paintPaper(data.paper);}
 };
 if(by('paperGuiFixed'))by('paperGuiFixed').onclick=async()=>{
  const data=await postPaperJson('/admin/atlas/paper/config',{sizing_mode:'fixed',fixed_stake:Number(lastOraclePaper?.fixed_stake)||25});
  if(data?.paper){lastOraclePaper=data.paper;paintPaper(data.paper);}
 };
 if(typeof document.querySelectorAll==='function'){
  for(const btn of document.querySelectorAll('#paperGuiStakes [data-stake]'))btn.onclick=async()=>{
   const data=await postPaperJson('/admin/atlas/paper/config',{sizing_mode:'fixed',fixed_stake:Number(btn.dataset.stake)});
   if(data?.paper){lastOraclePaper=data.paper;paintPaper(data.paper);}
  };
  for(const btn of document.querySelectorAll('[data-paper-preset]'))btn.onclick=()=>resetPaper('/admin/atlas/paper/reset',refreshPaperGui,Number(btn.dataset.paperPreset));
  for(const btn of document.querySelectorAll('[data-fomo-preset]'))btn.onclick=()=>resetPaper('/admin/atlas/fomo-paper/reset',refreshPaperGui,Number(btn.dataset.fomoPreset));
 }
 if(by('paperGuiReset'))by('paperGuiReset').onclick=()=>resetPaper('/admin/atlas/paper/reset',refreshPaperGui,Number(lastOraclePaper?.starting_balance)||500);
 if(by('paperGuiFomoReset'))by('paperGuiFomoReset').onclick=()=>resetPaper('/admin/atlas/fomo-paper/reset',refreshPaperGui,Number(lastFomoPaper?.starting_balance)||500);
 if(typeof document.addEventListener==='function'){
  document.addEventListener('keydown',e=>{if(e.key==='Escape'&&by('paperGui')?.dataset.open==='true')setPaperGuiOpen(false);});
 }
}
function svgNode(name,attrs){
 const el=document.createElementNS('http://www.w3.org/2000/svg',name);
 for(const [k,v] of Object.entries(attrs||{}))el.setAttribute(k,v);
 return el;
}
function drawReplay(replay){
 const svg=by('replayChart');
 if(!svg||typeof document.createElementNS!=='function')return;
 svg.replaceChildren();
 const points=Array.isArray(replay?.points)?replay.points.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1])):[];
 const w=640,h=240,pad=28;
 svg.setAttribute('viewBox','0 0 '+w+' '+h);
 if(!points.length){
  const label=svgNode('text',{x:pad,y:h/2,class:'replay-label'});
  label.textContent='No replay points stored for this cycle.';
  svg.append(label);
  return;
 }
 const prices=points.map(p=>p[1]);
 if(Number.isFinite(replay.target_price))prices.push(replay.target_price);
 let min=Math.min(...prices), max=Math.max(...prices);
 if(min===max){min-=1;max+=1;}
 const t0=points[0][0], t1=points.at(-1)[0]===t0?t0+1:points.at(-1)[0];
 const x=t=>pad+(w-2*pad)*((t-t0)/(t1-t0));
 const y=p=>h-pad-(h-2*pad)*((p-min)/(max-min));
 svg.append(svgNode('line',{x1:pad,y1:h-pad,x2:w-pad,y2:h-pad,class:'replay-grid'}));
 svg.append(svgNode('line',{x1:pad,y1:pad,x2:pad,y2:h-pad,class:'replay-grid'}));
 if(Number.isFinite(replay.target_price)){
  const ty=y(replay.target_price);
  svg.append(svgNode('line',{x1:pad,y1:ty,x2:w-pad,y2:ty,class:'replay-target'}));
  const tag=svgNode('text',{x:w-pad-4,y:ty-6,class:'replay-label','text-anchor':'end'});
  tag.textContent='Target';
  svg.append(tag);
 }
 const d=points.map((p,i)=>(i?'L':'M')+x(p[0]).toFixed(1)+' '+y(p[1]).toFixed(1)).join(' ');
 svg.append(svgNode('path',{d,class:'replay-path'}));
 if(Number.isFinite(replay.locked_at_ms)&&replay.locked_at_ms>=t0&&replay.locked_at_ms<=t1){
  const cx=x(replay.locked_at_ms);
  svg.append(svgNode('line',{x1:cx,y1:pad,x2:cx,y2:h-pad,class:'replay-call'}));
  const mark=svgNode('text',{x:cx+4,y:pad+12,class:'replay-label'});
  mark.textContent='Call';
  svg.append(mark);
 }
}
function paintReplay(replay){
 const drawer=by('replayDrawer');
 if(!drawer)return;
 drawer.hidden=false;
 const call=replay?.locked_call==='SIT_OUT'?'SIT OUT':(replay?.locked_call||'—');
 by('replayTitle').textContent=(replay?.asset||'Cycle')+' · '+(replay?.ticker||'replay');
 by('replayCall').textContent='Call '+call;
 by('replayAsk').textContent=Number.isFinite(replay?.call_ask)?('Ask '+(100*replay.call_ask).toFixed(1)+'¢'):'Ask —';
 by('replayEv').textContent=Number.isFinite(replay?.call_ev)?('EV '+(replay.call_ev>=0?'+':'')+(100*replay.call_ev).toFixed(1)+'¢'):'EV —';
 const settle=replay?.locked_call==='SIT_OUT'?'SIT OUT':replay?.correct===true?'WIN':replay?.correct===false?'LOSS':(replay?.outcome||'PENDING');
 by('replaySettle').textContent='Settlement '+settle;
 by('replaySettle').dataset.correct=replay?.correct===true?'yes':replay?.correct===false?'no':'skip';
 by('replayState').textContent=replay?.points?.length?'Target line, live path, and call timestamp for this 15-minute cycle.':'Replay points were not stored for this cycle.';
 drawReplay(replay||{});
}
async function openReplay(ticker,cached){
 if(cached?.points?.length){paintReplay(cached);return;}
 if(!ticker)return;
 try{
  const res=await fetch('/admin/atlas/scoreboard.json?replay='+encodeURIComponent(ticker),{cache:'no-store',credentials:'same-origin'});
  if(res.status===401){location.assign('/admin/');return;}
  if(!res.ok){paintReplay({ticker,points:[]});return;}
  paintReplay(await res.json());
 }catch{paintReplay({ticker,points:[]});}
}
async function refreshScoreboard(){
 try{
  const res=await fetch('/admin/atlas/scoreboard.json',{cache:'no-store',credentials:'same-origin'});
  if(res.status===401){location.assign('/admin/');return;}
  if(!res.ok)return;
  paintScoreboard(await res.json());
 }catch{}
}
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
 lastAdvisor=null;lastTicketSnap=null;paintAdvisor(null,false);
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
 if(by('earlyWarn'))by('earlyWarn').hidden=!early;
 by('earlyBadge').textContent=early?'EARLY WARNING':idle?'IDLE':'WATCH';
 by('earlyBadge').dataset.tone=early?'warn':idle?'':'good';
 if(idle){
  by('radarState').textContent=heldOn?'Last known · delayed':'Radar idle · waiting for Oracle research fields.';
  if(!heldOn){
   by('warnDir').textContent='Idle';by('warnScore').textContent='No warning score yet';
   by('bocpdScore').textContent='Idle';by('bocpdDetail').textContent='Regime-shift score idle';
   if(by('bocpdBar'))by('bocpdBar').style.width='0%';
   by('radarDrivers').textContent='Absorption / exhaustion / CVD idle';
   by('radarMeta').textContent='';
  }
 }else{
  const dir=pre?.target_side?('Toward '+pre.target_side):(s?.reversal||'Watching');
  by('warnDir').textContent=dir;
  by('warnScore').textContent=Number.isFinite(pre?.score)?('Warning score '+(100*pre.score).toFixed(0)+'%'):'Warning score pending';
  by('bocpdScore').textContent=Number.isFinite(bocpd?.score)?(100*bocpd.score).toFixed(0)+'%':'Idle';
  if(by('bocpdBar'))by('bocpdBar').style.width=(Number.isFinite(bocpd?.score)?Math.round(100*bocpd.score):0)+'%';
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
  by('radarState').textContent=early?'Early-warning conditions are present. Research only.':(heldOn?'Last known · delayed':'Radar watching · confirmation gates update with the live book.');
 }
 const book=s?.book, cents=v=>Number.isFinite(v)?(100*v).toFixed(1)+'¢':'—';
 if(book&&(Number.isFinite(book.yes_bid)||Number.isFinite(book.yes_ask))){
  lastBookAge=Number.isFinite(book.book_age_ms)?book.book_age_ms:lastBookAge;
  by('radarBook').textContent='YES '+cents(book.yes_bid)+' / '+cents(book.yes_ask)+' · NO '+cents(book.no_bid)+' / '+cents(book.no_ask)+' · book age '+(Number.isFinite(lastBookAge)?Math.round(lastBookAge/1000)+'s':'—');
 }else if(lastBookText){
  by('radarBook').textContent=lastBookText+(Number.isFinite(lastBookAge)?' · book age '+Math.round(lastBookAge/1000)+'s':'');
 }else if(!heldOn){
  by('radarBook').textContent='Kalshi bid/ask waiting · book age —';
 }
 for(const id of ['warnDir','warnScore','bocpdScore','bocpdDetail','radarDrivers','radarBook'])if(by(id))by(id).classList.toggle('held',!!heldOn);
}
function centsLabel(v,signed){
 if(!Number.isFinite(v))return '—';
 const n=v.toFixed(1)+'¢';
 return signed?(v>0?'+':'')+n:n;
}
function readBankroll(){
 const input=by('atlasBankroll');
 let stored=500;
 try{const raw=localStorage.getItem(BANKROLL_KEY);if(raw!=null&&raw!=='')stored=Number(raw);}catch{}
 if(input&&input.value!==''&&document.activeElement===input)return clampBankrollUsd(input.value);
 return clampBankrollUsd(input&&input.value!==''?input.value:stored);
}
function persistBankroll(value){
 const next=clampBankrollUsd(value);
 try{localStorage.setItem(BANKROLL_KEY,String(next));}catch{}
 const input=by('atlasBankroll');
 if(input&&document.activeElement!==input)input.value=String(Math.round(next)===next?next:next);
 return next;
}
function calledSide(action){
 return action==='ENTER_YES'?'YES':action==='ENTER_NO'?'NO':null;
}
function sideKelly(s,side,yes){
 const backend=side==='YES'?s?.kelly?.yes:s?.kelly?.no;
 if(Number.isFinite(backend))return Math.min(0.05,Math.max(0,backend>1?backend/100:backend));
 const p=side==='YES'?yes:Number.isFinite(yes)?1-yes:null;
 const ask=side==='YES'?s?.book?.yes_ask:s?.book?.no_ask;
 const sized=cappedQuarterKelly(p,ask);
 return Number.isFinite(sized)?sized:0;
}
function paintTicket(s,heldOn){
 if(!heldOn&&s)lastTicketSnap=s;
 const snap=s||(heldOn?lastTicketSnap:null);
 const action=snap?.advisor?.action;
 const side=calledSide(action);
 const entering=side==='YES'||side==='NO';
 const ask=entering?(side==='YES'?snap?.book?.yes_ask:snap?.book?.no_ask):null;
 const yes=Number.isFinite(snap?.yes)?(snap.yes>1?snap.yes/100:snap.yes):(lastEstimate&&lastEstimate.ticker===ticker?lastEstimate.yes/100:null);
 const pSide=side==='YES'?yes:side==='NO'&&Number.isFinite(yes)?1-yes:null;
 const ceiling=entering?maxPlusEvAskCents(pSide):null;
 const bankroll=readBankroll();
 const kelly=entering?sideKelly(snap,side,yes):null;
 const size=entering&&Number.isFinite(ask)&&ask>0&&Number.isFinite(kelly)?suggestedTicketSize(bankroll,kelly,ask):null;
 if(by('ticketAsk'))by('ticketAsk').textContent=entering&&Number.isFinite(ask)?(100*ask).toFixed(1)+'¢':'—';
 if(by('ticketCeiling'))by('ticketCeiling').textContent=entering&&Number.isInteger(ceiling)?('Max ask '+ceiling+'¢'):'—';
 if(by('ticketStake'))by('ticketStake').textContent=size?(dollars.format(size.stakeUsd)+' · '+size.contracts+' contracts'):'—';
 const asset=String(snap?.asset||(by('pair')&&by('pair').textContent)||'BTC').split(' ')[0];
 const link=by('kalshiLink');
 if(link){link.href=kalshiMarketUrl(asset);link.target='_blank';link.rel='noopener noreferrer';}
 const gates=by('ticketGates');
 if(gates){
  const confirmed=snap?.confirmed;
  const pass=entering&&confirmationPassed(confirmed)&&(!confirmed?.pick||confirmed.pick===side);
  if(entering&&!pass){
   gates.hidden=false;
   gates.textContent='Gates pending · '+(confirmed?.reason||'confirmation');
  }else{
   gates.hidden=true;
   gates.textContent='';
  }
 }
 for(const id of ['ticketAsk','ticketCeiling','ticketStake','ticketGates'])if(by(id))by(id).classList.toggle('held',!!heldOn&&!!snap);
}
function paintAdvisor(advisor,heldOn,snap){
 if(!heldOn)lastAdvisor=advisor||null;
 else if(advisor)lastAdvisor=advisor;
 const shown=advisor||(heldOn?lastAdvisor:null);
 const live=snap||(heldOn?lastTicketSnap:null);
 const action=by('advisorAction'), locked=by('advisorLocked'), reasons=by('advisorReasons'), flow=by('advisorFlow');
 if(!shown){
  action.textContent='WAITING';action.dataset.action='';action.dataset.tier='';
  locked.textContent='LOCKED: —';
  reasons.textContent='Waiting for Oracle advisor fields.';
  flow.textContent='Kalshi flow waiting';
  paintGlow('');
  for(const id of Object.values(sitOutFlagIds))by(id).hidden=true;
  by('advisorHeld').hidden=true;
  paintTicket(null,false);
 }else{
  const label=tradeCallLabel(shown.action,live?.confirmed);
  const tier=label.indexOf('CONFIRMED ')===0?'confirmed':(shown.action==='ENTER_YES'||shown.action==='ENTER_NO')?'call':'';
  action.textContent=label;
  action.dataset.action=shown.action||'';
  action.dataset.tier=tier;
  paintGlow(shown.action||'',tier);
  locked.textContent=advisorLockedLabel[shown.locked_call]||'LOCKED: —';
  reasons.textContent=(shown.reasons||[]).join(' · ')||'No advisor reasons yet';
  const mf=shown.market_flow||{};
  const bits=['YES drift '+centsLabel(mf.yes_drift_cents,true),'Spread '+centsLabel(mf.spread_cents,false),'Vol '+(Number.isFinite(mf.volume)?String(mf.volume):'—')];
  if(mf.smart_money==='YES'||mf.smart_money==='NO')bits.push('Smart-money '+mf.smart_money);
  flow.textContent=bits.join(' · ');
  const flags=shown.sit_out_flags||{};
  for(const [key,id] of Object.entries(sitOutFlagIds))by(id).hidden=flags[key]!==true;
  by('advisorHeld').hidden=!heldOn;
  if(!heldOn)maybeChime(by('pair').textContent.split(' ')[0]||'BTC',ticker,shown.action);
  paintTicket({...(live||{}),advisor:shown,yes:live?.yes??(lastEstimate?lastEstimate.yes/100:null)},heldOn);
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
 lastTicketSnap=s;
 paintAdvisor(s.advisor,false,s);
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
  paintConn('warn');
  if(!lastEstimate){by('prob').textContent='—';by('bar').style.width='0%';}
  by('reason').textContent=reason;
  showLastEstimate();
  return;
 }
 remember(stamp,true);markHeld(true);
 by('status').textContent='DELAYED';
 by('status').dataset.tone='warn';
 paintConn('warn');
 by('reason').textContent=reason||'Last known · delayed';
 if(lastEstimate&&lastEstimate.ticker===ticker){
  by('prob').textContent='YES '+lastEstimate.yes+'% · NO '+(100-lastEstimate.yes).toFixed(1)+'%';
  by('bar').style.width=lastEstimate.yes+'%';
 }
 if(lastLean)by('lean').textContent=lastLean;
 if(lastBookText)by('book').textContent=lastBookText;
 if(lastGap)by('gap').textContent=lastGap;
 if(lastEdge){by('edge').textContent=lastEdge;by('kelly').textContent=lastKelly;}
 if(lastAdvisor)paintAdvisor(lastAdvisor,true,lastTicketSnap);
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
 paintConn('warn');
 paintGlow('');
 paintRadar(null,false);if(by('earlyWarn'))by('earlyWarn').hidden=true;
 lastAdvisor=null;lastTicketSnap=null;paintAdvisor(null,false);
}
async function refresh(){
  if(typeof document==='undefined'||typeof document.getElementById!=='function'||!document.getElementById('scenario'))return;
  activeRequest?.abort();activeRequest=null;clearTimeout(timer);
 if(full)return;
  const mode=by('scenario').value,spot=mode==='spot',live=['live','eth','sol','xrp'].includes(mode)||spot;
 const asset=spot||mode==='live'||!live?'BTC':mode.toUpperCase();by('pair').textContent=asset+(spot?' / USD':' / INDEX');
 if(lastMode!==mode){clearTimeout(expires);clearReading('Connecting…');clearDiagnostics();}
 by('diagnostics').hidden=!live||spot;
 lastMode=mode;
 syncAssetPills();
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
    if(typeof document==='undefined'||typeof document.getElementById!=='function'||!document.getElementById('scenario'))return;
    if(res.status===401){location.assign('/admin/');return;}
    if(activeRequest!==controller)return;
    if(!res.ok){
      clearTimeout(expires);if(live){clearFlow();pause('Retrying…');const problem=await res.json().catch(()=>null);if(activeRequest===controller)by('reason').textContent=typeof problem?.error==='string'?[problem.error,problem.reason].filter(Boolean).join(' · '):'Waiting for fresh market data.';return;}
      throw Error();
    }
    const sample=await res.json();
    if(typeof document==='undefined'||typeof document.getElementById!=='function'||!document.getElementById('scenario'))return;
    if(activeRequest===controller){
      try{noteAtlasIntroReady();}catch{}
      clearTimeout(expires);if(spot){
 const remaining=sample.ttl-(performance.now()-started);
 if(!(remaining>0&&Number.isFinite(sample.price)&&sample.price>0&&Number.isFinite(sample.time)))throw Error();
 if(ticks.at(-1)?.time>sample.time)throw Error();
 if(!ticks.length||ticks.at(-1).time<sample.time)ticks.push({value:sample.price,time:sample.time});
 ticks=ticks.filter(p=>p.time>=sample.time-90000);
 const series=ticks;
 remember(sample.time);by('price').textContent=dollars.format(sample.price);
 by('status').textContent='SPOT';by('status').dataset.tone='good';paintConn('good');
 by('source').textContent='Coinbase · '+new Date(sample.time).toLocaleTimeString();
 by('movement').textContent='Last trade · BTC/USD';
 by('reason').textContent='Spot prices do not generate Oracle predictions.';
 draw({spot:true,series,target:sample.price});
 expires=setTimeout(()=>pause('Spot price expired. Retrying…'),remaining);
 return;
 }
 if(!live){render(sample);return;}
      const elapsed=performance.now()-started;
      const valid=sample.status==='fresh'&&sample.valid_for_ms>0;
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
        source:sample.ticker,reason:heldEstimate?'Last known · delayed':valid?(yes===null?(sample.warmup!=null?'Warming up · '+sample.warmup+' / 30 ticks':'Waiting for verified forecast inputs.'):'Live trade call · Manual execution on Kalshi.'):'Waiting for a fresh official index.'});
      if(heldEstimate){by('prob').classList.toggle('held',true);by('lean').classList.toggle('held',true);}
      if(valid)contract({...sample,yes:sample.yes??(lastEstimate?lastEstimate.yes/100:null),lean:sample.lean||lastLean||null},elapsed);
      else holdReading('Waiting for a fresh official index.');
      if(valid){
        const left=Math.max(1000,sample.valid_for_ms-elapsed);
        freshUntil=performance.now()+left;
        expires=setTimeout(expireLive,Math.max(1500,left));
      }
    }
  }catch(e){if(activeRequest===controller){clearFlow();pause('Feed unavailable. Retrying…');}}finally{clearTimeout(timeout);if(live&&!document.hidden&&activeRequest===controller)timer=setTimeout(refresh,spot?2500:livePollDelay(held,stamp));}
}
const watchAssets={BTC:'live',ETH:'eth',SOL:'sol',XRP:'xrp'};
const scanCards={};
function scannerActive(){
 try{return typeof document!=='undefined'&&!document.hidden&&(!full||terminalView==='oracle');}catch{return false;}
}
function paintScanAdvisor(c,data,heldOn){
 const yes=Number.isFinite(data?.yes)?Math.round(data.yes*1000)/10:c.yes;
 if(Number.isFinite(yes)){c.yes=yes;c.prob.textContent='P(YES) '+yes.toFixed(1)+'%';}
 else if(!c.prob.textContent||c.prob.textContent==='—')c.prob.textContent='P(YES) —';
 const action=data?.advisor?.action||c.action;
 if(action){
  c.action=action;
  c.pill.textContent=tradeCallLabel(action,data?.confirmed||c.confirmed);
  c.pill.dataset.action=action;
  c.pill.dataset.tier=c.pill.textContent.indexOf('CONFIRMED ')===0?'confirmed':'';
  if(data?.confirmed)c.confirmed=data.confirmed;
 }
 c.prob.classList.toggle('held',!!heldOn);
 c.pill.classList.toggle('held',!!heldOn);
 if(!heldOn&&data?.ticker)maybeChime(c.asset,data.ticker,action);
}
function setupScanner(){
  if(Object.keys(scanCards).length||typeof document.createElement!=='function')return;
  for(const [asset,mode] of Object.entries(watchAssets)){
    const card=document.createElement('article'),title=document.createElement('h2'),
      price=document.createElement('strong'),status=document.createElement('p'),
      time=document.createElement('p'),button=document.createElement('button'),
      prob=document.createElement('p'),pill=document.createElement('span');
    title.textContent=asset+' · 15m';price.textContent='—';price.className='scan-price';
    status.className='scan-status';status.textContent='Waiting for official index';
    prob.className='scan-prob num';prob.textContent='P(YES) —';
    pill.className='tag scan-pill advisor-pill';pill.textContent='WAITING';
    button.type='button';button.textContent='Open '+asset+' chart';
    const open=()=>{by('scenario').value=mode;if(full)toggle(false);else refresh();};
    button.onclick=open;card.onclick=open;card.tabIndex=0;
    card.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();open();}});
    card.dataset.asset=asset;
    card.append(title,price,status,time,button,prob,pill);by('scanner').append(card);
    scanCards[asset]={asset,price,status,time,prob,pill,stamp:0,expiry:null,contract:'',controller:null,timer:null,yes:null,action:'',confirmed:null};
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
 if(!c||!scannerActive())return;
 clearTimeout(c.timer);c.timer=null;
 c.controller?.abort();
 const ctl=new AbortController();c.controller=ctl;
 const start=performance.now();
 const deadline=setTimeout(()=>ctl.abort(),6500);
 try{
  const res=await fetch('/admin/atlas/live?asset='+asset,{signal:ctl.signal,cache:'no-store',credentials:'same-origin'});
  if(typeof document==='undefined'||typeof document.getElementById!=='function')return;
  if(c.controller!==ctl)return;
  if(res.status===401){location.assign('/admin/');return;}
  if(!res.ok){const problem=await res.json().catch(()=>null);throw Error(problem?.error==='Backend authorization unavailable'?'Backend connection needs attention':'Waiting for official index');}
  const data=await res.json(),elapsed=performance.now()-start,left=Math.max(1000,data.valid_for_ms-elapsed);
  if(typeof document==='undefined'||typeof document.getElementById!=='function')return;
  if(c.controller!==ctl)return;
  if(data.ticker&&c.contract&&data.ticker!==c.contract){
   c.stamp=0;
   if(c.price.textContent&&c.price.textContent!=='—'){c.price.classList.toggle('held',true);c.status.textContent='Last known · delayed';paintScanAdvisor(c,null,true);}
  }
  c.contract=data.ticker||c.contract;
  if(data.asset!==asset||data.status!=='fresh'||!(data.valid_for_ms>0)||!Number.isFinite(data.value)||!Number.isFinite(data.source_ms)||data.source_ms<c.stamp)throw Error('Waiting for official index');
  c.stamp=data.source_ms;c.price.textContent=dollars.format(data.value);c.price.classList.toggle('held',false);
  c.time.textContent='Index updated '+new Date(c.stamp).toLocaleTimeString();
  c.status.textContent='LIVE · '+(data.transport==='rest'?'official REST':'official live feed');
  paintScanAdvisor(c,data,false);
  clearTimeout(c.expiry);
  c.expiry=setTimeout(()=>{c.price.classList.toggle('held',true);c.status.textContent='Last known · delayed';paintScanAdvisor(c,null,true);},Math.max(1500,left));
 }catch(err){if(c.controller===ctl&&typeof document!=='undefined'&&typeof document.getElementById==='function'){clearTimeout(c.expiry);const heldPrice=c.price.textContent&&c.price.textContent!=='—';if(heldPrice){c.price.classList.toggle('held',true);paintScanAdvisor(c,null,true);}c.status.textContent=heldPrice||c.stamp?'Last known · delayed':err?.message==='Backend connection needs attention'?err.message:'Waiting for official index';}}
 finally{
  clearTimeout(deadline);
  if(c.controller===ctl&&scannerActive())c.timer=setTimeout(()=>refreshMarket(asset),1000);
 }
}
function runScanner(){
 if(!scannerActive()||typeof document.createElement!=='function')return;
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
  by('terminalNote').textContent=view==='finance'?'Kalshi Financials · Read-only quotes and finalized results. No forecast without a verified settlement reference.':view==='fomo'?'Solana discovery plus a $500 paper bot. This view never submits live orders or uses wallet keys.':'Official Oracle index prices. Delayed prices never generate live estimates.';
 stopScanner();stopFinance();stopFomo();
 if(view==='finance')runFinance();else if(view==='fomo'){refreshFomoPaper();runFomo();}else runScanner();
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
 stopFomo();refreshFomoPaper();const ctl=new AbortController();fomoCtl=ctl;const timeout=setTimeout(()=>ctl.abort(),14000);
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
  by('diagStatus').textContent='Research snapshot · '+new Date(d.source_ms).toLocaleTimeString()+' · Research only';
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
 else{stopFomo();stopFinance();by('scanner').hidden=false;refresh();runScanner();}
}
by('quick').onclick=()=>toggle(false);by('full').onclick=()=>toggle(true);
by('scenario').addEventListener('change',refresh);
for(const id of ['range','levels'])by(id).addEventListener('change',()=>{tvNeedFit=true;if(lastChart)draw(lastChart);});
if(typeof document.querySelectorAll==='function'){
 for(const btn of document.querySelectorAll('.asset-pill'))btn.addEventListener('click',()=>{by('scenario').value=btn.dataset.mode;refresh();});
}
if(by('chimeToggle'))by('chimeToggle').onclick=()=>{
 try{localStorage.setItem(CHIME_KEY,chimeEnabled()?'off':'on');}catch{}
 syncChimeButton();
 if(chimeEnabled())playChime();
};
syncChimeButton();
syncAssetPills();
if(by('atlasBankroll')){
 let stored=500;
 try{const raw=localStorage.getItem(BANKROLL_KEY);if(raw!=null&&raw!=='')stored=clampBankrollUsd(raw);}catch{}
 by('atlasBankroll').value=String(stored);
 const onBankroll=()=>{persistBankroll(by('atlasBankroll').value);paintTicket(lastTicketSnap,false);};
 by('atlasBankroll').addEventListener('input',onBankroll);
 by('atlasBankroll').addEventListener('change',()=>{const next=persistBankroll(by('atlasBankroll').value);by('atlasBankroll').value=String(next);paintTicket(lastTicketSnap,false);});
}
if(by('replayClose'))by('replayClose').onclick=()=>{by('replayDrawer').hidden=true;};
if(by('paperReset'))by('paperReset').onclick=()=>resetPaper('/admin/atlas/paper/reset',refreshScoreboard);
if(by('fomoPaperReset'))by('fomoPaperReset').onclick=()=>resetPaper('/admin/atlas/fomo-paper/reset',refreshFomoPaper);
bindPaperGui();
document.addEventListener('visibilitychange',()=>{
 syncAtlasPageVisibility();
 if(document.hidden){stopScanner();if(full){stopFinance();stopFomo();}else refresh();}
 else if(!full){refresh();runScanner();refreshScoreboard();refreshFomoPaper();}
 else setTerminal(terminalView);
});
const BG_MODE_KEY='atlas_bg_mode';
let bgMotionOverride=false;
function readBgMode(){
 try{return localStorage.getItem(BG_MODE_KEY)==='off'?'off':'video';}catch{return 'video';}
}
function writeBgMode(mode){
 try{localStorage.setItem(BG_MODE_KEY,mode==='off'?'off':'video');}catch{}
}
function atlasBgReducedMotion(){
 try{return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}
}
function atmosphereHost(){
 return typeof document.querySelector==='function'?document.querySelector('.atlas-atmosphere'):null;
}
function atlasBgFrame(){
 try{return typeof document.getElementById==='function'?document.getElementById('bgVideo'):null;}catch{return null;}
}
function ensureBgFrame(){
 let frame=atlasBgFrame();
 if(frame)return frame;
 const host=atmosphereHost();
 if(!host||typeof document.createElement!=='function')return null;
 frame=document.createElement('video');
 frame.id='bgVideo';
 frame.className='atlas-bg-video';
 frame.autoplay=true;
 frame.muted=true;
 frame.defaultMuted=true;
 frame.loop=true;
 frame.playsInline=true;
 frame.preload='metadata';
 frame.setAttribute('autoplay','');
 frame.setAttribute('muted','');
 frame.setAttribute('loop','');
 frame.setAttribute('playsinline','');
 frame.setAttribute('preload','metadata');
 frame.setAttribute('aria-hidden','true');
 frame.tabIndex=-1;
 const source=document.createElement('source');
 source.src=ATLAS_BG_VIDEO_SRC;
 source.type='video/mp4';
 frame.appendChild(source);
 host.insertBefore(frame,host.firstChild);
 return frame;
}
function releaseBgFrame(frame){
 if(!frame)return;
 try{if(typeof frame.pause==='function')frame.pause();}catch{}
 try{
  const sources=typeof frame.querySelectorAll==='function'?[...frame.querySelectorAll('source')]:[];
  for(const source of sources){
   try{source.removeAttribute?.('src');}catch{}
   try{source.remove?.();}catch{}
  }
 }catch{}
 try{frame.removeAttribute?.('src');}catch{}
 try{if('src' in frame)frame.src='';}catch{}
 try{if(typeof frame.load==='function')frame.load();}catch{}
 try{if(typeof frame.remove==='function')frame.remove();}
 catch{frame.hidden=true;}
}
function removeBgFrame(){
 releaseBgFrame(atlasBgFrame());
}
function pauseAtlasBgPlayback(){
 const bgVideo=atlasBgFrame();
 if(!bgVideo)return;
 try{if(typeof bgVideo.pause==='function')bgVideo.pause();}catch{}
}
function syncAtlasPageVisibility(){
 const hidden=typeof document!=='undefined'&&!!document.hidden;
 try{if(document.documentElement)document.documentElement.dataset.pageHidden=hidden?'1':'0';}catch{}
 if(hidden)pauseAtlasBgPlayback();
 else kickAtlasBgPlayback();
}
function syncBgToggle(){
 const on=readBgMode()==='video', btn=by('bgToggle');
 if(!btn)return;
 btn.setAttribute('aria-pressed',String(on));
 btn.textContent=on?'BG: Video':'BG: Static';
}
function hideThemeImage(){
 const img=by('themeImage');
 if(!img)return;
 img.hidden=true;
}
function loadThemeImage(bust){
 const img=by('themeImage');
 if(!img)return;
 if(readBgMode()==='video'){
  img.hidden=true;
  return;
 }
 const next='/admin/atlas/background'+(bust?'?updated='+bust:'');
 if(img.getAttribute('src')!==next)img.src=next;
 else if(img.complete&&img.naturalWidth)img.hidden=false;
}
function mountBgVideo(){
 syncBgToggle();
 if(readBgMode()!=='video'){
  removeBgFrame();
  loadThemeImage();
  return;
 }
 hideThemeImage();
 const frame=ensureBgFrame();
 if(!frame)return;
 frame.hidden=false;
 frame.muted=true;
 frame.loop=true;
 frame.playsInline=true;
 kickAtlasBgPlayback();
}
const themeImg=by('themeImage'),themeStatus=by('themeStatus');
themeImg.onload=()=>{themeImg.hidden=readBgMode()==='video';};
themeImg.onerror=()=>{themeImg.hidden=true;};
if(by('bgToggle'))by('bgToggle').onclick=()=>{
 const next=readBgMode()==='video'?'off':'video';
 writeBgMode(next);
 if(next==='video')bgMotionOverride=true;
 mountBgVideo();
};
function kickAtlasBgPlayback(){
 if(readBgMode()!=='video')return;
 if(typeof document!=='undefined'&&document.hidden)return;
 const bgVideo=atlasBgFrame();
 if(!bgVideo)return;
 try{bgVideo.muted=true;}catch{}
 if(atlasBgReducedMotion()&&!bgMotionOverride){
  try{if(typeof bgVideo.pause==='function')bgVideo.pause();}catch{}
  return;
 }
 try{bgVideo.play().catch(()=>{});}catch{}
}
mountBgVideo();
kickAtlasBgPlayback();
syncAtlasPageVisibility();
if(typeof document.addEventListener==='function'){
 document.addEventListener('pointerdown',kickAtlasBgPlayback,{once:true,passive:true});
 document.addEventListener('click',kickAtlasBgPlayback,{once:true});
}
by('themeFile').onchange=async()=>{
 const choice=by('themeFile').files?.[0];if(!choice)return;
 if(choice.size>768000){themeStatus.textContent='Choose an image under 750 KB.';return;}
 themeStatus.textContent='Saving the private background…';
 try{
  const r=await fetch('/admin/atlas/background',{method:'PUT',signal:AbortSignal.timeout(12000),credentials:'same-origin',headers:{'Content-Type':choice.type},body:choice});
  if(r.status===401){location.assign('/admin/');return;}
  if(!r.ok){const info=await r.json().catch(()=>null);throw Error(info?.error||'Background could not be saved.');}
  const imgType=(await r.json()).type;themeImg.dataset.animated=String(imgType!=='image/png');
  if(readBgMode()==='video'){writeBgMode('off');mountBgVideo(false);}
  loadThemeImage(Date.now());
  themeStatus.textContent='Background saved to private Atlas HQ.';
 }catch(e){themeStatus.textContent=e?.message||'Background could not be saved.';}
};
const FX_MODE_KEY='atlas_fx_mode';
let lastAtmosphere=null;
function readFxMode(){
 try{return localStorage.getItem(FX_MODE_KEY)==='off'?'off':'on';}catch{return 'on';}
}
function writeFxMode(mode){
 try{localStorage.setItem(FX_MODE_KEY,mode==='off'?'off':'on');}catch{}
}
function fxRoot(){
 return typeof document!=='undefined'&&document.documentElement?document.documentElement:null;
}
function atlasCompactViewport(){
 try{
  if(typeof matchMedia!=='function')return false;
  const mq=matchMedia('(max-width: 900px), (hover: none) and (pointer: coarse)');
  if(!mq||!mq.matches)return false;
  if(typeof mq.media==='string'&&mq.media)return true;
  return typeof innerWidth==='number'&&innerWidth<=900;
 }catch{return false;}
}
function fxParticleCount(){
 return atlasCompactViewport()?10:28;
}
function paintFxLayer(weather){
 const layer=by('fxLayer');
 if(!layer||typeof layer.replaceChildren!=='function')return;
 layer.replaceChildren();
  if(readFxMode()!=='on'||typeof document.createElement!=='function')return;
  const kind=weather==='snow'?'fx-flake':weather==='rain'?'fx-drop':null;
 if(!kind)return;
 const count=fxParticleCount();
 for(let i=0;i<count;i++){
  const bit=document.createElement('span');
  bit.className=kind;
  bit.dataset.i=String(i);
  layer.append(bit);
 }
}
function fxToggleLabel(on,info){
 if(!on)return 'FX: Off';
 const holiday=info?.holiday_label||classifyHoliday().holiday_label;
 const temp=Number.isFinite(Number(info?.temp_f))?Math.round(Number(info.temp_f))+'°F ':'';
 const condition=info?.condition||'';
 return ('FX: '+holiday+(temp||condition?' · ':'')+temp+condition).trim();
}
function atlasDomReady(){
 return typeof document!=='undefined'&&typeof document.getElementById==='function';
}
function applyAtmosphere(info,on=readFxMode()==='on'){
 if(!atlasDomReady())return;
 const root=fxRoot();
 if(root){
  root.dataset.fx=on?'on':'off';
  if(on){
   root.dataset.holiday=info?.holiday||classifyHoliday().holiday;
   root.dataset.weather=info?.weather||'clear';
  }else{
   delete root.dataset.holiday;
   delete root.dataset.weather;
  }
 }
 const btn=by('fxToggle');
 if(btn){
  btn.setAttribute('aria-pressed',String(on));
  btn.textContent=fxToggleLabel(on,info);
 }
 paintFxLayer(on?(info?.weather||'clear'):'');
}
async function loadAtmosphere(){
 if(!atlasDomReady())return;
 const on=readFxMode()==='on';
 if(!on){applyAtmosphere(lastAtmosphere,false);return;}
 applyAtmosphere(lastAtmosphere||{...classifyHoliday(),weather:'clear',condition:'Clear',temp_f:null},true);
 try{
  const res=await fetch('/admin/atlas/atmosphere.json',{cache:'no-store',credentials:'same-origin'});
  if(!atlasDomReady())return;
  if(res.status===401){location.assign('/admin/');return;}
  if(!res.ok)throw Error();
  const data=await res.json();
  lastAtmosphere={
   holiday:typeof data.holiday==='string'?data.holiday:classifyHoliday().holiday,
   holiday_label:typeof data.holiday_label==='string'?data.holiday_label:classifyHoliday().holiday_label,
   weather:typeof data.weather==='string'?data.weather:'clear',
   condition:typeof data.condition==='string'?data.condition:'Clear',
   temp_f:Number.isFinite(Number(data.temp_f))?Number(data.temp_f):null,
   city:typeof data.city==='string'?data.city:'',
   is_day:data.is_day!==false
  };
  applyAtmosphere(lastAtmosphere,true);
 }catch{
  applyAtmosphere(lastAtmosphere||{...classifyHoliday(),weather:'clear',condition:'Clear',temp_f:null},true);
 }
}
if(by('fxToggle'))by('fxToggle').onclick=()=>{
 writeFxMode(readFxMode()==='on'?'off':'on');
 if(readFxMode()==='on')loadAtmosphere();
 else applyAtmosphere(lastAtmosphere,false);
};
applyAtmosphere(lastAtmosphere,readFxMode()==='on');
loadAtmosphere();
const media=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)');
if(media?.matches){themeImg.dataset.animated='true';}
const ATLAS_INTRO_KEY='atlas_intro_seen';
const ATLAS_INTRO_MS=2400;
const ATLAS_INTRO_FADE_MS=280;
const ATLAS_INTRO_READY_MS=1500;
const ATLAS_INTRO_FAILSAFE_MS=3400;
let atlasIntroTimer=null,atlasIntroFadeTimer=null,atlasIntroReadyTimer=null,atlasIntroFailsafeTimer=null,atlasIntroTick=null,atlasIntroDismissed=false,atlasIntroActive=false,atlasIntroStarted=0,atlasIntroOracleState='wait',atlasIntroFallback=false;
function atlasIntroReducedMotion(){
 try{return typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}
}
function atlasIntroSeen(){
 try{return sessionStorage.getItem(ATLAS_INTRO_KEY)==='1';}catch{return false;}
}
function atlasIntroForced(){
 try{
  const search=typeof location!=='undefined'?String(location.search||''):'';
  if(typeof URLSearchParams==='function')return new URLSearchParams(search).get('intro')==='1';
  return /(?:^|[?&])intro=1(?:&|$)/.test(search);
 }catch{return false;}
}
function markAtlasIntroSeen(){
 try{sessionStorage.setItem(ATLAS_INTRO_KEY,'1');}catch{}
}
function stopAtlasIntroTick(){
 if(atlasIntroTick){clearInterval(atlasIntroTick);atlasIntroTick=null;}
}
function setAtlasIntroCheck(rowId,stateId,cls,label){
 const row=by(rowId);
 if(row){
  row.classList?.remove?.('is-wait','is-ok','is-warn');
  row.classList?.add?.(cls);
 }
 const state=by(stateId);
 if(state)state.textContent=label;
}
function atlasIntroVideoCheck(){
 try{
  if(readBgMode()!=='video')return {cls:'is-ok',label:'BG: Static'};
  const video=atlasBgFrame();
  if(video&&Number(video.readyState)>=2)return {cls:'is-ok',label:'Ready'};
  if(atlasIntroFallback)return {cls:'is-warn',label:video?'Buffering…':'Standby'};
  return {cls:'is-wait',label:'Checking…'};
 }catch{return {cls:atlasIntroFallback?'is-warn':'is-wait',label:atlasIntroFallback?'Standby':'Checking…'};}
}
function atlasIntroOracleCheck(){
 if(atlasIntroOracleState==='ok')return {cls:'is-ok',label:'Live'};
 if(atlasIntroFallback)return {cls:'is-warn',label:'Queued'};
 return {cls:'is-wait',label:'Syncing…'};
}
function atlasIntroPaperCheck(){
 if(lastOraclePaper||lastFomoPaper)return {cls:'is-ok',label:'Linked'};
 if(atlasIntroFallback)return {cls:'is-warn',label:'Standby'};
 return {cls:'is-wait',label:'Queued'};
}
function atlasIntroFxCheck(){
 try{
  if(readFxMode()!=='on')return {cls:'is-ok',label:'FX: Off'};
  if(lastAtmosphere){
   const weather=lastAtmosphere.condition||lastAtmosphere.weather||'Loaded';
   const holiday=lastAtmosphere.holiday_label||'';
   return {cls:'is-ok',label:(holiday?holiday+' · ':'')+weather};
  }
  if(atlasIntroFallback)return {cls:'is-warn',label:'Standby'};
  return {cls:'is-wait',label:'Loading…'};
 }catch{return {cls:atlasIntroFallback?'is-warn':'is-wait',label:atlasIntroFallback?'Standby':'Loading…'};}
}
function setAtlasIntroProgress(pct){
 const exact=Math.max(0,Math.min(100,Math.round(pct)));
 const stepped=Math.max(0,Math.min(100,Math.round(exact/5)*5));
 const fill=by('atlasIntroBarFill');
 if(fill)fill.setAttribute('data-p',String(stepped));
 const label=by('atlasIntroPct');
 if(label)label.textContent=exact+'%';
}
function paintAtlasIntroTelemetry(){
 if(!atlasIntroActive||atlasIntroDismissed)return;
 if(typeof document!=='undefined'&&document.hidden)return;
 const video=atlasIntroVideoCheck();
 const oracle=atlasIntroOracleCheck();
 const paper=atlasIntroPaperCheck();
 const fx=atlasIntroFxCheck();
 setAtlasIntroCheck('atlasIntroVideo','atlasIntroVideoState',video.cls,video.label);
 setAtlasIntroCheck('atlasIntroOracle','atlasIntroOracleState',oracle.cls,oracle.label);
 setAtlasIntroCheck('atlasIntroPaper','atlasIntroPaperState',paper.cls,paper.label);
 setAtlasIntroCheck('atlasIntroFx','atlasIntroFxState',fx.cls,fx.label);
 const checks=[video,oracle,paper,fx];
 const done=checks.filter(item=>item.cls!=='is-wait').length;
 const elapsed=atlasIntroStarted?Math.min(1,(Date.now()-atlasIntroStarted)/ATLAS_INTRO_MS):0;
 const pct=Math.min(100,Math.round(Math.max(done/4,elapsed)*100));
 setAtlasIntroProgress(done===4?100:pct);
 const ready=done===4||atlasIntroFallback;
 const badge=by('atlasIntroBadge');
 if(badge){
  badge.textContent=ready?'READY':'BOOTING';
  badge.setAttribute('data-state',ready?'ready':'booting');
 }
 const status=by('atlasIntroStatus');
 if(status)status.textContent=ready?'Ready':'Booting Atlas…';
}
function hideAtlasIntro(){
 atlasIntroActive=false;
 atlasIntroDismissed=true;
 stopAtlasIntroTick();
 clearTimeout(atlasIntroTimer);clearTimeout(atlasIntroFadeTimer);clearTimeout(atlasIntroReadyTimer);clearTimeout(atlasIntroFailsafeTimer);
 atlasIntroTimer=atlasIntroFadeTimer=atlasIntroReadyTimer=atlasIntroFailsafeTimer=null;
 try{
  const overlay=by('atlasIntro');
  if(!overlay)return;
  overlay.hidden=true;
  overlay.classList?.remove?.('is-on','is-leaving');
  overlay.setAttribute?.('aria-hidden','true');
  overlay.setAttribute?.('aria-modal','false');
 }catch{}
 try{kickAtlasBgPlayback();}catch{}
}
function noteAtlasIntroReady(){
 atlasIntroOracleState='ok';
 if(!atlasIntroActive||atlasIntroDismissed)return;
 paintAtlasIntroTelemetry();
}
function fallbackAtlasIntroChecks(){
 if(!atlasIntroActive||atlasIntroDismissed)return;
 atlasIntroFallback=true;
 paintAtlasIntroTelemetry();
}
function dismissAtlasIntro(immediate){
 if(atlasIntroDismissed&&!atlasIntroActive)return;
 markAtlasIntroSeen();
 const overlay=by('atlasIntro');
 const skipMotion=immediate||atlasIntroReducedMotion();
 atlasIntroActive=false;
 atlasIntroDismissed=true;
 stopAtlasIntroTick();
 clearTimeout(atlasIntroTimer);clearTimeout(atlasIntroReadyTimer);
 atlasIntroTimer=atlasIntroReadyTimer=null;
 try{kickAtlasBgPlayback();}catch{}
 if(!overlay||skipMotion){hideAtlasIntro();return;}
 overlay.classList?.add?.('is-leaving');
 clearTimeout(atlasIntroFadeTimer);
 atlasIntroFadeTimer=setTimeout(hideAtlasIntro,ATLAS_INTRO_FADE_MS);
}
function onAtlasIntroKey(event){
 if(!atlasIntroActive||atlasIntroDismissed)return;
 const key=event.key;
 if(key!=='Escape'&&key!=='Enter'&&key!==' ')return;
 event.preventDefault();
 event.stopPropagation();
 try{kickAtlasBgPlayback();}catch{}
 dismissAtlasIntro(true);
}
function onAtlasIntroSkip(event){
 try{kickAtlasBgPlayback();}catch{}
 if(event&&event.type==='click')dismissAtlasIntro(true);
}
function startAtlasIntro(){
 const overlay=by('atlasIntro');
 if(!overlay)return;
 if((atlasIntroSeen()&&!atlasIntroForced())||atlasIntroReducedMotion()){
  markAtlasIntroSeen();
  hideAtlasIntro();
  try{kickAtlasBgPlayback();}catch{}
  return;
 }
 atlasIntroDismissed=false;
 atlasIntroActive=true;
 atlasIntroFallback=false;
 atlasIntroOracleState='wait';
 atlasIntroStarted=Date.now();
 markAtlasIntroSeen();
 overlay.hidden=false;
 overlay.classList?.add?.('is-on');
 overlay.classList?.remove?.('is-leaving');
 overlay.removeAttribute?.('aria-hidden');
 overlay.setAttribute?.('aria-modal','true');
 const status=by('atlasIntroStatus');
 if(status)status.textContent='Booting Atlas…';
 const badge=by('atlasIntroBadge');
 if(badge){badge.textContent='BOOTING';badge.setAttribute('data-state','booting');}
 setAtlasIntroProgress(0);
 overlay.addEventListener?.('pointerdown',onAtlasIntroSkip,{passive:true});
 overlay.addEventListener?.('click',onAtlasIntroSkip);
 const skip=by('atlasIntroSkip');
 if(skip)skip.addEventListener?.('click',onAtlasIntroSkip);
 if(typeof document.addEventListener==='function')document.addEventListener('keydown',onAtlasIntroKey,true);
 paintAtlasIntroTelemetry();
 stopAtlasIntroTick();
 atlasIntroTick=setInterval(paintAtlasIntroTelemetry,80);
 atlasIntroReadyTimer=setTimeout(fallbackAtlasIntroChecks,ATLAS_INTRO_READY_MS);
 atlasIntroTimer=setTimeout(()=>dismissAtlasIntro(false),ATLAS_INTRO_MS);
 atlasIntroFailsafeTimer=setTimeout(hideAtlasIntro,ATLAS_INTRO_FAILSAFE_MS);
}
try{startAtlasIntro();}catch{try{hideAtlasIntro();}catch{}}
runScanner();
refreshScoreboard();
refreshFomoPaper();
scoreTimer=setInterval(refreshScoreboard,60000);
paperGuiTimer=setInterval(refreshPaperGui,15000);
refresh();
`;

const introBoot = `(function(){
 try{
  var reduce=typeof matchMedia==='function'&&matchMedia('(prefers-reduced-motion: reduce)').matches;
  var forced=false;
  try{forced=new URLSearchParams(location.search).get('intro')==='1';}catch(e){}
  var seen=false;
  try{seen=sessionStorage.getItem('atlas_intro_seen')==='1';}catch(e){}
  if(reduce||(seen&&!forced))return;
  var overlay=document.getElementById('atlasIntro');
  if(!overlay)return;
  overlay.hidden=false;
  overlay.classList.add('is-on');
  overlay.removeAttribute('aria-hidden');
 }catch(e){}
})();`;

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
  const headers={...baseline,'Referrer-Policy':'strict-origin-when-cross-origin','X-Frame-Options':'DENY',
    'Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self'; connect-src 'self'; img-src 'self'; media-src 'self'; frame-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"};
  if(!['GET','HEAD'].includes(request.method))return Response.json({error:'Method not allowed'},{status:405,headers:{...headers,Allow:'GET, HEAD'}});
  const deliver=(content,type,status=200)=>new Response(request.method==='HEAD'?null:content,{status,headers:{...headers,'Content-Type':type}});
  const path=url.pathname;
  if(atlasPages.has(path))return deliver(html.replace('<!--live-option-->','<option value="live">Oracle · BTC index</option>'),'text/html; charset=utf-8');
  if(path===root+'spot')return spotPrice(headers);
  if(path===root+'atlas.css')return deliver(css,'text/css; charset=utf-8');
  if(path===root+'atlas.js')return deliver(js,'text/javascript; charset=utf-8');
  if(path===root+'atlas-intro-boot.js')return deliver(introBoot,'text/javascript; charset=utf-8');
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

