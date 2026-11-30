export function patchBetaRankedSettings(source) {
    function replaceOnce(value, before, after) {
        const start = value.indexOf(before);
        if (start < 0 || value.indexOf(before, start + before.length) >= 0) {
            throw new Error("Unexpected Ranked AI source near " + before.slice(0, 80));
        }
        return value.slice(0, start) + after + value.slice(start + before.length);
    }

    const helper = `const BETA_AI_PRESETS={
 EASY:{powerOffset:-300,guard:30,guardLow:48,focus:26},
 NORMAL:{powerOffset:0,guard:22,guardLow:38,focus:20},
 HARD:{powerOffset:300,guard:14,guardLow:30,focus:19}
};
const BETA_AI_SETTINGS_QUERY="SELECT enabled,difficulty,revision,updated_at FROM beta_ranked_settings WHERE config_id=1";
function betaAiConfig(row) {
 return {enabled:Number(row.enabled)===1,difficulty:row.difficulty,revision:Number(row.revision),updatedAt:row.updated_at};
}
`;
    source = replaceOnce(source, "async function arenaState(env,uid){", helper + "async function arenaState(env,uid){");

    const start = source.indexOf("  if(betaRanked){");
    const finish = source.indexOf("  const registered=await env.DB.prepare(", start);
    if (start < 0 || finish < 0) throw new Error("Ranked AI matchmaking is missing");
    let queue = source.slice(start, finish);
    queue = replaceOnce(queue, "  if(betaRanked){", `  if(betaRanked){
   const config=await env.DB.prepare(BETA_AI_SETTINGS_QUERY).first();
   if(!config||!Object.hasOwn(BETA_AI_PRESETS,config.difficulty))return bad("Ranked AI settings are temporarily unavailable.",503);
   if(Number(config.enabled)!==1)return bad("Ranked AI is paused. Casual Arena is still available.",409);
   const botPower=Math.max(0,power+BETA_AI_PRESETS[config.difficulty].powerOffset);`);
    queue = replaceOnce(queue, "const state={beta_ranked:1,focus_one:", "const state={beta_ranked:1,beta_ai_difficulty:config.difficulty,focus_one:");
    queue = replaceOnce(queue, "AND NOT EXISTS(SELECT 1 FROM pvp_matches", "AND EXISTS(SELECT 1 FROM beta_ranked_settings WHERE config_id=1 AND enabled=1 AND revision=?) AND NOT EXISTS(SELECT 1 FROM pvp_matches");
    queue = replaceOnce(queue, "botId,power,power,JSON.stringify(state),u.user_id,botId,u.user_id,u.user_id,u.user_id)",
        "botId,power,botPower,JSON.stringify(state),u.user_id,botId,u.user_id,Number(config.revision),u.user_id,u.user_id)");
    source = source.slice(0, start) + queue + source.slice(finish);

    source = replaceOnce(source,
        `   const roll=rnd(100),guardWeight=botHp<=34?38:22;
   const botMove=roll<guardWeight?"GUARD":roll<guardWeight+20?"FOCUS":"STRIKE";`,
        `   const state=parseRewardJson(match.state_json);
   const difficulty=state.beta_ranked===1&&Object.hasOwn(BETA_AI_PRESETS,state.beta_ai_difficulty)
     ?state.beta_ai_difficulty:"NORMAL";
   const preset=BETA_AI_PRESETS[difficulty],roll=rnd(100),guardWeight=botHp<=34?preset.guardLow:preset.guard;
   const botMove=roll<guardWeight?"GUARD":roll<guardWeight+preset.focus?"FOCUS":"STRIKE";`);

    const route = ` if(p==="/api/admin/beta-ranked-settings"&&(m==="GET"||m==="PUT")){
  const admin=await need(request,env,true);
  if(m==="GET"){
   const row=await env.DB.prepare(BETA_AI_SETTINGS_QUERY).first();
   if(!row)return bad("Ranked AI settings are temporarily unavailable.",503);
   return out({ok:true,config:betaAiConfig(row)});
  }
  const input=await inp(request);
  if(typeof input?.enabled!=="boolean"||typeof input?.difficulty!=="string"||
     !Object.hasOwn(BETA_AI_PRESETS,input.difficulty)||!Number.isSafeInteger(input.revision)||input.revision<1)
   return bad("Submit availability, a valid difficulty and the current settings revision.",400);
  const result=await env.DB.batch([
   env.DB.prepare("UPDATE beta_ranked_settings SET enabled=?,difficulty=?,revision=revision+1,updated_at=CURRENT_TIMESTAMP WHERE config_id=1 AND revision=?")
    .bind(input.enabled?1:0,input.difficulty,input.revision),
   env.DB.prepare("INSERT INTO admin_audit_log (audit_id,actor_user_id,action,details_json) SELECT ?,?,?,? WHERE changes()=1")
    .bind(id(),admin.user_id,"BETA_RANKED_SETTINGS_UPDATED",JSON.stringify({enabled:input.enabled,difficulty:input.difficulty})),
   env.DB.prepare(BETA_AI_SETTINGS_QUERY)
  ]);
  if(!result[0]?.meta?.changes)return bad("Settings changed in another session. Reload the latest settings before saving.",409);
  return out({ok:true,config:betaAiConfig(result[2].results[0]),message:"Ranked AI settings saved."});
 }
`;
    source = replaceOnce(source, '||path.startsWith("/api/admin/beta-testers")||',
        '||path.startsWith("/api/admin/beta-testers")||path==="/api/admin/beta-ranked-settings"||');
    const next = ' if(p==="/api/admin/beta-testers"&&m==="GET"){';
    return replaceOnce(source, next, route + next);
}
