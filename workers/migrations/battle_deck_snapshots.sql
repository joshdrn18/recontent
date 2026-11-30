-- Keep the cards used for battle separate from the collector's main Formation.
-- NULL preserves the original behavior for earlier APKs and in-progress legacy runs.
ALTER TABLE arena_queue ADD COLUMN battle_deck_json TEXT;
ALTER TABLE adventure_runs ADD COLUMN battle_deck_json TEXT;
ALTER TABLE boss_raid_attempts ADD COLUMN battle_deck_json TEXT;
ALTER TABLE phase15_tower_clears ADD COLUMN battle_deck_json TEXT;
ALTER TABLE phase16_activity ADD COLUMN battle_deck_json TEXT;

DROP TRIGGER IF EXISTS phase16_log_adventure;
CREATE TRIGGER phase16_log_adventure AFTER INSERT ON adventure_runs
WHEN (1) AND EXISTS (
    SELECT 1 FROM users WHERE user_id=NEW.user_id AND COALESCE(is_bot,0)=0
)
BEGIN
    INSERT OR IGNORE INTO phase16_activity (
        mode,ref_id,user_id,points,fire,water,earth,wind,light,shadow,void,aether,battle_deck_json
    )
    SELECT 'ADVENTURE',NEW.run_id,NEW.user_id,1,
        COUNT(CASE WHEN c.element='FIRE' THEN 1 END),
        COUNT(CASE WHEN c.element='WATER' THEN 1 END),
        COUNT(CASE WHEN c.element='EARTH' THEN 1 END),
        COUNT(CASE WHEN c.element='WIND' THEN 1 END),
        COUNT(CASE WHEN c.element='LIGHT' THEN 1 END),
        COUNT(CASE WHEN c.element='SHADOW' THEN 1 END),
        COUNT(CASE WHEN c.element='VOID' THEN 1 END),
        COUNT(CASE WHEN c.element='AETHER' THEN 1 END),
        NEW.battle_deck_json
    FROM json_each(COALESCE(NEW.battle_deck_json, (SELECT json_group_array(card_id) FROM user_formation_slots WHERE user_id=NEW.user_id))) lineup
    JOIN cards c ON c.card_id=lineup.value;
END;

DROP TRIGGER IF EXISTS phase16_log_raid;
CREATE TRIGGER phase16_log_raid AFTER INSERT ON boss_raid_attempts
WHEN (1) AND EXISTS (
    SELECT 1 FROM users WHERE user_id=NEW.user_id AND COALESCE(is_bot,0)=0
)
BEGIN
    INSERT OR IGNORE INTO phase16_activity (
        mode,ref_id,user_id,points,fire,water,earth,wind,light,shadow,void,aether,battle_deck_json
    )
    SELECT 'RAID',NEW.attempt_id,NEW.user_id,MAX(1,NEW.damage),
        COUNT(CASE WHEN c.element='FIRE' THEN 1 END),
        COUNT(CASE WHEN c.element='WATER' THEN 1 END),
        COUNT(CASE WHEN c.element='EARTH' THEN 1 END),
        COUNT(CASE WHEN c.element='WIND' THEN 1 END),
        COUNT(CASE WHEN c.element='LIGHT' THEN 1 END),
        COUNT(CASE WHEN c.element='SHADOW' THEN 1 END),
        COUNT(CASE WHEN c.element='VOID' THEN 1 END),
        COUNT(CASE WHEN c.element='AETHER' THEN 1 END),
        NEW.battle_deck_json
    FROM json_each(COALESCE(NEW.battle_deck_json, (SELECT json_group_array(card_id) FROM user_formation_slots WHERE user_id=NEW.user_id))) lineup
    JOIN cards c ON c.card_id=lineup.value;
END;

DROP TRIGGER IF EXISTS phase16_log_dungeon;
CREATE TRIGGER phase16_log_dungeon AFTER INSERT ON dungeon_run_steps
WHEN (NEW.choice='battle') AND EXISTS (
    SELECT 1 FROM users WHERE user_id=NEW.user_id AND COALESCE(is_bot,0)=0
)
BEGIN
    INSERT OR IGNORE INTO phase16_activity (
        mode,ref_id,user_id,points,fire,water,earth,wind,light,shadow,void,aether,battle_deck_json
    )
    SELECT 'DUNGEON',NEW.step_id,NEW.user_id,1,
        COUNT(CASE WHEN c.element='FIRE' THEN 1 END),
        COUNT(CASE WHEN c.element='WATER' THEN 1 END),
        COUNT(CASE WHEN c.element='EARTH' THEN 1 END),
        COUNT(CASE WHEN c.element='WIND' THEN 1 END),
        COUNT(CASE WHEN c.element='LIGHT' THEN 1 END),
        COUNT(CASE WHEN c.element='SHADOW' THEN 1 END),
        COUNT(CASE WHEN c.element='VOID' THEN 1 END),
        COUNT(CASE WHEN c.element='AETHER' THEN 1 END),
        (SELECT json_extract(reward_json,'$.battle_deck') FROM dungeon_runs WHERE run_id=NEW.run_id)
    FROM json_each(COALESCE((SELECT json_extract(reward_json,'$.battle_deck') FROM dungeon_runs WHERE run_id=NEW.run_id), (SELECT json_group_array(card_id) FROM user_formation_slots WHERE user_id=NEW.user_id))) lineup
    JOIN cards c ON c.card_id=lineup.value;
