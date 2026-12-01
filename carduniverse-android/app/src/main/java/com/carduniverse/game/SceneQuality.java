package com.carduniverse.game;

enum SceneQuality {
    HIGH("High", "Full resolution, bloom and shadows.", 1f, 160, true),
    BALANCED("Balanced", "85% render scale, lighter bloom and full shadows.", .85f, 96, true),
    PERFORMANCE("Performance", "70% render scale with bloom and shadows off.", .70f, 0, false);

    final String label;
    final String description;
    final float scale;
    final int bloomResolution;
    final boolean shadows;

    SceneQuality(String label, String description, float scale, int bloomResolution, boolean shadows) {
        this.label = label;
        this.description = description;
        this.scale = scale;
        this.bloomResolution = bloomResolution;
        this.shadows = shadows;
    }

    int renderPixels(int layoutPixels) {
        return Math.max(1, Math.round(layoutPixels * scale));
    }

    static SceneQuality saved(String key) {
        for (SceneQuality quality : values()) {
            if (quality.name().equals(key)) return quality;
        }
        return HIGH;
    }
}
