// Apply to the live CardUniverse module after the Arena matchmaking repair.
export function patchBattleDeckIntegrity(source) {
    function replaceOnce(value, before, after) {
        const offset = value.indexOf(before);
        if (offset < 0 || value.indexOf(before, offset + before.length) >= 0) {
            throw new Error("Unexpected battle source near " + before.slice(0, 75));
        }
        return value.slice(0, offset) + after + value.slice(offset + before.length);
    }

    function edit(start, end, transform) {
        const begin = source.indexOf(start);
        const finish = source.indexOf(end, begin + start.length);
        if (begin < 0 || finish < 0) throw new Error("Missing battle source section " + start);
        source = source.slice(0, begin) + transform(source.slice(begin, finish)) + source.slice(finish);
    }

    const loadDeck = `async function readBattleDeck(db,uid,input) {
 const selection=input?.battleDeckId;
 if(selection===undefined)return null;
 if(typeof selection!=="string"||!/^[A-Za-z0-9_-]{1,100}$/.test(selection))
  throw Object.assign(new Error("Choose a valid battle deck in Team."),{status:400});
 const deck=await db.prepare("SELECT cards_json FROM user_card_decks WHERE deck_id=? AND user_id=?").bind(selection,uid).first();
 if(!deck)throw Object.assign(new Error("Saved battle deck not found. Choose a deck in Team."),{status:404});
 let ids;
 try{ids=JSON.parse(deck.cards_json);}catch{ids=null;}
 if(!Array.isArray(ids)||!ids.length||ids.length>5||new Set(ids).size!==ids.length||
    ids.some(card=>typeof card!=="string"||!card))
  throw Object.assign(new Error("Save a valid lineup in the selected battle deck."),{status:409});
 if((await phase15Formation(db,uid,ids)).length!==ids.length)
  throw Object.assign(new Error("Some cards in the selected battle deck are unavailable. Update the deck in Team."),{status:409});
 return ids;
}
`;
    edit("async function collectorPower(", "async function progressionSnapshot(", value => {
        value = replaceOnce(value, "async function collectorPower(env,uid,level){",
            loadDeck + "async function collectorPower(env,uid,level,deck=null){");
        const query = value.split("\n").find(line => line.includes('const lineup=await env.DB.prepare("SELECT c.element'));
        if (!query?.includes("FROM user_formation_slots f") || !query.endsWith(".bind(uid).all();")) {
            throw new Error("Formation power query was not found");
        }
        const scoped = replaceOnce(query, "FROM user_formation_slots f",
            "FROM (SELECT ? AS user_id,value AS card_id FROM json_each(?)) f");
        const owned = replaceOnce(scoped, "ci.status='AVAILABLE')",
            "ci.status='AVAILABLE' AND NOT EXISTS(SELECT 1 FROM card_consumptions cc WHERE cc.instance_id=ci.instance_id))");
        const selected = replaceOnce(owned, ".bind(uid).all();", ".bind(uid,JSON.stringify(deck),uid).all()");
        return replaceOnce(value, query,
            selected.replace("const lineup=await", "const lineup=deck ? await") + "\n  : " +
            query.trim().replace("const lineup=", ""));
    });

    const activePower = "collectorPower(env,u.user_id,u.collector_level)";
    const scopedPower = "collectorPower(env,u.user_id,u.collector_level,battleDeck)";
    edit(" if(adventureBattle&&m", " const raidAttack=", value => {
        value = replaceOnce(value, "  const stageType=", "  const battleDeck=await readBattleDeck(env.DB,u.user_id,x);\n  const stageType=");
        value = replaceOnce(value, activePower, scopedPower);
        value = replaceOnce(value, "result,reward_xp,reward_coins) VALUES(?,?,?,?,?,?,?,?,?)",
            "result,reward_xp,reward_coins,battle_deck_json) VALUES(?,?,?,?,?,?,?,?,?,?)");
        return replaceOnce(value, 'victory?"VICTORY":"DEFEAT",xp,coins).run()', 'victory?"VICTORY":"DEFEAT",xp,coins,battleDeck?JSON.stringify(battleDeck):null).run()');
    });
    edit(" if(raidAttack&&m", " const dungeonStart=", value => {
        value = replaceOnce(value, "  const power=await "+activePower, "  const battleDeck=await readBattleDeck(env.DB,u.user_id,x);\n  const power=await "+activePower);
        value = replaceOnce(value, activePower, scopedPower);
        value = replaceOnce(value, "damage,request_id) VALUES(?,?,?,?,?)", "damage,request_id,battle_deck_json) VALUES(?,?,?,?,?,?)");
        return replaceOnce(value, ".bind(attemptId,boss.boss_id,u.user_id,damage,rid).run()",
            ".bind(attemptId,boss.boss_id,u.user_id,damage,rid,battleDeck?JSON.stringify(battleDeck):null).run()");
    });
    edit(" if(dungeonStart&&m", " const dungeonStep=", value => replaceOnce(value,
        "  const state={coins:0,xp:0,shards:0,",
        `  const input=request.body&&request.headers.get("content-type")?.includes("application/json") ? await inp(request) : {};
  const battleDeck=await readBattleDeck(env.DB,u.user_id,input);
  const state={...(battleDeck?{battle_deck:battleDeck}:{}),coins:0,xp:0,shards:0,`));
    edit(" if(dungeonStep&&m", " const dungeonClaim=", value => {
        value = replaceOnce(value, activePower, "collectorPower(env,u.user_id,u.collector_level,state.battle_deck||null)");
        return replaceOnce(value, "  const nextState={coins,xp,shards,ward,max_floors:maxFloors,path,difficulty};",
            "  const nextState={...(state.battle_deck?{battle_deck:state.battle_deck}:{}),coins,xp,shards,ward,max_floors:maxFloors,path,difficulty};");
    });
    edit('    if(path==="/api/tower/battle"&&method==="POST"){', "function phase16", value => {
        value = replaceOnce(value, "            phase15Formation(db,uid)", "            phase15Formation(db,uid,await readBattleDeck(db,uid,input))");
        value = replaceOnce(value, "INTO phase15_tower_clears(clear_id,week_start,user_id,floor)\n              SELECT ?,?,?,?",
            "INTO phase15_tower_clears(clear_id,week_start,user_id,floor,battle_deck_json)\n              SELECT ?,?,?,?,?");
        return replaceOnce(value, ".bind(claim,calendar.week,uid,floor,uid", ".bind(claim,calendar.week,uid,floor,input.battleDeckId===undefined?null:JSON.stringify(cards.map(card=>card.card_id)),uid");
    });

    const eligible = "role='collector' AND COALESCE(is_bot,0)=0 AND COALESCE(is_beta_tester,0)=0";
    edit(' if(p==="/api/arena/queue"&&m==="POST"){', ' if(p==="/api/arena/queue/cancel"', value => {
        value = replaceOnce(value, "  const power=await "+activePower,
            "  const battleDeck=await readBattleDeck(env.DB,u.user_id,x);\n"+
            "  const queuedDeck=battleDeck??(await phase15Formation(env.DB,u.user_id)).map(card=>card.card_id);\n"+
            "  const power=await "+activePower);
        value = replaceOnce(value, activePower, scopedPower);
        value = replaceOnce(value, "power,joined_at) SELECT ?,?,?,?,?,CURRENT_TIMESTAMP",
            "power,joined_at,battle_deck_json) SELECT ?,?,?,?,?,CURRENT_TIMESTAMP,?");
        value = replaceOnce(value, "power=excluded.power,joined_at=CURRENT_TIMESTAMP",
            "power=excluded.power,joined_at=CURRENT_TIMESTAMP,battle_deck_json=excluded.battle_deck_json");
        value = replaceOnce(value, "(player_one_id=? OR player_two_id=?)) ON CONFLICT(user_id)",
            "(player_one_id=? OR player_two_id=?)) AND (?<>'RANKED' OR EXISTS(SELECT 1 FROM users WHERE user_id=? AND "+eligible+")) ON CONFLICT(user_id)");
        value = replaceOnce(value, "Number(rating.rating||1000),power,u.user_id,u.user_id).run()",
            "Number(rating.rating||1000),power,JSON.stringify(queuedDeck),u.user_id,u.user_id,mode,u.user_id).run()");
        value = replaceOnce(value, "\n   return out({ok:true,matched:!!state.activeMatch,...state});\n",
            '\n   if(state.activeMatch)return out({ok:true,matched:true,...state});\n   return bad("Arena access changed. Refresh Arena before joining again.",409);\n');
        value = replaceOnce(value, 'AND mode=? AND season_id IS ?)=2").bind(matchId',
            'AND mode=? AND season_id IS ?)=2 AND (?<>\'RANKED\' OR (SELECT COUNT(*) FROM users WHERE user_id IN (?,?) AND '+eligible+')=2)").bind(matchId');
        value = replaceOnce(value, "matchId,one,two,one,two,mode,season?.season_id||null),",
            "matchId,one,two,one,two,mode,season?.season_id||null,mode,one,two),");
        value = replaceOnce(value, "'ACTIVE',1,?,?,? WHERE (SELECT COUNT(*)",
            "'ACTIVE',1,q1.power,q2.power,json_set(?, '$.deck_one',json(q1.battle_deck_json), '$.deck_two',json(q2.battle_deck_json)) FROM arena_queue q1 JOIN arena_queue q2 ON q2.user_id=? WHERE q1.user_id=? AND (SELECT COUNT(*)");
        return replaceOnce(value, "Number(candidate.power||0),power,JSON.stringify(state),matchId",
            "JSON.stringify(state),two,one,matchId");
    });
    edit("async function arenaState(", "  activeMatch={...match", value =>
        replaceOnce(value, "  const rounds=", `  const lineup=parseRewardJson(match.state_json);
  const cardsFor=async ids=>{
   if(!Array.isArray(ids)||!ids.length)return [];
   const rows=(await env.DB.prepare("SELECT card_id,card_code,name,element,rarity,mythic_flag,art_path FROM cards WHERE card_id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(ids)).all()).results;
   const byId=new Map(rows.map(c=>[c.card_id,c]));
   return ids.map(card=>byId.get(card)).filter(Boolean);
  };
  const playerOne=match.player_one_id===uid;
  const [myCards,opponentCards]=await Promise.all([cardsFor(playerOne?lineup.deck_one:lineup.deck_two),cardsFor(playerOne?lineup.deck_two:lineup.deck_one)]);
  const rounds=`));
    source = replaceOnce(source, "activeMatch={...match,reconnect_seconds:",
        "activeMatch={...match,myCards,opponentCards,reconnect_seconds:");
    source = replaceOnce(source, "const nextState={focus_one:nextFocusOne,focus_two:nextFocusTwo};",
        "const nextState={...state,focus_one:nextFocusOne,focus_two:nextFocusTwo};");

    edit(' if(betaTesterControl&&m==="PATCH"){', ' if(p==="/api/admin/titles"', value => replaceOnce(value,
        `  await env.DB.batch([
   env.DB.prepare("UPDATE users SET is_beta_tester=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=?").bind(enabled,targetId),
   env.DB.prepare("DELETE FROM arena_queue WHERE user_id=? AND mode='RANKED'").bind(targetId),
   env.DB.prepare("INSERT INTO admin_audit_log(audit_id,actor_user_id,target_user_id,action,details_json) VALUES(?,?,?,?,?)").bind(id(),a.user_id,targetId,enabled?"BETA_TESTER_ENABLED":"BETA_TESTER_DISABLED",JSON.stringify({enabled}))
  ]);`,
        `  const auditId=id();
  const saved=await env.DB.batch([
   env.DB.prepare("UPDATE users SET is_beta_tester=?,updated_at=CURRENT_TIMESTAMP WHERE user_id=? AND (?=0 OR NOT EXISTS(SELECT 1 FROM pvp_matches WHERE status='ACTIVE' AND mode='RANKED' AND (player_one_id=? OR player_two_id=?)))").bind(enabled,targetId,enabled,targetId,targetId),
   env.DB.prepare("INSERT INTO admin_audit_log(audit_id,actor_user_id,target_user_id,action,details_json) SELECT ?,?,?,?,? WHERE changes()=1").bind(auditId,a.user_id,targetId,enabled?"BETA_TESTER_ENABLED":"BETA_TESTER_DISABLED",JSON.stringify({enabled})),
   env.DB.prepare("DELETE FROM arena_queue WHERE user_id=? AND mode='RANKED' AND EXISTS(SELECT 1 FROM admin_audit_log WHERE audit_id=?)").bind(targetId,auditId)
  ]);
  if(!saved[0]?.meta?.changes)return bad("The collector is in a Ranked duel. Try again when the match ends.",409);`));
    return source;
}
