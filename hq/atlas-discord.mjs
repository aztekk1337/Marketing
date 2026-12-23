const STATE_SQL=`CREATE TABLE IF NOT EXISTS atlas_discord_state (
  id INTEGER PRIMARY KEY CHECK (id=1),
  last_hourly_ms INTEGER,
  last_error_fp TEXT,
  last_error_ms INTEGER,
  unhealthy INTEGER DEFAULT 0,
  cooldown_until_ms INTEGER
)`;
const HOSTS=new Set(['discord.com','discordapp.com','canary.discord.com','ptb.discord.com']);
const PATH_OK=/^\/api\/webhooks\/\d+\/[A-Za-z0-9._-]+$/;
const HOUR_MS=60*60*1000;
const ERROR_MS=30*60*1000;
const MAX_EMBEDS=10;
const TITLE_MAX=256;
const DESC_MAX=4096;
const FIELD_MAX=1024;
const FOOTER='No real-money execution';
const USERNAME='$0 Paper Sim';
const COLOR={open:0x3DDC97,win:0x3DDC97,loss:0xFF6B8A,error:0xFF6B8A,recover:0x3DDC97,hourly:0x8EB6FF,info:0xF5C16C};

function clip(value,max){
  const text=String(value??'').replace(/\s+/g,' ').trim();
  return text.length>max?text.slice(0,max-1)+'…':text;
}

export function clipDiscordError(err){
  return String(err?.message||err||'error')
    .replace(/https:\/\/(?:(?:canary|ptb)\.)?discord(?:app)?\.com\/api\/webhooks\/\S+/ig,'redacted')
    .replace(/token|secret|password|authorization|webhook/ig,'redacted')
    .slice(0,160);
}

function money(value){
  const n=Number(value);
  if(!Number.isFinite(n))return 'n/a';
  const sign=n>0?'+':n<0?'-':'';
  return sign+'$'+Math.abs(n).toFixed(2);
}

function usd(value){
  const n=Number(value);
  return Number.isFinite(n)?'$'+n.toFixed(2):'n/a';
}

function finite(v){return typeof v==='number'&&Number.isFinite(v)?v:null;}

export function parseDiscordWebhookUrl(raw){
  if(typeof raw!=='string')return null;
  const trimmed=raw.trim();
  if(!trimmed)return null;
  let url;
  try{url=new URL(trimmed);}catch{return null;}
  if(url.protocol!=='https:')return null;
  if(url.username||url.password)return null;
  if(url.port)return null;
  if(!HOSTS.has(url.hostname))return null;
  if(!PATH_OK.test(url.pathname))return null;
  const thread=url.searchParams.get('thread_id');
  if(thread!==null&&!/^\d+$/.test(thread))return null;
  const clean=new URL('https://'+url.hostname+url.pathname);
  if(thread)clean.searchParams.set('thread_id',thread);
  return clean.toString();
}

export function discordConfigured(env){
  return parseDiscordWebhookUrl(env?.DISCORD_WEBHOOK_URL)!==null;
}

const ready=new WeakSet();

export async function ensureDiscordStateTable(db){
  if(!db||typeof db.prepare!=='function')return false;
  if(ready.has(db))return true;
  await db.prepare(STATE_SQL).run();
  ready.add(db);
  return true;
}

async function readDiscordState(db){
  const row=await db.prepare(`SELECT last_hourly_ms, last_error_fp, last_error_ms, unhealthy, cooldown_until_ms
    FROM atlas_discord_state WHERE id=1`).first();
  return {
    present:!!row,
    last_hourly_ms:finite(row?.last_hourly_ms),
    last_error_fp:typeof row?.last_error_fp==='string'?row.last_error_fp:null,
    last_error_ms:finite(row?.last_error_ms),
    unhealthy:Number(row?.unhealthy)===1,
    cooldown_until_ms:finite(row?.cooldown_until_ms)
  };
}

function sameState(a,b){
  return a.last_hourly_ms===b.last_hourly_ms
    &&a.last_error_fp===b.last_error_fp
    &&a.last_error_ms===b.last_error_ms
    &&a.unhealthy===b.unhealthy
    &&a.cooldown_until_ms===b.cooldown_until_ms;
}

