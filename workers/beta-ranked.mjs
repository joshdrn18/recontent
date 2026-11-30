export function patchBetaRanked(source) {
    const botId = "00000000-0000-4000-8000-000000000013";
    function replaceOnce(value, before, after) {
        const start = value.indexOf(before);
        if (start < 0 || value.indexOf(before, start + before.length) >= 0) {
            throw new Error("Unexpected Ranked source near " + before.slice(0, 85));
        }
        return value.slice(0, start) + after + value.slice(start + before.length);
    }

    const queueStart = source.indexOf(' if(p==="/api/arena/queue"&&m==="POST"){');
    const queueEnd = source.indexOf(' if(p==="/api/arena/queue/cancel"', queueStart);
    if (queueStart < 0 || queueEnd < 0) throw new Error("Ranked queue route is missing");
    let queue = source.slice(queueStart, queueEnd);
    queue = replaceOnce(queue,
        '  if(mode==="RANKED"&&Number(u.is_beta_tester||0)===1)return bad("Ranked is unavailable on beta accounts. Use Training Grounds to practise.",403);\n  if(mode==="RANKED"&&u.role==="admin")return bad("Master Admin is excluded from Ranked matchmaking so the season ladder stays fair.",403);',
        '  const betaRanked=mode==="RANKED"&&Number(u.is_beta_tester||0)===1;');
    queue = replaceOnce(queue, 'const season=mode==="RANKED"?await activeRankedSeason(env):null;\n  if(mode==="RANKED"&&!season)',
        'const season=mode==="RANKED"&&!betaRanked?await activeRankedSeason(env):null;\n  if(mode==="RANKED"&&!betaRanked&&!season)');
    queue = replaceOnce(queue, "  const registered=await env.DB.prepare(",
        `  if(betaRanked){
   if(!queuedDeck.length)return bad("Save a Formation or choose a PvP deck in Team before entering Ranked.",409);
   const botId="${botId}",matchId=id();
   const cards=(await env.DB.prepare("SELECT card_id FROM cards WHERE is_active=1 ORDER BY CASE WHEN rarity='RARE' THEN 0 ELSE 1 END,card_code LIMIT 5").all()).results;
   const state={beta_ranked:1,focus_one:0,focus_two:0,deck_one:queuedDeck,deck_two:cards.map(c=>c.card_id)};
   const result=await env.DB.batch([
    env.DB.prepare("INSERT INTO pvp_matches(match_id,player_one_id,player_two_id,mode,player_one_score,player_two_score,status,current_turn,player_one_power,player_two_power,state_json) SELECT ?,?,?,'RANKED',100,100,'ACTIVE',1,?,?,? WHERE EXISTS(SELECT 1 FROM users WHERE user_id=? AND role='collector' AND is_bot=0 AND is_beta_tester=1) AND EXISTS(SELECT 1 FROM users WHERE user_id=? AND is_bot=1) AND NOT EXISTS(SELECT 1 FROM ranked_player_controls WHERE user_id=? AND is_banned=1 AND (banned_until IS NULL OR banned_until>CURRENT_TIMESTAMP)) AND NOT EXISTS(SELECT 1 FROM pvp_matches WHERE status='ACTIVE' AND (player_one_id=? OR player_two_id=?))").bind(matchId,u.user_id,botId,power,power,JSON.stringify(state),u.user_id,botId,u.user_id,u.user_id,u.user_id),
    env.DB.prepare("DELETE FROM arena_queue WHERE user_id=? AND EXISTS(SELECT 1 FROM pvp_matches WHERE match_id=?)").bind(u.user_id,matchId)
   ]);
   const snapshot=await arenaState(env,u.user_id);
   if(!result[0]?.meta?.changes&&!snapshot.activeMatch)return bad("Ranked access changed. Refresh Arena before joining again.",409);
   return out({ok:true,matched:true,...snapshot});
  }
  const registered=await env.DB.prepare(`);
    source = source.slice(0, queueStart) + queue + source.slice(queueEnd);

    const moveStart = source.indexOf('  const replay=await env.DB.prepare("SELECT 1 AS ok FROM pvp_match_moves WHERE match_id=');
    const moveEnd = source.indexOf('  const actions=(await env.DB.prepare("SELECT user_id,move FROM pvp_match_moves', moveStart);
    if (moveStart < 0 || moveEnd < 0) throw new Error("Arena move route is missing");
    let moves = source.slice(moveStart, moveEnd);
    moves = replaceOnce(moves, 'SELECT 1 AS ok FROM pvp_match_moves WHERE match_id=? AND user_id=? AND request_id=?',
        'SELECT turn_no FROM pvp_match_moves WHERE match_id=? AND user_id=? AND request_id=?');
    moves = replaceOnce(moves, ';if(replay)return out({ok:true,replayed:true,...await arenaState(env,u.user_id)});', ';');
    moves = replaceOnce(moves, '  if(!match)return bad("Active arena match not found or reconnect window expired.",404);',
        '  if(replay&&(!match||Number(replay.turn_no)!==Number(match.current_turn)))return out({ok:true,replayed:true,...await arenaState(env,u.user_id)});\n  if(!match)return bad("Active arena match not found or reconnect window expired.",404);');
    const submitStart = moves.indexOf('  const previous=await env.DB.prepare');
    if (submitStart < 0) throw new Error("Arena move insertion is missing");
    moves = moves.slice(0, submitStart) + `  const previous=await env.DB.prepare("SELECT match_id,turn_no FROM pvp_match_moves WHERE user_id=? AND request_id=?").bind(u.user_id,requestId).first();
  const turn=Number(match.current_turn),mine=await env.DB.prepare("SELECT move FROM pvp_match_moves WHERE match_id=? AND turn_no=? AND user_id=?").bind(matchId,turn,u.user_id).first();
  if(previous&&(!opponentIsBot||previous.match_id!==matchId||Number(previous.turn_no)!==turn))return out({ok:true,replayed:true,...await arenaState(env,u.user_id)});
  if(mine&&!opponentIsBot)return bad("Your move is already locked. Wait for your opponent.",409);
  const statementsForMove=[];
  if(!mine)statementsForMove.push(env.DB.prepare("INSERT OR IGNORE INTO pvp_match_moves(move_id,match_id,turn_no,user_id,move,request_id) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM pvp_matches WHERE match_id=? AND status='ACTIVE' AND current_turn=?)").bind(id(),matchId,turn,u.user_id,move,requestId,matchId,turn));
  if(opponentIsBot){
   const botHp=match.player_one_id===opponentId?match.player_one_score:match.player_two_score;
   const roll=rnd(100),guardWeight=botHp<=34?38:22;
   const botMove=roll<guardWeight?"GUARD":roll<guardWeight+20?"FOCUS":"STRIKE";
   statementsForMove.push(env.DB.prepare("INSERT OR IGNORE INTO pvp_match_moves(move_id,match_id,turn_no,user_id,move,request_id) SELECT ?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM pvp_matches WHERE match_id=? AND status='ACTIVE' AND current_turn=?) AND EXISTS(SELECT 1 FROM pvp_match_moves WHERE match_id=? AND turn_no=? AND user_id=?)").bind(id(),matchId,turn,opponentId,botMove,"bot:"+matchId+":"+turn,matchId,turn,matchId,turn,u.user_id));
  }
  const savedMoves=await env.DB.batch(statementsForMove);
  if(!opponentIsBot&&!savedMoves[0]?.meta?.changes)return out({ok:true,replayed:true,...await arenaState(env,u.user_id)});
`;
    source = source.slice(0, moveStart) + moves + source.slice(moveEnd);

    source = replaceOnce(source, '  if(!season)return out({ok:true,season:null,rating:null,leaderboard:[],hidden:u.role==="admin"});',
        `  if(!season){
   const control=await env.DB.prepare("SELECT reason,banned_until FROM ranked_player_controls WHERE user_id=? AND is_banned=1 AND (banned_until IS NULL OR banned_until>CURRENT_TIMESTAMP)").bind(u.user_id).first();
   return out({ok:true,season:null,rating:null,leaderboard:[],hidden:u.role==="admin",betaTesting:Number(u.is_beta_tester||0)===1,
    rankedBanned:!!control,rankedBanReason:control?.reason||"",rankedBanUntil:control?.banned_until||null});
  }`);
    source = replaceOnce(source, "activeMatch={...match,myCards,opponentCards,reconnect_seconds:",
        "activeMatch={...match,myCards,opponentCards,betaRanked:Number(lineup.beta_ranked||0)===1,reconnect_seconds:");
    source = replaceOnce(source, "Beta Tester access enabled. Training Grounds and Casual Arena are available. Public Ranked requires a regular collector.",
        "Beta Tester access enabled. Ranked matches pair this player with AI. Casual matchmaking stays available.");
    return replaceOnce(source, "pm.mode='RANKED' AND pm.status='COMPLETED' AND (pm.player_one_id=u.user_id OR pm.player_two_id=u.user_id)) AS ranked_tests",
        "pm.mode='RANKED' AND pm.status='COMPLETED' AND json_extract(pm.state_json,'$.beta_ranked')=1 AND pm.player_one_id=u.user_id) AS ranked_tests");
}
