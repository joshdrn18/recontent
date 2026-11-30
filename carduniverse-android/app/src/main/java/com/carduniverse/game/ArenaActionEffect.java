package com.carduniverse.game;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.view.View;
import android.view.animation.DecelerateInterpolator;

final class ArenaActionEffect extends View {
    private final String action;
    private final int color;
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private ValueAnimator animator;
    private float progress = 1f;

    ArenaActionEffect(Context context, String action, int color) {
        super(context);
        this.action = action;
        this.color = color;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
    }

    void start(boolean reducedMotion) {
        if (reducedMotion) return;
        animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(520);
        animator.setInterpolator(new DecelerateInterpolator());
        animator.addUpdateListener(value -> {
            progress = (Float) value.getAnimatedValue();
            invalidate();
        });
        animator.start();
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        float size = Math.min(getWidth(), getHeight());
        canvas.save();
        canvas.translate(getWidth() * .5f, getHeight() * .5f);
        canvas.scale(size, size);
        paint.setColor(color);
        paint.setStrokeWidth(.012f);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        switch (action) {
            case "STRIKE" -> drawStrike(canvas);
            case "GUARD" -> drawGuard(canvas);
            default -> drawFocus(canvas);
        }
        canvas.restore();
    }

    private void drawStrike(Canvas canvas) {
        canvas.rotate(-32);
        float extent = .12f + .22f * progress;
        paint.setStyle(Paint.Style.FILL);
        for (int i = -1; i <= 1; i++) {
            float lane = i * .051f;
            path.reset();
            path.moveTo(-extent, lane);
            path.quadTo(-extent * .05f, lane - .026f, extent, lane - .027f);
            path.quadTo(extent * .66f, lane + .023f, -extent, lane);
            paint.setAlpha(i == 0 ? 210 : 123);
            canvas.drawPath(path, paint);
        }
        for (int i = 0; i < 9; i++) {
            float direction = i * .77f;
            float radius = .18f + .23f * progress;
            paint.setAlpha(163 - i * 9);
            canvas.drawCircle((float) Math.cos(direction) * radius, (float) Math.sin(direction) * radius,
                    .013f - i * .0006f, paint);
        }
    }

    private void drawGuard(Canvas canvas) {
        float width = .13f + .08f * progress;
        float height = .18f + .10f * progress;
        path.reset();
        path.moveTo(0, -height);
        path.lineTo(width, -height * .62f);
        path.lineTo(width * .84f, height * .35f);
        path.quadTo(width * .62f, height * .72f, 0, height);
        path.quadTo(-width * .62f, height * .72f, -width * .84f, height * .35f);
        path.lineTo(-width, -height * .62f);
        path.close();
        paint.setStyle(Paint.Style.FILL);
        paint.setAlpha(65);
        canvas.drawPath(path, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setAlpha(215);
        canvas.drawPath(path, paint);
        float halo = height * 1.32f;
        paint.setAlpha(122);
        canvas.drawArc(-halo, -halo, halo, halo, -175, 103, false, paint);
        canvas.drawArc(-halo, -halo, halo, halo, 5, 103, false, paint);
    }

    private void drawFocus(Canvas canvas) {
        canvas.rotate(25 * (1 - progress));
        paint.setStyle(Paint.Style.STROKE);
        for (int i = 0; i < 3; i++) {
            float reach = (.14f + i * .087f) * (.65f + .35f * progress);
            path.reset();
            path.moveTo(0, -reach);
            path.lineTo(reach * .77f, 0);
            path.lineTo(0, reach);
            path.lineTo(-reach * .77f, 0);
            path.close();
            paint.setAlpha(220 - i * 55);
            canvas.drawPath(path, paint);
        }
    }

    @Override protected void onDetachedFromWindow() {
        if (animator != null) animator.cancel();
        super.onDetachedFromWindow();
    }
}