async function writeDiscordState(db,state){
  await db.prepare(`INSERT INTO atlas_discord_state
    (id,last_hourly_ms,last_error_fp,last_error_ms,unhealthy,cooldown_until_ms)
    VALUES (1,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET
      last_hourly_ms=excluded.last_hourly_ms,
      last_error_fp=excluded.last_error_fp,
      last_error_ms=excluded.last_error_ms,
      unhealthy=excluded.unhealthy,
      cooldown_until_ms=excluded.cooldown_until_ms`).bind(
      state.last_hourly_ms,state.last_error_fp,state.last_error_ms,state.unhealthy?1:0,state.cooldown_until_ms
    ).run();
}

function embed({title,description,fields,color}){
  const out={
    title:clip(title,TITLE_MAX),
    description:clip(description,DESC_MAX),
    color:color??COLOR.info,
    footer:{text:FOOTER},
    timestamp:new Date().toISOString()
  };
  if(Array.isArray(fields)&&fields.length){
    out.fields=fields.slice(0,25).map(field=>({
      name:clip(field.name,TITLE_MAX)||'Field',
      value:clip(field.value,FIELD_MAX)||'—',
      inline:field.inline!==false
    }));
  }
  return out;
}

export function brainStatusLabel(brain){
  const n=Number(brain?.calibration?.n)||0;
  if(n<8||brain?.status==='CALIBRATING')return 'CALIBRATING · '+n+'/8';
  if(brain?.status&&brain.status!=='ACTIVE')return String(brain.status);
  return 'ACTIVE';
}

export function fomoReasonLabel(reason){
  const raw=String(reason||'').trim();
  const key=raw.toLowerCase();
  if(key==='take_profit_partial'||key==='take_profit'||key==='take_profit_full')return 'TAKE_PROFIT';
  if(key==='trailing_stop'||key==='trail')return 'TRAIL';
  if(key==='stop_loss')return 'STOP_LOSS';
  if(key==='max_hold')return 'MAX_HOLD';
  if(key==='no_liquidity'||key==='liquidity_drop')return 'NO_LIQUIDITY';
  if(key==='breakeven')return 'BREAKEVEN';
  return clip(raw.replace(/[^A-Za-z0-9_]/g,'_').toUpperCase()||'CLOSED',32);
}

