package com.carduniverse.game;

import java.util.EnumMap;
import java.util.Locale;

final class SceneBenchmark {
    private final EnumMap<SceneQuality, EnumMap<FirstlightSceneView.Scene, Reading>> readings =
            new EnumMap<>(SceneQuality.class);

    private record Reading(SceneFrameSample.Result timing, int width, int height, String text) {}

    void record(FirstlightSceneView.Scene scene, SceneQuality quality, SceneFrameSample.Result result,
                int width, int height) {
        String text = String.format(Locale.US, "%.1f FPS · %d ms load · %.1f ms longest gap · %d × %d px",
                result.framesPerSecond, result.loadMillis, result.longestGapMillis, width, height);
        put(scene, quality, new Reading(result, width, height, text));
    }

    void unavailable(FirstlightSceneView.Scene scene, SceneQuality quality, String reason) {
        put(scene, quality, new Reading(null, 0, 0, reason));
    }

    private void put(FirstlightSceneView.Scene scene, SceneQuality quality, Reading reading) {
        readings.computeIfAbsent(quality, key -> new EnumMap<>(FirstlightSceneView.Scene.class)).put(scene, reading);
    }

    SceneQuality recommended() {
        for (SceneQuality quality : SceneQuality.values()) {
            var preset = readings.get(quality);
            if (complete(preset) && preset.values().stream().allMatch(SceneBenchmark::meetsTarget)) return quality;
        }
        return null;
    }

    private static boolean meetsTarget(Reading reading) {
        return Math.round(reading.timing.framesPerSecond) >= 30 && reading.timing.longestGapMillis <= 100;
    }

    private static boolean complete(EnumMap<FirstlightSceneView.Scene, Reading> preset) {
        if (preset == null || preset.size() != FirstlightSceneView.Scene.values().length) return false;
        Reading reference = preset.values().iterator().next();
        return preset.values().stream().allMatch(reading -> reading.timing != null
                && reading.width == reference.width && reading.height == reference.height);
    }

    boolean hasCompleteRun() {
        return readings.values().stream().anyMatch(SceneBenchmark::complete);
    }

    String summary() {
        StringBuilder result = new StringBuilder();
        for (var preset : readings.entrySet()) {
            for (var scene : preset.getValue().entrySet()) {
                if (result.length() > 0) result.append('\n');
                result.append(preset.getKey().label).append(" · ").append(scene.getKey().label)
                        .append(" | ").append(scene.getValue().text);
            }
        }
        return result.toString();
    }
}
