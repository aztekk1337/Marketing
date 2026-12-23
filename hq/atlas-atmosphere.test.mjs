import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {handle} from './worker.mjs';
import {
  classifyHoliday,
  classifyWeather,
  resetAtmosphereCache,
  serveAtlasAtmosphere,
  visitorLocation
} from './atlas-atmosphere.mjs';

const secret='fixture-not-a-real-admin-credential-55720';
const token='a'.repeat(43);
const hash=createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
const env={HQ_ADMIN_PASSWORD:secret,DB:{prepare(sql){return {async all(){return {results:[]};},bind(value){return {
  async first(){return sql.includes('SELECT 1 FROM hq_sessions')&&value===hash?{one:1}:null;},
  async all(){return {results:[]};}
};}};}},ASSETS:{fetch(){return new Response('public fixture');}}};
const cookie='__Host-aztekk_hq='+token;

function localDate(year,month,day){
  return new Date(year,month-1,day,12,0,0);
}

test('classifyHoliday maps the requested calendar windows',()=>{
  assert.deepEqual(classifyHoliday(localDate(2026,12,1)),{holiday:'christmas',holiday_label:'Holiday'});
  assert.deepEqual(classifyHoliday(localDate(2026,12,23)),{holiday:'christmas',holiday_label:'Holiday'});
  assert.deepEqual(classifyHoliday(localDate(2026,12,26)),{holiday:'christmas',holiday_label:'Holiday'});
  assert.deepEqual(classifyHoliday(localDate(2026,12,27)),{holiday:'newyear',holiday_label:'New Year'});
  assert.deepEqual(classifyHoliday(localDate(2027,1,2)),{holiday:'newyear',holiday_label:'New Year'});
  assert.deepEqual(classifyHoliday(localDate(2027,1,3)),{holiday:'seasonal',holiday_label:'Seasonal'});
  assert.deepEqual(classifyHoliday(localDate(2026,2,10)),{holiday:'valentine',holiday_label:'Valentine'});
  assert.deepEqual(classifyHoliday(localDate(2026,2,15)),{holiday:'valentine',holiday_label:'Valentine'});
  assert.deepEqual(classifyHoliday(localDate(2026,2,16)),{holiday:'seasonal',holiday_label:'Seasonal'});
  assert.deepEqual(classifyHoliday(localDate(2026,7,1)),{holiday:'july4',holiday_label:'July 4th'});
  assert.deepEqual(classifyHoliday(localDate(2026,7,5)),{holiday:'july4',holiday_label:'July 4th'});
  assert.deepEqual(classifyHoliday(localDate(2026,10,15)),{holiday:'halloween',holiday_label:'Halloween'});
  assert.deepEqual(classifyHoliday(localDate(2026,10,31)),{holiday:'halloween',holiday_label:'Halloween'});
  assert.deepEqual(classifyHoliday(localDate(2026,11,1)),{holiday:'seasonal',holiday_label:'Seasonal'});
});

test('classifyWeather prefers snow, then rain, then cloudy, then clear',()=>{
  assert.deepEqual(classifyWeather(71,40,0,0),{weather:'snow',condition:'Snow'});
  assert.deepEqual(classifyWeather(0,40,0.2,0),{weather:'snow',condition:'Snow'});
  assert.deepEqual(classifyWeather(0,34,0,0),{weather:'snow',condition:'Freezing'});
  assert.deepEqual(classifyWeather(61,50,0,0),{weather:'rain',condition:'Rain'});
  assert.deepEqual(classifyWeather(95,60,0,0),{weather:'rain',condition:'Storm'});
  assert.deepEqual(classifyWeather(0,60,0,1.2),{weather:'rain',condition:'Rain'});
  assert.deepEqual(classifyWeather(3,55,0,0),{weather:'cloudy',condition:'Cloudy'});
  assert.deepEqual(classifyWeather(45,50,0,0),{weather:'cloudy',condition:'Misty'});
  assert.deepEqual(classifyWeather(0,72,0,0),{weather:'clear',condition:'Clear'});
  assert.deepEqual(classifyWeather(1,48,0,0),{weather:'clear',condition:'Clear'});
});

