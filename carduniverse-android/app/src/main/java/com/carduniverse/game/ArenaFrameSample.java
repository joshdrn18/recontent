package com.carduniverse.game;

final class ArenaFrameSample {
    static final long DURATION_MS = 6_000;
    private final long loadStarted;
    private boolean hasFrame;
    private long firstFrame;
    private long lastFrame;
    private long lastBuffer;
    private long longestGap;
    private int intervals;

    ArenaFrameSample(long loadStarted) {
        this.loadStarted = loadStarted;
    }

    boolean hasFrame() {
        return hasFrame;
    }

    boolean record(long bufferTimestamp, long now) {
        if (now - loadStarted < 0 || (hasFrame && (bufferTimestamp == lastBuffer || now - lastFrame <= 0))) return false;
        lastBuffer = bufferTimestamp;
        if (!hasFrame) {
            hasFrame = true;
            firstFrame = now;
            lastFrame = now;
            return true;
        }
        longestGap = Math.max(longestGap, now - lastFrame);
        lastFrame = now;
        intervals++;
        return false;
    }

    long loadMillis() {
        return Math.round((firstFrame - loadStarted) / 1_000_000d);
    }

    Result finish(long now) {
        if (intervals == 0 || now - lastFrame < 0) return null;
        return new Result(loadMillis(), intervals * 1_000_000_000d / (now - firstFrame),
                Math.max(longestGap, now - lastFrame) / 1_000_000d);
    }

    static final class Result {
        final long loadMillis;
        final double framesPerSecond;
        final double longestGapMillis;

        Result(long loadMillis, double framesPerSecond, double longestGapMillis) {
            this.loadMillis = loadMillis;
            this.framesPerSecond = framesPerSecond;
            this.longestGapMillis = longestGapMillis;
        }
    }
}
