package com.carduniverse.game;

import android.animation.ValueAnimator;
import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.Rect;
import android.graphics.Typeface;
import android.os.Build;
import android.view.View;
import android.view.animation.LinearInterpolator;

final class ArenaActionEffect extends View {
    static final long DURATION_MS = 880;
    private static final float[] SPARK_X = {.93f, .55f, -.22f, -.82f, -.68f, .16f};
    private static final float[] SPARK_Y = {-.24f, -.83f, -.94f, -.49f, .55f, .96f};

    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final Path path = new Path();
    private final float density;
    private ArenaRound round;
    private ValueAnimator animator;
    private View playerCard;
    private View rivalCard;
    private float playerX;
    private float rivalX;
    private float playerY;
    private float rivalY;
    private float progress = 1;
    private String playerHit;
    private String rivalHit;

    ArenaActionEffect(Context context) {
        super(context);
        density = getResources().getDisplayMetrics().density;
        setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTypeface(Typeface.create("sans-serif-condensed", Typeface.BOLD));
        paint.setTextSize(21 * density);
    }

    boolean play(ArenaRound result, Rect playerBounds, Rect rivalBounds, View player, View rival) {
        stop();
        if (!isShown() || getWidth() == 0 || getHeight() == 0
                || (Build.VERSION.SDK_INT >= 26 && !ValueAnimator.areAnimatorsEnabled())) return false;
        round = result;
        playerCard = player;
        rivalCard = rival;
        playerHit = result.rivalDamage() > 0 ? "−" + result.rivalDamage() : null;
        rivalHit = result.playerDamage() > 0 ? "−" + result.playerDamage() : null;
        playerX = playerBounds.exactCenterX();
        rivalX = rivalBounds.exactCenterX();
        playerY = playerBounds.top + playerBounds.height() * .38f;
        rivalY = rivalBounds.top + rivalBounds.height() * .38f;
        float direction = Math.signum(rivalX - playerX);
        animator = ValueAnimator.ofFloat(0f, 1f);
        animator.setDuration(DURATION_MS);
        animator.setInterpolator(new LinearInterpolator());
        animator.addUpdateListener(value -> {
            progress = (Float) value.getAnimatedValue();
            pose(playerCard, round.playerMove(), round.rivalDamage(), direction);
            pose(rivalCard, round.rivalMove(), round.playerDamage(), -direction);
            invalidate();
        });
        animator.start();
        return true;
    }

    private void pose(View card, ArenaRound.Move move, long hits, float direction) {
        if (card == null) return;
        float lunge = move == ArenaRound.Move.STRIKE ? pulse(progress / .52f) : 0;
        float recoil = hits > 0 ? pulse((progress - .43f) / .32f) : 0;
        float lift = move == ArenaRound.Move.FOCUS ? pulse(progress / .62f) : 0;
        card.setTranslationX(density * direction * (7 * lunge - 3 * recoil));
        card.setTranslationY(-density * (3 * lift + 2 * lunge));
        card.setScaleX(1 + .04f * lunge - .025f * recoil);
        card.setScaleY(1 + .04f * lunge - .025f * recoil);
    }

    private static float pulse(float value) {
        float t = Math.max(0f, Math.min(1f, value));
        return 4 * t * (1 - t);
    }

    void stop() {
        if (animator != null) {
            animator.cancel();
            animator = null;
        }
        resetPose(playerCard);
        resetPose(rivalCard);
        playerCard = null;
        rivalCard = null;
        round = null;
        invalidate();
    }

    private static void resetPose(View card) {
        if (card == null) return;
        card.setTranslationX(0);
        card.setTranslationY(0);
        card.setScaleX(1);
        card.setScaleY(1);
    }

    @Override protected void onDraw(Canvas canvas) {
        super.onDraw(canvas);
        if (round == null || progress >= 1f) return;
        drawMove(canvas, round.playerMove(), playerX, playerY, rivalX, rivalY);
        drawMove(canvas, round.rivalMove(), rivalX, rivalY, playerX, playerY);
        drawHit(canvas, playerX, playerY, playerHit, round.playerMove() == ArenaRound.Move.GUARD);
        drawHit(canvas, rivalX, rivalY, rivalHit, round.rivalMove() == ArenaRound.Move.GUARD);
    }

