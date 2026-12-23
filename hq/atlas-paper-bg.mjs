import { fetchOracleSnapshot } from './atlas-live.mjs';
import { pingAtlasBackend, recordCycle, resolvePendingCycles, writeBackgroundStatus } from './atlas-scoreboard.mjs';
import { stepFomoPaper } from './fomo-paper.mjs';
import { discordConfigured, notifyPaperDiscord, clipDiscordError } from './atlas-discord.mjs';

const ORACLE_ASSETS=['BTC','ETH','SOL','XRP'];

function clipError(err){
  return String(err?.message||err||'error').replace(/token|secret|password|authorization/ig,'redacted').slice(0,160);
}

export async function stepOraclePaper(db,env,fetcher=fetch,now=Date.now()){
  const summary={opened:0,recorded:0,skipped:0,settled:0,errors:0,assets:{},events:[],error_notes:[]};
  try{
    await pingAtlasBackend(env,fetcher);
  }catch(err){
    summary.errors++;
    summary.error_notes.push(clipError(err));
    console.error('oracle-paper-ping',clipError(err));
  }
  if(!db||typeof db.prepare!=='function'){
    summary.errors++;
    summary.error_notes.push('oracle db unavailable');
    return summary;
  }
  for(const asset of ORACLE_ASSETS){
    try{
      const snap=await fetchOracleSnapshot(env,asset,fetcher,now);
      if(!snap?.ok||!snap.model){
        summary.skipped++;
        summary.assets[asset]=snap?.code||'skip';
        continue;
      }
      const model=snap.model;
      if(!(model.ticker&&model.advisor&&['YES','NO','SIT_OUT'].includes(model.advisor.locked_call))){
        summary.skipped++;
        summary.assets[asset]='no_lock';
        continue;
      }
      const result=await recordCycle(db,model,now);
      if(result?.recorded)summary.recorded++;
      if(Array.isArray(result?.events))summary.events.push(...result.events);
      if(result?.opened){
        summary.opened++;
        summary.assets[asset]='opened';
      }else{
        summary.skipped++;
        summary.assets[asset]=model.advisor.action||model.advisor.locked_call||'recorded';
      }
    }catch(err){
      summary.errors++;
      summary.assets[asset]='error';
      summary.error_notes.push(clipError(err));
      console.error('oracle-paper-asset',asset,clipError(err));
    }
  }
  try{
    const settled=await resolvePendingCycles(db,fetcher,now);
    summary.settled=Number(settled?.resolved??settled)||0;
    if(Array.isArray(settled?.events))summary.events.push(...settled.events);
  }catch(err){
    summary.errors++;
    summary.error_notes.push(clipError(err));
    console.error('oracle-paper-settle',clipError(err));
  }
  return summary;
}

export async function runBackgroundPaper(env,fetcher=fetch,now=Date.now()){
  const summary={ok:false,oracle:null,fomo:null,error_notes:[],discord_configured:discordConfigured(env)};
  try{
    summary.oracle=await stepOraclePaper(env?.DB,env,fetcher,now);
  }catch(err){
    summary.oracle={opened:0,recorded:0,skipped:0,settled:0,errors:1,events:[],error_notes:[clipError(err)]};
    summary.error_notes.push(clipError(err));
    console.error('oracle-paper-step',clipError(err));
  }
  try{
    summary.fomo=await stepFomoPaper(env?.DB,env,fetcher,now);
  }catch(err){
    summary.fomo={ok:false,opened:0,closed:0,marked:0,skipped:0,errors:1,enabled:true,events:[]};
    summary.error_notes.push(clipError(err));
    console.error('fomo-paper-step',clipError(err));
  }
  const oracleErrors=Number(summary.oracle?.errors)||0;
  const fomoErrors=Number(summary.fomo?.errors)||0;
  summary.ok=oracleErrors===0&&fomoErrors===0&&summary.fomo?.ok!==false;
  if(Array.isArray(summary.oracle?.error_notes))summary.error_notes.push(...summary.oracle.error_notes);
  try{
    await writeBackgroundStatus(env?.DB,summary,now);
  }catch(err){
    console.error('atlas-bg-heartbeat',clipError(err));
  }
  try{
    await notifyPaperDiscord(env,env?.DB,summary,fetcher,now);
  }catch(err){
    console.error('atlas-discord',clipDiscordError(err));
  }
  console.log('atlas-bg',JSON.stringify({
    ok:summary.ok,
    oracle:{
      opened:Number(summary.oracle?.opened)||0,
      recorded:Number(summary.oracle?.recorded)||0,
      skipped:Number(summary.oracle?.skipped)||0,
      settled:Number(summary.oracle?.settled)||0,
      errors:oracleErrors
    },
    fomo:{
      opened:Number(summary.fomo?.opened)||0,
      closed:Number(summary.fomo?.closed)||0,
      marked:Number(summary.fomo?.marked)||0,
      skipped:Number(summary.fomo?.skipped)||0,
      errors:fomoErrors,
      enabled:summary.fomo?.enabled!==false
    },
    discord_configured:summary.discord_configured===true
  }));
  return summary;
}