export function eventEmbed(event){
  if(!event||typeof event!=='object')return null;
  if(event.type==='oracle_open'){
    return embed({
      title:'$0 Paper Sim · Oracle 15m paper trade opened',
      description:clip((event.asset||'?')+' '+(event.side||'')+' · '+(event.ticker||''),DESC_MAX),
      color:COLOR.open,
      fields:[
        {name:'Asset',value:event.asset||'?'},
        {name:'Ticker',value:event.ticker||'?'},
        {name:'Side',value:event.side||'?'},
        {name:'Contracts',value:String(Number(event.contracts)||0)},
        {name:'Stake',value:usd(event.stake)},
        {name:'Ask / EV',value:(finite(event.ask)!==null?event.ask.toFixed(2):'n/a')+' / '+(finite(event.ev)!==null?event.ev.toFixed(3):'n/a')},
        {name:'Virtual balance',value:usd(event.balance)}
      ]
    });
  }
  if(event.type==='oracle_settle'){
    const win=event.win===true;
    return embed({
      title:'$0 Paper Sim · Oracle 15m cycle settled',
      description:clip((event.asset||'?')+' · '+(event.ticker||'')+' · '+(win?'WIN':'LOSS'),DESC_MAX),
      color:win?COLOR.win:COLOR.loss,
      fields:[
        {name:'Asset',value:event.asset||'?'},
        {name:'Ticker',value:event.ticker||'?'},
        {name:'Outcome',value:event.outcome||'?'},
        {name:'Result',value:win?'WIN':'LOSS'},
        {name:'Paper PnL',value:money(event.pnl)},
        {name:'Resolved',value:String(Number(event.resolved)||0)},
        {name:'Brain',value:event.brain||'CALIBRATING · 0/8'}
      ]
    });
  }
  if(event.type==='fomo_open'){
    return embed({
      title:'$0 Paper Sim · FOMO Sol paper position opened',
      description:clip((event.symbol||'?')+' · '+usd(event.usd),DESC_MAX),
      color:COLOR.open,
      fields:[
        {name:'Symbol',value:event.symbol||'?'},
        {name:'USD size',value:usd(event.usd)},
        {name:'Open count',value:String(Number(event.open)||0)}
      ]
    });
  }
  if(event.type==='fomo_close'){
    const pnl=Number(event.pnl);
    return embed({
      title:'$0 Paper Sim · FOMO Sol paper position closed',
      description:clip((event.symbol||'?')+' · '+(event.reason||'CLOSED')+' · '+money(event.pnl),DESC_MAX),
      color:Number.isFinite(pnl)&&pnl>=0?COLOR.win:COLOR.loss,
      fields:[
        {name:'Symbol',value:event.symbol||'?'},
        {name:'Reason',value:event.reason||'CLOSED'},
        {name:'Exit PnL',value:money(event.pnl)},
        {name:'Open count',value:String(Number(event.open)||0)}
      ]
    });
  }
  if(event.type==='runner_error'){
    return embed({
      title:'$0 Paper Sim · Runner error',
      description:clip(event.detail||'Background paper runner reported an error.',DESC_MAX),
      color:COLOR.error,
      fields:[
        {name:'Oracle errors',value:String(Number(event.oracle_errors)||0)},
        {name:'FOMO errors',value:String(Number(event.fomo_errors)||0)}
      ]
    });
  }
  if(event.type==='runner_recovery'){
    return embed({
      title:'$0 Paper Sim · Runner recovered',
      description:'Background paper runner is healthy again.',
      color:COLOR.recover
    });
  }
  if(event.type==='hourly'){
    return embed({
      title:'$0 Paper Sim · Hourly summary',
      description:clip('Runner '+(event.ok?'healthy':'unhealthy')+' · Oracle and FOMO paper books',DESC_MAX),
      color:event.ok?COLOR.hourly:COLOR.error,
      fields:[
        {name:'Runner',value:event.ok?'ok':'error'},
        {name:'Oracle balance',value:usd(event.oracle_balance)},
        {name:'Oracle PnL',value:money(event.oracle_pnl)},
        {name:'Oracle open / resolved',value:String(Number(event.oracle_open)||0)+' / '+String(Number(event.oracle_resolved)||0)},
        {name:'Brain',value:event.brain||'CALIBRATING · 0/8'},
        {name:'FOMO cash',value:usd(event.fomo_cash)},
        {name:'FOMO equity',value:usd(event.fomo_equity)},
        {name:'FOMO open',value:String(Number(event.fomo_open)||0)},
        {name:'FOMO PnL',value:money(event.fomo_pnl)}
      ]
    });
  }
  return null;
}

function errorFingerprint(summary){
  const oracle=Number(summary?.oracle?.errors)||0;
  const fomo=Number(summary?.fomo?.errors)||0;
  const fomoOk=summary?.fomo?.ok!==false;
  const notes=Array.isArray(summary?.error_notes)?summary.error_notes.map(clipDiscordError).join('|'):'';
  return clipDiscordError(['ok:'+(summary?.ok===true), 'oracle:'+oracle, 'fomo:'+fomo, 'fomo_ok:'+fomoOk, notes].join(';'));
}

async function parseRetryAfterMs(response){
  let seconds=null;
  const header=response?.headers?.get?.('Retry-After')??response?.headers?.get?.('retry-after');
  if(header&&Number.isFinite(Number(header)))seconds=Number(header);
  try{
    const data=await response.json();
    if(Number.isFinite(Number(data?.retry_after)))seconds=Number(data.retry_after);
  }catch{}
  if(!(seconds>0))seconds=60;
  return Math.min(Math.ceil(seconds*1000),HOUR_MS);
}

async function postEmbeds(url,embeds,fetcher){
  const payload={
    username:USERNAME,
    allowed_mentions:{parse:[]},
    embeds
  };
  const response=await fetcher(url,{
    method:'POST',
    redirect:'manual',
    signal:AbortSignal.timeout(5000),
    headers:{'Content-Type':'application/json'},
    body:JSON.stringify(payload)
  });
  if(!response)return {ok:false};
  if(response.status===429)return {ok:false,rateLimited:true,retryAfterMs:await parseRetryAfterMs(response)};
  if(response.status>=300&&response.status<400)return {ok:false,redirect:true};
  if(response.status===204||response.ok)return {ok:true};
  return {ok:false,status:response.status};
}

function chunkEmbeds(embeds){
  const chunks=[];
  for(let i=0;i<(embeds||[]).length;i+=MAX_EMBEDS)chunks.push(embeds.slice(i,i+MAX_EMBEDS));
  return chunks;
}

