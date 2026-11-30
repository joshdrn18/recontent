// Apply to the deployed CardUniverse module after Phase 16.
export function patchArenaMatchmaking(source) {
    function replaceOnce(text, before, after) {
        const start = text.indexOf(before);
        if (start < 0 || text.indexOf(before, start + before.length) >= 0) {
            throw new Error("Unexpected arena source near " + before.slice(0, 90));
        }
        return text.slice(0, start) + after + text.slice(start + before.length);
    }

    const queueStart = source.indexOf(' if(p==="/api/arena/queue"&&m==="POST"){');
    const queueEnd = source.indexOf(' if(p==="/api/arena/queue/cancel"&&m==="POST"){', queueStart);
    if (queueStart < 0 || queueEnd < 0) throw new Error("Arena queue route was not found");
    const originalQueue = source.slice(queueStart, queueEnd);
    const oldRegistration = `  await env.DB.prepare("INSERT INTO arena_queue(user_id,mode,season_id,rating,power,joined_at) VALUES(?,?,?,?,?,CURRENT_TIMESTAMP) ON CONFLICT(user_id) DO UPDATE SET mode=excluded.mode,season_id=excluded.season_id,rating=excluded.rating,power=excluded.power,joined_at=CURRENT_TIMESTAMP").bind(u.user_id,mode,season?.season_id||null,Number(rating.rating||1000),power).run();
`;
    const registration = `  const registered=await env.DB.prepare("INSERT INTO arena_queue(user_id,mode,season_id,rating,power,joined_at) SELECT ?,?,?,?,?,CURRENT_TIMESTAMP WHERE NOT EXISTS(SELECT 1 FROM pvp_matches WHERE status='ACTIVE' AND (player_one_id=? OR player_two_id=?)) ON CONFLICT(user_id) DO UPDATE SET mode=excluded.mode,season_id=excluded.season_id,rating=excluded.rating,power=excluded.power,joined_at=CURRENT_TIMESTAMP").bind(u.user_id,mode,season?.season_id||null,Number(rating.rating||1000),power,u.user_id,u.user_id).run();
  if(!registered.meta?.changes){
   const state=await arenaState(env,u.user_id);
   return out({ok:true,matched:!!state.activeMatch,...state});
  }
`;

    let queue = replaceOnce(originalQueue,
        "(player_one_id=? OR player_two_id=? OR EXISTS(SELECT 1 FROM arena_player_locks l WHERE l.user_id=?)) LIMIT 1\").bind(u.user_id,u.user_id,u.user_id)",
        "(player_one_id=? OR player_two_id=?) LIMIT 1\").bind(u.user_id,u.user_id)");
    // Register first so two simultaneous entrants can see each other.
    queue = replaceOnce(queue, oldRegistration, "");
    queue = replaceOnce(queue, "  const candidate=", registration + "  const candidate=");
    queue = replaceOnce(queue,
        'user_id IN (?,?))=2").bind(matchId,season?.season_id||null,one,two,mode,Number(candidate.power||0),power,JSON.stringify(state),matchId,one,two)',
        `user_id IN (?,?))=2 AND (SELECT COUNT(*) FROM arena_queue WHERE user_id IN (?,?) AND mode=? AND season_id IS ?)=2").bind(matchId,season?.season_id||null,one,two,mode,Number(candidate.power||0),power,JSON.stringify(state),matchId,one,two,one,two,mode,season?.season_id||null),
    env.DB.prepare("DELETE FROM arena_queue WHERE user_id IN (?,?) AND EXISTS(SELECT 1 FROM pvp_matches WHERE match_id=?)").bind(one,two,matchId)`);
    queue = replaceOnce(queue, `    return out({ok:true,matched:false,message:"That opponent just entered another match. Keep searching.",...await arenaState(env,u.user_id)});
   }
   await env.DB.batch([
    env.DB.prepare("DELETE FROM arena_queue WHERE user_id=?").bind(one),
    env.DB.prepare("DELETE FROM arena_queue WHERE user_id=?").bind(two)
   ]);
`, `    const state=await arenaState(env,u.user_id);
    return out({ok:true,matched:!!state.activeMatch,...state});
   }
`);
    source = source.slice(0, queueStart) + queue + source.slice(queueEnd);

    const moveStart = source.indexOf(" const arenaMove=p.match(");
    const moveEnd = source.indexOf(' if(p==="/api/encyclopedia"&&m==="GET"){', moveStart);
    if (moveStart < 0 || moveEnd < 0) throw new Error("Arena move route was not found");
    const move = replaceOnce(source.slice(moveStart, moveEnd),
        "  const saved=await env.DB.batch(statements);",
        `  if(completed)statements.push(env.DB.prepare("DELETE FROM arena_player_locks WHERE match_id=? AND EXISTS(SELECT 1 FROM pvp_matches WHERE match_id=? AND status='COMPLETED')").bind(matchId,matchId));
  const saved=await env.DB.batch(statements);`);
    source = source.slice(0, moveStart) + move + source.slice(moveEnd);

    source = replaceOnce(source,
        'SELECT mode,season_id,rating,power,joined_at FROM arena_queue WHERE user_id=?',
        "SELECT mode,season_id,rating,power,joined_at FROM arena_queue WHERE user_id=? AND joined_at>=datetime('now','-10 minutes')");
    return replaceOnce(source,
        'Beta Tester access enabled. Ranked matchmaking will use bots only.',
        "Beta Tester access enabled. Training Grounds and Casual Arena are available. Public Ranked requires a regular collector.");
}
