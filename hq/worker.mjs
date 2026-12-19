import ui from './ui.mjs';
const uiPaths = new Set(['/admin', '/admin/', '/admin/index.html']);
const apiPath = '/api/admin/clients';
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
  'X-Content-Type-Options':'nosniff', 'Referrer-Policy':'no-referrer'
};
const json = (data, status=200, extra={}) => Response.json(data,{status,headers:{...baseline,...extra}});
const decoder = new TextDecoder();
const encoder = new TextEncoder();
const decode = s=>Uint8Array.from(atob(s.replace(/-/g,'+').replace(/_/g,'/')), c=>c.charCodeAt(0));
let certCache;
async function keysFor(issuer, fetcher){
  if(certCache?.issuer===issuer && certCache.until>Date.now())return certCache.keys;
  const response=await fetcher(issuer+'/cdn-cgi/access/certs',{redirect:'error'});
  if(!response.ok)throw Error('Access unavailable');
  const data=await response.json();
  if(!Array.isArray(data.keys))throw Error('Access unavailable');
  certCache={issuer,until:Date.now()+60_000,keys:data.keys};
  return data.keys;
}
async function authenticated(request,env,fetcher){
  const jwt=request.headers.get('Cf-Access-Jwt-Assertion');
  if(!jwt || jwt.length>12000 || !/^[\w-]+\.[\w-]+\.[\w-]+$/.test(jwt))return false;
  const [h,p,s]=jwt.split('.');
  let header,claims;
  try{header=JSON.parse(decoder.decode(decode(h)));claims=JSON.parse(decoder.decode(decode(p)));}catch{return false;}
  const issuer='https://'+env.ACCESS_TEAM+'.cloudflareaccess.com';
  const now=Math.floor(Date.now()/1000);
  if(header?.alg!=='RS256'||typeof header.kid!=='string'||claims?.iss!==issuer||
    !Array.isArray(claims.aud)||!claims.aud.includes(env.ACCESS_AUD)||!Number.isFinite(claims.exp)||claims.exp<=now||
    (claims.nbf!==undefined&&(!Number.isFinite(claims.nbf)||claims.nbf>now+15))||
    typeof claims.email!=='string'||claims.email.toLowerCase()!==env.ADMIN_EMAIL.trim().toLowerCase())return false;
  const jwk=(await keysFor(issuer,fetcher)).find(k=>k.kid===header.kid&&k.kty==='RSA');
  if(!jwk)return false;
  const alg={name:'RSASSA-PKCS1-v1_5',hash:'SHA-256'};
  const key=await crypto.subtle.importKey('jwk',jwk,alg,false,['verify']);
  return crypto.subtle.verify(alg,key,decode(s),encoder.encode(h+'.'+p));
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
async function readBody(request){
  if(!request.body) return null;
  const reader=request.body.getReader(); let total=0;
  const td=new TextDecoder(); let raw='';
  for(;;){
    const {value,done}=await reader.read();
    if(done)break;
    total+=value.byteLength;
    if(total>maxBody){await reader.cancel();return null;}
    raw+=td.decode(value,{stream:true});
  }
  return raw+td.decode();
}
export async function handle(request,env,fetcher=fetch){
  const url=new URL(request.url),path=url.pathname;
  if(!uiPaths.has(path) && path!==apiPath) return env.ASSETS.fetch(request);
  if(url.protocol!=='https:'||url.hostname!==trustedHost)return json({error:'Not found'},404);
  if(!env.DB||!env.ACCESS_AUD||!env.ADMIN_EMAIL||typeof env.ACCESS_TEAM!=='string'||
    !/^[a-z0-9][a-z0-9-]{0,62}$/.test(env.ACCESS_TEAM??''))return json({error:'Admin is not configured'},503);
  try{
    if(!await authenticated(request,env,fetcher))return json({error:'Sign in required'},401);
    if(uiPaths.has(path)){
      if(request.method!=='GET'&&request.method!=='HEAD')return json({error:'Method not allowed'},405,{Allow:'GET, HEAD'});
      return new Response(request.method==='HEAD'?null:ui,{headers:{
        ...baseline,'Content-Type':'text/html; charset=utf-8','X-Frame-Options':'DENY',
        'Content-Security-Policy':"default-src 'none'; style-src 'sha256-PoLveOykdNORM+rtvDqX7s9vVMkAdESD1AjZzcKbVLQ='; script-src 'sha256-5DJJMnVAGisgW3krZYKbMgBtMhrJFg2gB9VMb2OLEqs='; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'"
      }});
    }
    if(request.method==='GET'){
      const {results}=await env.DB.prepare('SELECT data FROM clients ORDER BY id').all();
      return json(results.map(r=>JSON.parse(r.data)));
    }
    if(request.method!=='POST')return json({error:'Method not allowed'},405,{Allow:'GET, POST'});
    if(request.headers.get('Origin')!==url.origin||request.headers.get('X-Aztekk-Admin')!=='1')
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
export default {fetch: (request,env)=>handle(request,env)};