async function hourlySnapshot(db,summary,now){
  const snap={
    type:'hourly',
    ok:summary?.ok===true,
    oracle_balance:500,oracle_pnl:0,oracle_open:0,oracle_resolved:0,brain:'CALIBRATING · 0/8',
    fomo_cash:500,fomo_equity:500,fomo_open:0,fomo_pnl:0
  };
  try{
    const {readPaperScoreboard,readOracleBrain}=await import('./atlas-scoreboard.mjs');
    const paper=await readPaperScoreboard(db);
    const brain=await readOracleBrain(db,now);
    snap.oracle_balance=paper?.balance;
    snap.oracle_pnl=paper?.total_pnl;
    snap.oracle_open=paper?.open_trades;
    snap.oracle_resolved=paper?.trades;
    snap.brain=brainStatusLabel(brain);
  }catch{}
  try{
    const {readFomoPaper}=await import('./fomo-paper.mjs');
    const fomo=await readFomoPaper(db);
    snap.fomo_cash=fomo?.cash;
    snap.fomo_equity=fomo?.equity;
    snap.fomo_open=Array.isArray(fomo?.open_positions)?fomo.open_positions.length:0;
    snap.fomo_pnl=fomo?.total_pnl;
  }catch{}
  return snap;
}

export async function notifyPaperDiscord(env,db,summary,fetcher=fetch,now=Date.now()){
  const result={configured:false,sent:0,skipped:true};
  try{
    const url=parseDiscordWebhookUrl(env?.DISCORD_WEBHOOK_URL);
    if(!url)return result;
    result.configured=true;
    if(!await ensureDiscordStateTable(db))return result;
    const original=await readDiscordState(db);
    const state={...original};
    if(state.last_hourly_ms===null)state.last_hourly_ms=now;
    const cooling=finite(state.cooldown_until_ms)!==null&&now<state.cooldown_until_ms;
    const events=[];
    for(const event of [...(summary?.oracle?.events||[]),...(summary?.fomo?.events||[])]){
      if(event&&typeof event==='object')events.push(event);
    }
    const healthy=summary?.ok===true;
    let pendingError=null;
    let pendingRecovery=false;
    if(!healthy){
      const fp=errorFingerprint(summary);
      const due=!state.last_error_fp||state.last_error_fp!==fp||!state.last_error_ms||now-state.last_error_ms>=ERROR_MS;
      if(due){
        pendingError=fp;
        events.push({
          type:'runner_error',
          detail:clipDiscordError((summary?.error_notes||[]).join('; ')||'Background paper runner reported an error.'),
          oracle_errors:Number(summary?.oracle?.errors)||0,
          fomo_errors:Number(summary?.fomo?.errors)||0
        });
      }
      state.unhealthy=true;
    }else if(state.unhealthy){
      pendingRecovery=true;
      events.push({type:'runner_recovery'});
    }
    const hourlyDue=original.last_hourly_ms!==null&&now-original.last_hourly_ms>=HOUR_MS;
    if(hourlyDue)events.push(await hourlySnapshot(db,summary,now));
    const embeds=events.map(eventEmbed).filter(Boolean);
    if(!embeds.length||cooling){
      if(!original.present||!sameState(original,state))await writeDiscordState(db,state);
      result.skipped=true;
      return result;
    }
    let sent=0, rateLimited=false;
    for(const chunk of chunkEmbeds(embeds)){
      const posted=await postEmbeds(url,chunk,fetcher);
      if(posted.rateLimited){
        state.cooldown_until_ms=now+(posted.retryAfterMs||60000);
        rateLimited=true;
        break;
      }
      if(posted.redirect||!posted.ok)break;
      sent++;
    }
    if(sent&&!rateLimited){
      if(hourlyDue)state.last_hourly_ms=now;
      if(pendingError){
        state.last_error_fp=pendingError;
        state.last_error_ms=now;
      }
      if(pendingRecovery||healthy)state.unhealthy=false;
      if(finite(state.cooldown_until_ms)!==null&&now>=state.cooldown_until_ms)state.cooldown_until_ms=null;
    }
    if(!original.present||!sameState(original,state))await writeDiscordState(db,state);
    result.sent=sent;
    result.skipped=sent===0;
    return result;
  }catch(err){
    try{console.error('atlas-discord',clipDiscordError(err));}catch{}
    return result;
  }
}