test('visitorLocation reads Cloudflare cf fields and falls back safely',()=>{
  const withCf={cf:{latitude:'40.71',longitude:'-74.01',city:'New York',region:'New York'}};
  assert.deepEqual(visitorLocation(withCf),{lat:40.71,lon:-74.01,city:'New York'});
  const fallback=visitorLocation({});
  assert.equal(fallback.city,'');
  assert.equal(Number.isFinite(fallback.lat),true);
  assert.equal(Number.isFinite(fallback.lon),true);
});

test('atmosphere.json is admin-only and degrades when Open-Meteo fails',async()=>{
  resetAtmosphereCache();
  const unsigned=await handle(new Request('https://aztekkdigital.com/admin/atlas/atmosphere.json'),env);
  assert.equal(unsigned.status,401);
  assert.ok(unsigned.headers.get('cache-control').includes('no-store'));

  const original=globalThis.fetch;
  let calls=0;
  globalThis.fetch=async(url)=>{
    calls++;
    assert.match(String(url),/^https:\/\/api\.open-meteo\.com\/v1\/forecast\?/);
    assert.match(String(url),/temperature_unit=fahrenheit/);
    assert.match(String(url),/current=temperature_2m,weather_code,is_day,snowfall,rain/);
    return Response.json({current:{temperature_2m:28.4,weather_code:71,is_day:0,snowfall:0.4,rain:0}});
  };
  try{
    const request=new Request('https://aztekkdigital.com/admin/atlas/atmosphere.json',{headers:{Cookie:cookie}});
    request.cf={latitude:'39.74',longitude:'-104.99',city:'Denver',region:'Colorado'};
    const ok=await handle(request,env);
    assert.equal(ok.status,200);
    assert.equal(ok.headers.get('cache-control'),'private, no-store');
    const body=await ok.json();
    assert.equal(body.holiday,classifyHoliday().holiday);
    assert.equal(body.holiday_label,classifyHoliday().holiday_label);
    assert.equal(body.weather,'snow');
    assert.equal(body.condition,'Snow');
    assert.equal(body.temp_f,28.4);
    assert.equal(body.city,'Denver');
    assert.equal(body.is_day,false);
    const cached=await handle(request,env);
    assert.equal((await cached.json()).weather,'snow');
    assert.equal(calls,1);

    resetAtmosphereCache();
    globalThis.fetch=async()=>{throw Error('offline');};
    const failedReq=new Request('https://aztekkdigital.com/admin/atlas/atmosphere.json',{headers:{Cookie:cookie}});
    const fallback=await handle(failedReq,env);
    assert.equal(fallback.status,200);
    const degraded=await fallback.json();
    assert.equal(degraded.weather,'clear');
    assert.equal(degraded.condition,'Clear');
    assert.equal(degraded.temp_f,null);
    assert.equal(degraded.city,'');
    assert.equal(degraded.is_day,true);
    assert.equal(degraded.holiday,classifyHoliday().holiday);
  }finally{
    globalThis.fetch=original;
    resetAtmosphereCache();
  }
});

test('serveAtlasAtmosphere times out and keeps holiday labels on fallback',async()=>{
  resetAtmosphereCache();
  const request=new Request('https://aztekkdigital.com/admin/atlas/atmosphere.json');
  const result=await serveAtlasAtmosphere(request,{'Cache-Control':'private, no-store'},async()=>{
    throw Error('unreachable');
  },localDate(2026,10,20));
  const body=await result.json();
  assert.equal(body.holiday,'halloween');
  assert.equal(body.holiday_label,'Halloween');
  assert.equal(body.weather,'clear');
  assert.equal((await serveAtlasAtmosphere(new Request('https://aztekkdigital.com/admin/atlas/atmosphere.json',{method:'POST'}),{},async()=>Response.json({}))).status,405);
});
