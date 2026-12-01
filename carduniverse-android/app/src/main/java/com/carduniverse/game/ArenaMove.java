package com.carduniverse.game;

import org.json.JSONException;
import org.json.JSONObject;

/** The exact action to send again if an Arena request loses its acknowledgement. */
final class ArenaMove {
    final String matchId;
    final int turn;
    final String action;
    final String requestId;

    ArenaMove(String matchId, int turn, String action, String requestId) {
        this.matchId = matchId;
        this.turn = turn;
        this.action = action;
        this.requestId = requestId;
    }

    boolean appliesTo(JSONObject match) {
        if (match == null || !matchId.equals(match.optString("match_id"))
                || turn != match.optInt("current_turn")) return false;
        return match.isNull("myMove") || match.optString("myMove").isEmpty()
                || action.equals(match.optString("myMove"));
    }

    JSONObject toJson() {
        try {
            return new JSONObject().put("matchId", matchId).put("turn", turn)
                    .put("move", action).put("requestId", requestId);
        } catch (JSONException impossible) {
            throw new IllegalStateException(impossible);
        }
    }

    static ArenaMove restore(String saved) {
        if (saved == null) return null;
        try {
            JSONObject data = new JSONObject(saved);
            String matchId = data.getString("matchId");
            String action = data.getString("move");
            String id = data.getString("requestId");
            int turn = data.getInt("turn");
            if (matchId.isEmpty() || id.isEmpty() || turn < 1
                    || !("STRIKE".equals(action) || "GUARD".equals(action) || "FOCUS".equals(action))) return null;
            return new ArenaMove(matchId, turn, action, id);
        } catch (JSONException invalid) {
            return null;
        }
    }
}
