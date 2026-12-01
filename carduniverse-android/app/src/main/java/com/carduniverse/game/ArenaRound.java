package com.carduniverse.game;

import org.json.JSONArray;
import org.json.JSONObject;

record ArenaRound(int turn, Move playerMove, Move rivalMove, long playerDamage, long rivalDamage,
                  long playerHp, long rivalHp) {

    enum Move {
        STRIKE("Strike", 0xffffad79),
        GUARD("Guard", 0xff79eadb),
        FOCUS("Focus", 0xffb2a5ff);

        final String label;
        final int color;

        Move(String label, int color) {
            this.label = label;
            this.color = color;
        }

        private static Move from(String value) {
            return switch (value) {
                case "STRIKE" -> STRIKE;
                case "GUARD" -> GUARD;
                case "FOCUS" -> FOCUS;
                default -> null;
            };
        }
    }

    static ArenaRound latest(JSONArray rounds, boolean playerOne, int nextTurn) {
        ArenaRound latest = null;
        if (rounds == null) return null;
        for (int i = 0; i < rounds.length(); i++) {
            ArenaRound round = read(rounds.optJSONObject(i), playerOne);
            if (round != null && round.turn < nextTurn && (latest == null || round.turn > latest.turn)) {
                latest = round;
            }
        }
        return latest;
    }

    static ArenaRound read(JSONObject result, boolean playerOne) {
        if (result == null) return null;
        int turn = result.optInt("turn_no", result.optInt("turn"));
        String own = playerOne ? "player_one_" : "player_two_";
        String other = playerOne ? "player_two_" : "player_one_";
        Move playerMove = Move.from(result.optString(own + "move"));
        Move rivalMove = Move.from(result.optString(other + "move"));
        long dealt = result.optLong(own + "damage", -1);
        long taken = result.optLong(other + "damage", -1);
        long playerHp = result.optLong(own + "hp", -1);
        long rivalHp = result.optLong(other + "hp", -1);
        if (turn < 1 || playerMove == null || rivalMove == null
                || dealt < 0 || taken < 0 || playerHp < 0 || rivalHp < 0) return null;
        return new ArenaRound(turn, playerMove, rivalMove, dealt, taken, playerHp, rivalHp);
    }
}