    private void drawMove(Canvas canvas, ArenaRound.Move move, float x, float y, float targetX, float targetY) {
        float weight = pulse(progress / .78f);
        if (weight <= 0) return;
        canvas.save();
        if (move == ArenaRound.Move.STRIKE) {
            float travel = Math.min(1, progress / .48f);
            canvas.translate(x + (targetX - x) * travel, y + (targetY - y) * travel);
            canvas.rotate(targetX > x ? -31 : 31);
            float extent = (12 + 13 * weight) * density;
            path.reset();
            path.moveTo(-extent, 0);
            path.quadTo(-extent * .15f, -extent * .53f, extent, 0);
            path.quadTo(extent * .25f, -extent * .14f, -extent, 0);
            color(move.color, weight * .82f, Paint.Style.FILL);
            canvas.drawPath(path, paint);
            color(0xffffe6c6, weight, Paint.Style.STROKE);
            paint.setStrokeWidth(1.4f * density);
            canvas.drawLine(-extent * .73f, .4f * density, extent * .76f, -1.2f * density, paint);
        } else {
            canvas.translate(x, y);
            float scale = (22 + progress * 9) * density;
            if (move == ArenaRound.Move.GUARD) drawShield(canvas, scale, weight, move.color);
            else drawCharge(canvas, scale, weight, move.color);
        }
        canvas.restore();
    }

    private void drawShield(Canvas canvas, float size, float strength, int tint) {
        path.reset();
        path.moveTo(0, -size);
        path.lineTo(.88f * size, -.61f * size);
        path.lineTo(.74f * size, .24f * size);
        path.quadTo(.55f * size, .82f * size, 0, size);
        path.quadTo(-.55f * size, .82f * size, -.74f * size, .24f * size);
        path.lineTo(-.88f * size, -.61f * size);
        path.close();
        color(tint, strength * .23f, Paint.Style.FILL);
        canvas.drawPath(path, paint);
        color(tint, strength * .91f, Paint.Style.STROKE);
        paint.setStrokeWidth(2.1f * density);
        canvas.drawPath(path, paint);
        paint.setStrokeWidth(.8f * density);
        canvas.drawLine(0, -.65f * size, 0, .61f * size, paint);
        canvas.drawLine(-.5f * size, -.22f * size, .5f * size, -.22f * size, paint);
    }

    private void drawCharge(Canvas canvas, float size, float strength, int tint) {
        canvas.rotate(progress * 35);
        color(tint, strength * .9f, Paint.Style.STROKE);
        paint.setStrokeWidth(1.45f * density);
        for (float reach = size; reach > size * .5f; reach *= .67f) {
            path.reset();
            path.moveTo(0, -reach);
            path.lineTo(reach * .69f, 0);
            path.lineTo(0, reach);
            path.lineTo(-reach * .69f, 0);
            path.close();
            canvas.drawPath(path, paint);
        }
        color(0xfff3e8ff, strength, Paint.Style.FILL);
        canvas.drawCircle(0, 0, size * .16f, paint);
    }

    private void drawHit(Canvas canvas, float x, float y, String number, boolean guarded) {
        if (number == null || progress < .39f) return;
        float step = (progress - .39f) / .61f;
        int tint = guarded ? 0xffa1fff2 : 0xffff956c;
        color(tint, (1 - step) * .8f, Paint.Style.STROKE);
        paint.setStrokeWidth(1.7f * density);
        float radius = (10 + 22 * step) * density;
        for (int i = 0; i < SPARK_X.length; i++) {
            float dx = SPARK_X[i] * radius;
            float dy = SPARK_Y[i] * radius;
            canvas.drawLine(x + dx * .74f, y + dy * .74f, x + dx, y + dy, paint);
        }
        float alpha = Math.min(1, (1 - step) * 2.4f);
        float textY = y - (13 + 18 * step) * density;
        color(0xff10141d, alpha, Paint.Style.STROKE);
        paint.setStrokeWidth(3.8f * density);
        canvas.drawText(number, x, textY, paint);
        color(tint, alpha, Paint.Style.FILL);
        canvas.drawText(number, x, textY, paint);
    }

    private void color(int tint, float alpha, Paint.Style style) {
        paint.setColor(tint);
        paint.setAlpha((int) (255 * alpha));
        paint.setStyle(style);
    }

    @Override protected void onDetachedFromWindow() {
        stop();
        super.onDetachedFromWindow();
    }
}