END;

DROP TRIGGER IF EXISTS phase16_log_treasure;
CREATE TRIGGER phase16_log_treasure AFTER INSERT ON dungeon_run_steps
WHEN (NEW.choice='treasure') AND EXISTS (
    SELECT 1 FROM users WHERE user_id=NEW.user_id AND COALESCE(is_bot,0)=0
)
BEGIN
    INSERT OR IGNORE INTO phase16_activity (
        mode,ref_id,user_id,points,fire,water,earth,wind,light,shadow,void,aether,battle_deck_json
    )
    SELECT 'TREASURE',NEW.step_id,NEW.user_id,1,
        COUNT(CASE WHEN c.element='FIRE' THEN 1 END),
        COUNT(CASE WHEN c.element='WATER' THEN 1 END),
        COUNT(CASE WHEN c.element='EARTH' THEN 1 END),
        COUNT(CASE WHEN c.element='WIND' THEN 1 END),
        COUNT(CASE WHEN c.element='LIGHT' THEN 1 END),
        COUNT(CASE WHEN c.element='SHADOW' THEN 1 END),
        COUNT(CASE WHEN c.element='VOID' THEN 1 END),
        COUNT(CASE WHEN c.element='AETHER' THEN 1 END),
        (SELECT json_extract(reward_json,'$.battle_deck') FROM dungeon_runs WHERE run_id=NEW.run_id)
    FROM json_each(COALESCE((SELECT json_extract(reward_json,'$.battle_deck') FROM dungeon_runs WHERE run_id=NEW.run_id), (SELECT json_group_array(card_id) FROM user_formation_slots WHERE user_id=NEW.user_id))) lineup
    JOIN cards c ON c.card_id=lineup.value;
END;

DROP TRIGGER IF EXISTS phase16_log_tower;
CREATE TRIGGER phase16_log_tower AFTER INSERT ON phase15_tower_clears
WHEN (1) AND EXISTS (
    SELECT 1 FROM users WHERE user_id=NEW.user_id AND COALESCE(is_bot,0)=0
)
BEGIN
    INSERT OR IGNORE INTO phase16_activity (
        mode,ref_id,user_id,points,fire,water,earth,wind,light,shadow,void,aether,battle_deck_json
    )
    SELECT 'TOWER',NEW.clear_id,NEW.user_id,1,
        COUNT(CASE WHEN c.element='FIRE' THEN 1 END),
        COUNT(CASE WHEN c.element='WATER' THEN 1 END),
        COUNT(CASE WHEN c.element='EARTH' THEN 1 END),
        COUNT(CASE WHEN c.element='WIND' THEN 1 END),
        COUNT(CASE WHEN c.element='LIGHT' THEN 1 END),
        COUNT(CASE WHEN c.element='SHADOW' THEN 1 END),
        COUNT(CASE WHEN c.element='VOID' THEN 1 END),
        COUNT(CASE WHEN c.element='AETHER' THEN 1 END),
        NEW.battle_deck_json
    FROM json_each(COALESCE(NEW.battle_deck_json, (SELECT json_group_array(card_id) FROM user_formation_slots WHERE user_id=NEW.user_id))) lineup
    JOIN cards c ON c.card_id=lineup.value;
END;

DROP TRIGGER IF EXISTS phase16_log_pvp;
CREATE TRIGGER phase16_log_pvp AFTER INSERT ON pvp_match_moves
WHEN (NEW.turn_no=1) AND EXISTS (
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

DROP TRIGGER IF EXISTS phase16_mastery_on_activity;
CREATE TRIGGER phase16_mastery_on_activity AFTER INSERT ON phase16_activity
WHEN NEW.mode IN ('ADVENTURE','RAID','DUNGEON','TOWER','PVP')
BEGIN
    INSERT INTO phase16_mastery (user_id,card_id,uses)
    SELECT NEW.user_id,c.card_id,1
    FROM json_each(COALESCE(NEW.battle_deck_json, (SELECT json_group_array(card_id) FROM user_formation_slots WHERE user_id=NEW.user_id))) lineup
    JOIN cards c ON c.card_id=lineup.value
    WHERE c.is_active=1 AND EXISTS (
        SELECT 1 FROM card_instances ci
        WHERE ci.card_id=c.card_id AND ci.owner_user_id=NEW.user_id AND ci.status='AVAILABLE'
        AND NOT EXISTS (SELECT 1 FROM card_consumptions cc WHERE cc.instance_id=ci.instance_id)
    )
    ON CONFLICT (user_id,card_id) DO UPDATE SET uses=uses+1,updated_at=CURRENT_TIMESTAMP;
END;
