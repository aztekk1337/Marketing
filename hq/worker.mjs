import ui from './ui.mjs';
import { atlasBackground } from './atlas-background.mjs';
import { atlasHost, serveAtlasLive, serveAtlasFinance, serveAtlasFomo, serveAtlasDiagnostics } from './atlas-live.mjs';
import { atlasPaths, atlasPages, serveAtlas } from './atlas.mjs';
import { serveAtlasAtmosphere } from './atlas-atmosphere.mjs';
import { pingAtlasBackend, resolvePendingCycles, serveAtlasPaperConfig, serveAtlasPaperReset, serveAtlasScoreboard } from './atlas-scoreboard.mjs';
import { serveFomoPaper, serveFomoPaperConfig, serveFomoPaperReset, stepFomoPaper } from './fomo-paper.mjs';
import { timingSafeEqual,createHmac,createHash,randomBytes } from 'node:crypto';
const uiPaths = new Set(['/admin', '/admin/', '/admin/index.html']);
const apiPath = '/admin/api/clients';
const hqPage = ui.replace('<nav id="nav"></nav>', '<a href="/admin/atlas/">Open Atlas preview</a><nav id="nav"></nav>');
const maxBody = 32000;
const trustedHost = 'aztekkdigital.com';
const allowedKeys = [
  'name','contact','email','phone','service','status','quote','deposit','other',
  'payment','website','demo','due','follow','content','next','notes'
];
const stages = new Set(['New lead','Quote sent','Awaiting deposit','In development','Client review','Completed','Closed / lost']);
const fields = new Set(allowedKeys);
const numberFields = new Set(['quote','deposit','other']);
const baseline = {
  'Cache-Control':'private, no-store', 'X-Robots-Tag':'noindex, nofollow',
  'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'same-origin'
};
const json = (data, status=200, extra={}) => Response.json(data,{status,headers:{...baseline,...extra}});
const cookieName='__Host-aztekk_hq';
const ttl=8*60*60;
const tokenPattern=/^[A-Za-z0-9_-]{43}$/;
const cookieOptions='; Path=/; Secure; HttpOnly; SameSite=Strict';
const redirect=(path,cookie)=>new Response(null,{status:303,headers:{...baseline,Location:path,...(cookie?{'Set-Cookie':cookie}:{})}});
const sessionHash=(secret,token)=>createHmac('sha256',secret).update('aztekk-hq-session:'+token).digest('hex');
function sessionCookie(request){
  const v=(request.headers.get('Cookie')??'').split(';').map(s=>s.trim()).find(s=>s.startsWith(cookieName+'='))?.slice(cookieName.length+1);
  return v&&tokenPattern.test(v)?v:null;
}
const loginPage=(status=200,msg='')=>new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow"><title>Aztekk Digital HQ | Sign in</title><style>*{box-sizing:border-box}body{margin:0;background:#0c0c0f;color:#f5f1f2;font:16px system-ui;display:grid;place-items:center;min-height:100dvh;padding:18px}main{width:min(100%,410px);background:#17171c;border:1px solid #383037;border-radius:20px;padding:28px}small,strong{color:#ff625d}h1{margin:8px 0 18px}label{display:block}input,button{font:inherit;width:100%;padding:12px;margin-top:8px;border-radius:8px}input{border:1px solid #665960;background:#101013;color:white}button{background:#ff5446;color:#130b0b;font-weight:750;border:0;margin:16px 0;cursor:pointer}a{color:#ff8881}p{line-height:1.45}</style><main><small>PRIVATE WORKSPACE</small><h1>Aztekk Digital HQ</h1><form method="post" action="/admin/login"><label>Dashboard password<input name="password" type="password" autocomplete="current-password" maxlength="128" required></label><button type="submit">Sign in</button></form>${msg?'<p role="alert">'+msg+'</p>':''}<a href="/">Back to Aztekk Digital</a></main></html>`,{status,headers:{
  ...baseline,'Content-Type':'text/html; charset=utf-8',
  'Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'"
}});
const nowSeconds=()=>Math.floor(Date.now()/1000);
function sameOrigin(request,url){return request.headers.get('Origin')===url.origin;}
function sameOriginApi(request,url) {
  if (request.headers.has('Origin')) return sameOrigin(request,url);
  if (request.headers.get('Sec-Fetch-Site')!=='same-origin') return false;
  try { return new URL(request.headers.get('Referer')).origin===url.origin; } catch { return false; }
}
async function allowedAttempt(env,now){
  const window=Math.floor(now/60);
  const row=await env.DB.prepare('INSERT INTO hq_login_limit (id,window,attempts) VALUES (1,?,1) ON CONFLICT(id) DO UPDATE SET window=excluded.window,attempts=CASE WHEN hq_login_limit.window=excluded.window THEN hq_login_limit.attempts+1 ELSE 1 END WHERE hq_login_limit.window<>excluded.window OR hq_login_limit.attempts<30 RETURNING attempts').bind(window).first();
  return !!row;
}
async function login(request,url,env,now,parentToken){
  if(request.method!=='POST')return json({error:'Method not allowed'},405,{Allow:'POST'});
  if(!sameOrigin(request,url))return json({error:'Invalid origin'},403);
  if(!/^application\/x-www-form-urlencoded(?:;|$)/i.test(request.headers.get('Content-Type')??''))return json({error:'Unsupported media'},415);
  if(!await allowedAttempt(env,now))return loginPage(429,'Too many attempts. Try again in a minute.');
  const raw=await readBody(request,2048);
  const password=new URLSearchParams(raw??'').get('password');
  if(!password||password.length>128||!timingSafeEqual(createHash('sha256').update(password).digest(),createHash('sha256').update(env.HQ_ADMIN_PASSWORD).digest()))
    return loginPage(401,'That password did not match.');
  const token=randomBytes(32).toString('base64url'), hash=sessionHash(env.HQ_ADMIN_PASSWORD,token);
  await env.DB.batch([
    env.DB.prepare('DELETE FROM hq_sessions WHERE expires<=? OR token_hash=?').bind(now,parentToken??''),
    env.DB.prepare('INSERT INTO hq_sessions (token_hash,expires) VALUES (?,?)').bind(hash,now+ttl)
  ]);
  return redirect('/admin/',cookieName+'='+token+cookieOptions+'; Max-Age='+ttl);
}
function clean(c){
  if(!c||typeof c!=='object'||Array.isArray(c)||typeof c.id!=='string'||!/^[-\da-f]{36}$/i.test(c.id)||
    typeof c.name!=='string'||!c.name.trim()||!stages.has(c.status))return null;
  const out={id:c.id};
  for(const [key,value] of Object.entries(c)){
    if(key==='id')continue;
    if(!fields.has(key)||typeof value!=='string'||value.length>(['notes','next','content'].includes(key)?4000:500))return null;
    if(numberFields.has(key)&&value!==''&&(!/^\d{1,9}(?:\.\d{1,2})?$/.test(value)))return null;
    out[key]=value.trim();
  }
  return out;
}
async function readBody(request,limit=maxBody){
  if(!request.body) return null;
  const reader=request.body.getReader(); let total=0;
  const td=new TextDecoder(); let raw='';
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>limit){await reader.cancel();return null;}
    raw+=td.decode(value,{stream:true});
  }
  return raw+td.decode();
}
export async function handle(request,env,ctx){
  const url=new URL(request.url),path=url.pathname;
  const isAtlas=path==='/admin/atlas'||path.startsWith('/admin/atlas/');
  if(!isAtlas && !uiPaths.has(path) && ![apiPath,'/admin/login','/admin/logout'].includes(path)) return env.ASSETS.fetch(request);
  if(url.protocol!=='https:'||url.hostname!==trustedHost)return json({error:'Not found'},404);
  if(!env.DB||typeof env.HQ_ADMIN_PASSWORD!=='string'||env.HQ_ADMIN_PASSWORD.length<32||env.HQ_ADMIN_PASSWORD.length>128)
    return json({error:'Admin login is not configured'},503);
  try{
    const now=nowSeconds(), token=sessionCookie(request);
    const hash=token?sessionHash(env.HQ_ADMIN_PASSWORD,token):null;
    if(path==='/admin/login')return await login(request,url,env,now,hash);
    if(path==='/admin/logout'){
      if(request.method!=='POST')return json({error:'Method not allowed'},405,{Allow:'POST'});
      if(!sameOrigin(request,url))return json({error:'Invalid origin'},403);
      if(hash)await env.DB.prepare('DELETE FROM hq_sessions WHERE token_hash=?').bind(hash).run();
      return redirect('/admin/',cookieName+'='+cookieOptions+'; Max-Age=0');
    }
    const active=hash&&await env.DB.prepare('SELECT 1 FROM hq_sessions WHERE token_hash=? AND expires>?').bind(hash,now).first();
    if(!active){
      if(atlasPages.has(path)&&['GET','HEAD'].includes(request.method))return redirect('/admin/');
      if(uiPaths.has(path)&&request.method==='GET')return loginPage();
      if(uiPaths.has(path)&&request.method==='HEAD')return new Response(null,{headers:baseline});
      return json({error:'Sign in required'},401);
    }
    if(path==='/admin/atlas/atmosphere.json')return serveAtlasAtmosphere(request,baseline);
    if(path==='/admin/atlas/background')return atlasBackground(request,env.DB,baseline,sameOriginApi(request,url));
    if(path==='/admin/atlas/diagnostics')return serveAtlasDiagnostics(request,url,env,baseline);
    if(path==='/admin/atlas/finance')return serveAtlasFinance(request,url,env,baseline);
    if(path==='/admin/atlas/fomo')return serveAtlasFomo(request,url,env,baseline);
    if(path==='/admin/atlas/live')return await serveAtlasLive(request,url,env,baseline,undefined,ctx);
    if(path==='/admin/atlas/scoreboard.json')return serveAtlasScoreboard(request,env,baseline,ctx);
    if(path==='/admin/atlas/paper/reset')return serveAtlasPaperReset(request,env,baseline,sameOriginApi(request,url));
    if(path==='/admin/atlas/paper/config')return serveAtlasPaperConfig(request,env,baseline,sameOriginApi(request,url));
    if(path==='/admin/atlas/fomo-paper.json')return serveFomoPaper(request,env,baseline);
    if(path==='/admin/atlas/fomo-paper/reset')return serveFomoPaperReset(request,env,baseline,sameOriginApi(request,url));
    if(path==='/admin/atlas/fomo-paper/config')return serveFomoPaperConfig(request,env,baseline,sameOriginApi(request,url));
    if(isAtlas)return atlasPaths.has(path)?serveAtlas(request,url,baseline,!!atlasHost(env)):json({error:'Not found'},404);
    if(uiPaths.has(path)){
      if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'Method not allowed'},405,{Allow:'GET, HEAD'});
      return new Response(request.method==='HEAD'?null:hqPage,{headers:{
        ...baseline,'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY',
        'Content-Security-Policy':"default-src 'none'; style-src 'sha256-BV5SyS2gULOuLOaF/BmqKtZZ+f1Af5QTPwdMc4gDF1E='; script-src 'sha256-omA6batcvapKFjyuCrPodZCjS0NIdMB2aTRLCQ4jAp0='; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'"
      }});
    }
    if(request.method==='GET'){
      const {results}=await env.DB.prepare('SELECT data FROM clients ORDER BY id').all();
      return json(results.map(r=>JSON.parse(r.data)));
    }
    if(request.method!=='POST')return json({error:'Method not allowed'},405,{Allow:'GET, POST'});
    if(!sameOriginApi(request,url)||request.headers.get('X-Aztekk-Admin')!=='1')
      return json({error:'Invalid origin'},403);
    if(!/^application\/json(?:\s*;|$)/i.test(request.headers.get('Content-Type')??''))return json({error:'Unsupported media'},415);
    const raw=await readBody(request);
    if(raw===null)return json({error:'Request too large or empty'},413);
    let input;
    try{input=JSON.parse(raw);}catch{return json({error:'Invalid JSON'},400);}
    const c=clean(input);if(!c)return json({error:'Invalid client details'},400);
    await env.DB.prepare('INSERT INTO clients (id,data) VALUES (?,?) ON CONFLICT(id) DO UPDATE SET data=excluded.data')
      .bind(c.id,JSON.stringify(c)).run();
    return json({ok:true});
  }catch{return json({error:'Dashboard is temporarily unavailable'},503);}
}
export async function scheduled(event,env,ctx){
  const ping=pingAtlasBackend(env);
  const settle=resolvePendingCycles(env?.DB).catch(()=>0);
  const fomo=Promise.resolve().then(()=>stepFomoPaper(env?.DB,env)).catch(()=>0);
  if(ctx?.waitUntil){
    ctx.waitUntil(ping);
    ctx.waitUntil(settle);
    ctx.waitUntil(fomo);
  }else{
    await Promise.all([ping,settle,fomo]);
  }
}
export default {fetch: (request,env,ctx)=>handle(request,env,ctx), scheduled};

