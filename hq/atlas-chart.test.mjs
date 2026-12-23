import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartPivots,chartPoints,serveAtlas,maxPlusEvAskCents,kalshiMarketUrl,tradeCallLabel,livePollDelay,atlasRapEmbedUrl} from './atlas.mjs';
import {sanitizeAtlas} from './atlas-live.mjs';

const chart=(...prices)=>prices.map((value,i)=>({value,time_ms:5000*i}));
test('nearest confirmed high and low bracket the last sample',()=>{
  assert.deepEqual(chartPivots(chart(100,95,100,105,100,103,101)),
                   {support:100,resistance:105});
});
test('right-hand bucket must finish and gaps cannot confirm a pivot',()=>{
  assert.deepEqual(chartPivots(chart(100,95,100)),{support:null,resistance:null});
  const gapped=chart(100,95,100,105,100).filter(p=>p.time_ms!==10000);
  assert.deepEqual(chartPivots(gapped),{support:null,resistance:null});
});
test('toggle and range redraw cached chart only; preview and Coinbase are not labeled official pivots',async()=>{
  const serve=path=>{const url=new URL('https://atlas.example/admin/atlas/'+path);return serveAtlas(new Request(url),url,{}).text();};
  assert.match(await serve(''),/id="levels" checked/);
  const js=await serve('atlas.js');
  assert.match(js,/for\(const id of \['range','levels'\]\).*if\(lastChart\)draw\(lastChart\)/);
  assert.match(js,/by\('levelTools'\).hidden=s.mode!=='live'\|\|!!s.spot/);
  assert.match(js,/LightweightCharts/);
  assert.match(js,/createChart/);
  assert.match(js,/AreaSeries/);
  assert.match(js,/function drawReplay/);
  assert.match(js,/createElementNS/);
  assert.match(js,/c\.timer=setTimeout\(\(\)=>refreshMarket\(asset\),1000\)/);
  assert.doesNotMatch(js,/setTimeout\(runScanner,2200\)/);
  assert.match(js,/function livePollDelay/);
  assert.match(js,/function expireLive/);
  assert.match(js,/function holdReading/);
  assert.match(js,/sample\.status==='fresh'&&sample\.valid_for_ms>0/);
  assert.match(js,/Math\.max\(1000,sample\.valid_for_ms-elapsed\)/);
  assert.match(js,/Math\.max\(1500,left\)/);
  assert.doesNotMatch(js,/left<=0\)return 0/);
  assert.match(await serve(''),/Pre-reversal Radar/);
  assert.match(await serve(''),/Call &amp; Entry Advisor/);
  assert.match(await serve(''),/id="advisorAction"/);
  assert.match(await serve(''),/id="advisorHeld"/);
  assert.match(await serve(''),/id="advisorLocked"/);
  assert.match(await serve(''),/id="advisorReasons"/);
  assert.match(await serve(''),/id="advisorFlow"/);
  assert.match(await serve(''),/id="replayDrawer"/);
  assert.match(await serve(''),/id="latestReplay"/);
  assert.match(await serve(''),/Live Verified Scoreboard/);
  assert.match(await serve(''),/Paper Auto-Trader \(\$500 Sim\)/);
  assert.match(await serve(''),/Solana FOMO Paper Bot \(\$500 Sim\)/);
  assert.match(await serve(''),/id="paperReset"/);
  assert.match(await serve(''),/id="fomoPaperReset"/);
  assert.match(await serve(''),/id="paperGui"/);
  assert.match(await serve(''),/id="paperGuiToggle"/);
  assert.match(await serve(''),/id="paperGuiPanel"/);
  assert.match(await serve(''),/id="paperGuiTabOracle"/);
  assert.match(await serve(''),/id="paperGuiTabFomo"/);
  assert.match(await serve(''),/Oracle 15m/);
  assert.match(await serve(''),/FOMO Sol/);
  assert.match(await serve('atlas.css'),/\.paper-gui\{/);
  assert.match(js,/atlas_paper_gui_open/);
  assert.match(js,/\/admin\/atlas\/paper\/config/);
  assert.match(js,/\/admin\/atlas\/fomo-paper\/config/);
  assert.match(await serve(''),/id="earlyWarn"/);
  assert.match(await serve(''),/id="tradeTicket"/);
  assert.match(await serve(''),/id="ticketAsk"/);
  assert.match(await serve(''),/id="atlasBankroll"/);
  assert.match(await serve(''),/id="kalshiLink"/);
  assert.match(await serve(''),/id="bgShuffle"/);
  assert.match(await serve(''),/id="bgToggle"/);
  assert.match(await serve(''),/Shuffle BG/);
  assert.match(await serve('atlas.css'),/atlas-bg-video/);
  assert.match(await serve('atlas.css'),/width:max\(100vw,177\.78vh\)/);
  assert.match(await serve('atlas.css'),/height:max\(100vh,56\.25vw\)/);
  assert.match(await serve('atlas.css'),/min-width:100vw/);
  assert.match(await serve('atlas.css'),/min-height:100vh/);
  assert.match(await serve('atlas.css'),/backdrop-filter:blur\(12px\) saturate\(145%\)/);
  assert.match(await serve('atlas.css'),/rgba\(10,14,22,\.24\)/);
  const css=await serve('atlas.css');
  assert.match(css,/\.atlas-scrim\{[^}]*radial-gradient\(ellipse at center,rgba\(5,7,11,\.10\) 0%,rgba\(5,7,11,\.26\) 55%,rgba\(5,7,11,\.44\) 100%\)/);
  assert.doesNotMatch(css,/\.atlas-scrim\{[^}]*rgba\(7,9,13,\.72\)/);
  assert.doesNotMatch(css,/\.atlas-scrim\{[^}]*\),rgba\(7,9,13,\.68\)/);
  assert.doesNotMatch(css,/#0E1218|#171C24|#111419/);
  assert.doesNotMatch(css,/\.scan-strip article\{background:var\(--card-2\)/);
  assert.doesNotMatch(css,/\.paper-gui-panel\{[^}]*rgba\(12,15,20,\.94\)/);
  assert.match(css,/\.paper-gui-panel\{[^}]*rgba\(10,14,22,\.32\)/);
  assert.match(css,/main\{[^}]*z-index:3/);
  assert.match(css,/#fxLayer\{[^}]*z-index:4/);
  assert.match(js,/layout:\{background:\{type:'solid',color:'transparent'\}/);
  assert.doesNotMatch(js,/color:'#111419'/);
  assert.match(js,/function kickAtlasBgPlayback/);
  assert.match(js,/playVideo/);
  assert.match(js,/mute=1/);
  assert.match(js,/enablejsapi=1/);
  assert.match(js,/playsinline=1/);
  assert.match(js,/atlas_bg_mode/);
  assert.match(js,/readBgMode\(\)==='video'/);
  assert.match(await serve(''),/MODEL PROBABILITY/);
  assert.match(await serve(''),/LIVE BIAS/);
  assert.doesNotMatch(await serve(''),/Experimental estimate|Not a confirmed call|Live lean · Experimental/);
  assert.match(js,/advisorAction/);
  assert.match(js,/function paintAdvisor/);
  assert.match(js,/function paintTicket/);
  assert.match(js,/function holdReading/);
  assert.match(js,/atlas_bankroll_usd/);
  assert.match(await serve('atlas.css'),/\.held/);
  assert.match(await serve('atlas.css'),/advisor-pill\[data-action=ENTER_YES\]/);
  assert.match(await serve('atlas.css'),/advisor-pill\[data-action=SIT_OUT\]/);
  assert.match(await serve('atlas.css'),/data-tier=confirmed/);
});
test('trade call helpers keep Kalshi links and confirmation labels asset-safe',()=>{
  assert.equal(kalshiMarketUrl('BTC'),'https://kalshi.com/markets/kxbtc15m');
  assert.equal(kalshiMarketUrl('eth'),'https://kalshi.com/markets/kxeth15m');
  assert.equal(tradeCallLabel('ENTER_YES',{eligible:true}),'CONFIRMED YES');
  assert.equal(tradeCallLabel('ENTER_YES',{status:'abstain'}),'CALL YES');
  assert.equal(tradeCallLabel('WAIT'),'WAIT');
  assert.equal(tradeCallLabel('SIT_OUT'),'SIT OUT');
  const ceiling=maxPlusEvAskCents(.72);
  assert.ok(Number.isInteger(ceiling)&&ceiling>50);
});
test('Lightweight Charts points keep the latest tick in each second and break gaps over 3s',()=>{
  const now=1_700_000_000_000;
  const live=chartPoints([
    {time_ms:now,value:100},
    {time_ms:now+400,value:101},
    {time_ms:now+4500,value:102}
  ],true,false,60,now+4500);
  assert.deepEqual(live.points,[
    {time:Math.floor((now+400)/1000),value:101},
    {time:Math.floor((now+400)/1000)+1},
    {time:Math.floor((now+4500)/1000),value:102}
  ]);
  const sample=chartPoints([{value:1},{value:2},{value:3}],false,false,2,now);
  assert.equal(sample.values.length,2);
  assert.equal(sample.points.length,2);
  assert.equal(sample.points[1].time,sample.points[0].time+1);
});
test('a 5-second-old official tick stays fresh and an 11-second-old tick is stale',()=>{
  const now=Date.now();
  const snap={schema:1,mode:'live',asset:'BTC',transport:'websocket',observed_at_ms:now-200,
    market:{asset:'BTC',ticker:'KXBTC15M-FIXTURE',target:'45000',open:new Date(now-300000).toISOString(),close:new Date(now+600000).toISOString()},
    experimental:{yes:.62},
    index:{status:'fresh',source_ms:now-5000,value:45030,series:[{time_ms:now-5000,value:45030}]}};
  const live=sanitizeAtlas({...snap,observed_at_ms:now-5000},'BTC',now);
  assert.equal(live.status,'fresh');
  assert.equal(live.yes,.62);
  assert.ok(live.valid_for_ms>=4000);
  const stale=sanitizeAtlas({...snap,observed_at_ms:now-11000,index:{status:'fresh',source_ms:now-11000,value:45030,series:[{time_ms:now-11000,value:45030}]}},'BTC',now);
  assert.equal(stale,null);
  const aged=sanitizeAtlas({...snap,index:{status:'fresh',source_ms:now-11000,value:45030,series:[{time_ms:now-11000,value:45030}]}},'BTC',now);
  assert.equal(aged.status,'waiting');
  assert.equal(aged.yes,null);
});
test('rap embed URL stays muted, inline, and JS-API ready with an optional https origin',()=>{
  const url=atlasRapEmbedUrl('wAJjc-1lxg8');
  for(const flag of ['autoplay=1','mute=1','playsinline=1','loop=1','playlist=wAJjc-1lxg8','enablejsapi=1'])
    assert.equal(url.includes(flag),true,flag+' missing from '+url);
  assert.doesNotMatch(url,/origin=/);
  const withOrigin=atlasRapEmbedUrl('wAJjc-1lxg8','https://aztekkdigital.com');
  assert.equal(withOrigin.includes('origin='+encodeURIComponent('https://aztekkdigital.com')),true);
});
test('livePollDelay never returns 0',()=>{
  assert.equal(livePollDelay(),1000);
  assert.equal(livePollDelay(false,123),1000);
  assert.equal(livePollDelay(true,123),1500);
  assert.equal(livePollDelay(true,0),4000);
  assert.ok(livePollDelay(true,0)>0);
  assert.ok(livePollDelay(false,0)>0);
});
test('vendored Lightweight Charts stays on the private Atlas origin',async()=>{
  const url=new URL('https://atlas.example/admin/atlas/lightweight-charts.js');
  const body=await serveAtlas(new Request(url),url,{}).text();
  assert.match(body,/TradingView Lightweight Charts/);
  assert.match(body,/Apache License 2.0/);
  assert.match(body,/LightweightCharts/);
  const html=await serveAtlas(new Request('https://atlas.example/admin/atlas/'),new URL('https://atlas.example/admin/atlas/'),{}).text();
  assert.match(html,/\/admin\/atlas\/lightweight-charts\.js/);
  assert.doesNotMatch(html,/unpkg|cdn\.jsdelivr|s3\.tradingview|tradingview\.com\/widget/);
});
