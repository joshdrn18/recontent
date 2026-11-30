-- Server-controlled opponent. The password sentinel cannot be used to sign in.
INSERT INTO users (user_id,email,display_name,username,password_hash,role,is_bot,is_beta_tester)
VALUES ('00000000-0000-4000-8000-000000000013','ranked-sentinel@carduniverse.invalid',
        'Firstlight Sentinel','firstlight_sentinel','LOGIN_DISABLED','collector',1,0);

-- AI matches use the Ranked battle loop without granting PvP activity or Mastery.
DROP TRIGGER IF EXISTS phase16_log_pvp;
CREATE TRIGGER phase16_log_pvp AFTER INSERT ON pvp_match_moves
WHEN NEW.turn_no=1
AND EXISTS (
    SELECT 1 FROM pvp_matches p
    JOIN users a ON a.user_id=p.player_one_id
    JOIN users b ON b.user_id=p.player_two_id
    WHERE p.match_id=NEW.match_id AND a.is_bot=0 AND b.is_bot=0
)
AND EXISTS (
    SELECT 1 FROM users WHERE user_id=NEW.user_id AND COALESCE(is_bot,0)=0
)
BEGIN
    INSERT OR IGNORE INTO phase16_activity (
        mode,ref_id,user_id,points,fire,water,earth,wind,light,shadow,void,aether,battle_deck_json
    )
    SELECT 'PVP',NEW.match_id,NEW.user_id,1,
        COUNT(CASE WHEN c.element='FIRE' THEN 1 END),
        COUNT(CASE WHEN c.element='WATER' THEN 1 END),
        COUNT(CASE WHEN c.element='EARTH' THEN 1 END),
        COUNT(CASE WHEN c.element='WIND' THEN 1 END),
        COUNT(CASE WHEN c.element='LIGHT' THEN 1 END),
        COUNT(CASE WHEN c.element='SHADOW' THEN 1 END),
        COUNT(CASE WHEN c.element='VOID' THEN 1 END),
        COUNT(CASE WHEN c.element='AETHER' THEN 1 END),
        (SELECT json_extract(state_json,CASE WHEN player_one_id=NEW.user_id THEN '$.deck_one' ELSE '$.deck_two' END) FROM pvp_matches WHERE match_id=NEW.match_id)
    FROM json_each(COALESCE((SELECT json_extract(state_json,CASE WHEN player_one_id=NEW.user_id THEN '$.deck_one' ELSE '$.deck_two' END) FROM pvp_matches WHERE match_id=NEW.match_id), (SELECT json_group_array(card_id) FROM user_formation_slots WHERE user_id=NEW.user_id))) lineup
    JOIN cards c ON c.card_id=lineup.value;
END;
