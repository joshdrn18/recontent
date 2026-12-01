package com.carduniverse.game;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RadialGradient;
import android.graphics.Shader;
import android.view.View;

import java.util.Locale;

final class SummonAuraView extends View {
    enum Element {
        SEALED(0xff7797c3), FIRE(0xffffa15f), WATER(0xff75dcff), EARTH(0xffb5d891),
        WIND(0xff9ce9ce), LIGHT(0xffffd68d), SHADOW(0xffbc8af0), VOID(0xffdf8bbb),
        AETHER(0xffaaa7f2);

        final int color;

        Element(int color) {
            this.color = color;
        }

        static Element from(String key) {
            return switch (key.toUpperCase(Locale.ROOT)) {
                case "FIRE" -> FIRE;
                case "WATER" -> WATER;
                case "EARTH" -> EARTH;
                case "WIND" -> WIND;
                case "LIGHT" -> LIGHT;
                case "SHADOW" -> SHADOW;
                case "VOID" -> VOID;
                default -> AETHER;
            };
        }
    }

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path line = new Path();
    private Element element = Element.SEALED;
    private RadialGradient ambient;
    private float energy;

    SummonAuraView(Context context) {
        super(context);
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    void setElement(Element value) {
        if (element == value) return;
        element = value;
        updateLight();
        invalidate();
    }

    void setEnergy(float value) {
        energy = value;
        invalidate();
    }

    @Override protected void onSizeChanged(int w, int h, int oldw, int oldh) {
        super.onSizeChanged(w, h, oldw, oldh);
        updateLight();
    }

    private void updateLight() {
        if (getWidth() == 0 || getHeight() == 0) return;
        ambient = new RadialGradient(getWidth() * .51f, getHeight() * .54f, getWidth() * .64f,
                new int[]{withAlpha(element.color, 96), withAlpha(element.color, 19), Color.TRANSPARENT},
                new float[]{0, .67f, 1}, Shader.TileMode.CLAMP);
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (ambient == null) return;
        canvas.drawColor(0xff080e19);
        paint.setShader(ambient);
        paint.setStyle(Paint.Style.FILL);
        canvas.drawRect(0, 0, getWidth(), getHeight(), paint);
        paint.setShader(null);

        float scale = Math.min(getWidth(), getHeight()) * .5f;
        canvas.save();
        canvas.translate(getWidth() * .5f, getHeight() * .5f);
        canvas.scale(scale, scale);
        paint.setStrokeCap(Paint.Cap.ROUND);
        stroke(107, .008f);
        canvas.drawOval(-.93f, .65f, .93f, .94f, paint);
        stroke(56, .006f);
        canvas.drawOval(-1.02f, .60f, 1.02f, .98f, paint);
        canvas.drawArc(-.82f, -.87f, .82f, .79f, 198, 144, false, paint);
        stroke(126, .009f);
        canvas.drawArc(-.91f, -.96f, .91f, .87f, 210, 27, false, paint);
        canvas.drawArc(-.91f, -.96f, .91f, .87f, 303, 27, false, paint);
        drawElement(canvas, -1);
        drawElement(canvas, 1);
        canvas.restore();
    }

    private void drawElement(Canvas canvas, int side) {
        canvas.save();
        canvas.scale(side, 1);
        for (int i = 0; i < 5; i++) {
            float x = .64f + ((i * 3) % 5) * .105f;
            float y = -.61f + i * .27f - energy * .12f;
            float radius = .040f + (i % 3) * .019f + .025f * energy;
            stroke(84 + (int) (88 * energy) + (i % 2) * 17, .011f);
            switch (element) {
                case FIRE -> {
                    line.reset();
                    line.moveTo(x, y + radius * .76f);
                    line.quadTo(x - radius, y, x + radius * .51f, y - radius * 1.54f);
                    line.quadTo(x + radius * .26f, y - radius * .24f, x + radius * .88f, y + radius * .11f);
                    line.quadTo(x + radius * .47f, y + radius, x, y + radius * .76f);
                    paint.setStyle(Paint.Style.FILL);
                    canvas.drawPath(line, paint);
                }
                case WATER -> {
                    canvas.drawCircle(x, y, radius, paint);
                    canvas.drawArc(x - radius * 1.8f, y - radius * .5f, x + radius * 1.8f,
                            y + radius * .60f, 14, 142, false, paint);
                }
                case EARTH -> {
                    line.reset();
                    line.moveTo(x - radius * .9f, y + radius * .65f);
                    line.lineTo(x - radius * .46f, y - radius * 1.09f);
                    line.lineTo(x + radius * .15f, y - radius * 1.5f);
                    line.lineTo(x + radius * .93f, y + radius * .28f);
                    line.close();
                    canvas.drawPath(line, paint);
                }
                case WIND -> canvas.drawArc(x - .16f, y - .09f, x + .17f, y + .10f, 195, 133, false, paint);
                case LIGHT -> {
                    canvas.drawLine(x - radius, y, x + radius, y, paint);
                    canvas.drawLine(x, y - radius * 1.6f, x, y + radius * 1.6f, paint);
                    canvas.drawCircle(x, y, radius * .29f, paint);
                }
                case SHADOW -> canvas.drawArc(x - radius, y - radius, x + radius, y + radius, 35, 258, false, paint);
                case VOID -> {
                    canvas.drawOval(x - radius * 1.52f, y - radius * .54f, x + radius * 1.52f, y + radius * .54f, paint);
                    canvas.drawCircle(x, y, radius * .28f, paint);
                }
                default -> {
                    paint.setStyle(Paint.Style.FILL);
                    canvas.drawCircle(x, y, radius * .34f, paint);
                }
            }
        }
        canvas.restore();
    }

    private void stroke(int opacity, float weight) {
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(weight);
        paint.setColor(withAlpha(element.color, opacity));
    }

    private static int withAlpha(int color, int alpha) {
        return (color & 0x00ffffff) | (alpha << 24);
    }
}
