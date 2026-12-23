import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartPivots,serveAtlas} from './atlas.mjs';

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
  assert.match(js,/c\.timer=setTimeout\(\(\)=>refreshMarket\(asset\),1000\)/);
  assert.doesNotMatch(js,/setTimeout\(runScanner,2200\)/);
});
