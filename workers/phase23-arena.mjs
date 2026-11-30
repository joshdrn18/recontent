export function patchPhase23Arena(source) {
    function replaceOnce(value, before, after) {
        const start = value.indexOf(before);
        if (start < 0 || value.indexOf(before, start + before.length) >= 0) {
            throw new Error("Unexpected Phase 23 source near " + before.slice(0, 80));
        }
        return value.slice(0, start) + after + value.slice(start + before.length);
    }

    source = replaceOnce(source, "async function arenaState(env,uid){", `async function playerBetaAi(env,enabled){
 if(!enabled)return null;
 const config=await env.DB.prepare(BETA_AI_SETTINGS_QUERY).first();
 if(!config)return {available:false,difficulty:null};
 return {available:Number(config.enabled)===1,difficulty:config.difficulty};
}
async function arenaState(env,uid){`);
    source = replaceOnce(source,
        "betaTesting,ladder,queue,activeMatch,recent};",
        "betaTesting,betaAi:await playerBetaAi(env,betaTesting),ladder,queue,activeMatch,recent};");
    source = replaceOnce(source,
        "betaRanked:Number(lineup.beta_ranked||0)===1,reconnect_seconds:",
        'betaRanked:Number(lineup.beta_ranked||0)===1,betaAiDifficulty:Number(lineup.beta_ranked||0)===1?(lineup.beta_ai_difficulty||"NORMAL"):null,reconnect_seconds:');
    source = replaceOnce(source,
        'hidden:u.role==="admin",betaTesting:Number(u.is_beta_tester||0)===1,',
        'hidden:u.role==="admin",betaTesting:Number(u.is_beta_tester||0)===1,betaAi:await playerBetaAi(env,Number(u.is_beta_tester||0)===1),');
    source = replaceOnce(source,
        "betaTesting,leaderboard});",
        "betaTesting,betaAi:await playerBetaAi(env,betaTesting),leaderboard});");

    source = replaceOnce(source, '  const betaRanked=mode==="RANKED"&&Number(u.is_beta_tester||0)===1;',
        '  const betaRanked=mode==="RANKED"&&Number(u.is_beta_tester||0)===1;\n' +
        '  if(x.betaAiOnly===true&&!betaRanked)return bad("Beta Tester access is required to play Ranked AI.",403);');

    const route = ` if(p==="/api/admin/game-rule-status"&&m==="GET"){
  await need(request,env,true);
  const [ai,season,packs,dungeons,guilds]=await Promise.all([
   env.DB.prepare(BETA_AI_SETTINGS_QUERY).first(),
   activeRankedSeason(env),
   env.DB.prepare("SELECT p.name,p.cards_per_pack,(SELECT COUNT(DISTINCT o.slot_index) FROM pack_odds o WHERE o.pack_id=p.pack_id AND o.weight>0) AS odds_slots FROM pack_types p WHERE p.is_active=1 ORDER BY p.sort_order,p.name").all(),
   env.DB.prepare("SELECT slug,name,difficulty,reward_json FROM dungeon_definitions WHERE is_active=1 ORDER BY difficulty,name").all(),
   env.DB.prepare("SELECT COUNT(*) AS total,COALESCE(SUM(CASE WHEN is_recruiting=1 THEN 1 ELSE 0 END),0) AS recruiting,MAX(updated_at) AS last_update FROM guilds").first()
  ]);
  const enabledDungeons=dungeons.results||[];
  const day=klDay(),serial=Math.floor(Date.parse(day+"T00:00:00Z")/86400000),rotation=enabledDungeons.length;
  return out({ok:true,
   ranked:{ai:ai?betaAiConfig(ai):null,season:season?{name:season.name,endsAt:season.ends_at}:null},
   summon:{packs:packs.results||[]},
   dungeon:{day,resting:rotation?enabledDungeons[((serial%rotation)+rotation)%rotation].slug:null,
    gates:enabledDungeons.map(d=>({slug:d.slug,name:d.name,difficulty:Number(d.difficulty),
     floors:Math.max(1,Math.min(12,Number(parseRewardJson(d.reward_json).max_floors||6)))}))},
   guild:{total:Number(guilds?.total||0),recruiting:Number(guilds?.recruiting||0),updatedAt:guilds?.last_update||null}
  });
 }
`;
    const target = ' if(p==="/api/admin/beta-ranked-settings"&&(m==="GET"||m==="PUT")){';
    return replaceOnce(source, target, route + target);
}
