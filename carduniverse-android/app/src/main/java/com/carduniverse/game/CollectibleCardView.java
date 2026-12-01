package com.carduniverse.game;

import android.content.Context;
import android.graphics.drawable.GradientDrawable;
import android.view.Gravity;
import android.view.MotionEvent;
import android.view.View;
import android.view.ViewConfiguration;
import android.widget.FrameLayout;
import android.widget.ImageView;

final class CollectibleCardView extends FrameLayout {
    private final FrameLayout plate;
    private final FrameLayout front;
    private final View back;
    private final View sheen;
    private final float density;
    private final boolean interactive;
    private final int touchSlop;
    private float angle;
    private float startAngle;
    private float startX;
    private boolean dragged;

    CollectibleCardView(Context context, boolean interactive) {
        super(context);
        this.interactive = interactive;
        density = getResources().getDisplayMetrics().density;
        touchSlop = ViewConfiguration.get(context).getScaledTouchSlop();
        setClipChildren(false);
        plate = new FrameLayout(context);
        plate.setCameraDistance(820 * density);
        addView(plate, new FrameLayout.LayoutParams(1, 1, Gravity.CENTER));

        back = makeBack();
        plate.addView(back, new FrameLayout.LayoutParams(-1, -1));
        front = new FrameLayout(context);
        plate.addView(front, new FrameLayout.LayoutParams(-1, -1));
        sheen = new View(context);
        GradientDrawable reflection = new GradientDrawable(GradientDrawable.Orientation.TL_BR,
                new int[]{0x00ffe1a3, 0x99ffe1a3, 0x00ffe1a3});
        reflection.setCornerRadius(dp(9));
        sheen.setBackground(reflection);
        sheen.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        plate.addView(sheen, new FrameLayout.LayoutParams(-1, -1));

        if (interactive) {
            setClickable(true);
            setFocusable(true);
        } else {
            setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO_HIDE_DESCENDANTS);
        }
        setAngle(180);
    }

    private View makeBack() {
        FrameLayout face = new FrameLayout(getContext());
        face.setBackground(metallicFrame(0xff0d1924, 0xff242333, 0xffad8d56, 9));
        face.setPadding(dp(6), dp(6), dp(6), dp(6));

        FrameLayout inset = new FrameLayout(getContext());
        inset.setBackground(metallicFrame(0xff252b44, 0xff080e19, 0xff5e553e, 6));
        face.addView(inset, new FrameLayout.LayoutParams(-1, -1));
        ImageView crest = new ImageView(getContext());
        crest.setImageResource(R.drawable.firstlight_mark);
        crest.setScaleType(ImageView.ScaleType.FIT_CENTER);
        crest.setPadding(dp(10), dp(15), dp(10), dp(15));
        crest.setImportantForAccessibility(IMPORTANT_FOR_ACCESSIBILITY_NO);
        inset.addView(crest, new FrameLayout.LayoutParams(-1, -1));
        return face;
    }

    private GradientDrawable metallicFrame(int start, int end, int rim, int corner) {
        GradientDrawable shape = new GradientDrawable(GradientDrawable.Orientation.TL_BR, new int[]{start, end});
        shape.setCornerRadius(dp(corner));
        shape.setStroke(dp(1), rim);
        return shape;
    }

    void setFront(View face) {
        front.removeAllViews();
        front.addView(face, new FrameLayout.LayoutParams(-1, -1));
    }

    void setAngle(float degrees) {
        angle = ((degrees % 360f) + 360f) % 360f;
        boolean reverse = angle >= 90 && angle < 270;
        boolean changed = back.getVisibility() != (reverse ? VISIBLE : INVISIBLE);
        back.setVisibility(reverse ? VISIBLE : INVISIBLE);
        front.setVisibility(reverse ? INVISIBLE : VISIBLE);
        float facing = reverse ? angle - 180f : angle > 180f ? angle - 360f : angle;
        plate.setRotationY(facing);
        plate.setAlpha(.85f + .15f * Math.abs((float) Math.cos(Math.toRadians(facing))));
        sheen.setAlpha(.35f * Math.abs((float) Math.sin(Math.toRadians(facing))));
        if (interactive && (changed || getContentDescription() == null)) {
            setContentDescription(reverse ? "Card back. Activate to turn the card." : "Card front. Activate to turn the card.");
        }
    }

    void flip() {
        setAngle(angle + 180);
    }

    private int dp(int size) {
        return Math.round(size * density);
    }

    @Override protected void onMeasure(int widthSpec, int heightSpec) {
        int width = Math.max(1, MeasureSpec.getSize(widthSpec) - dp(22));
        int height = Math.max(1, MeasureSpec.getSize(heightSpec) - dp(18));
        FrameLayout.LayoutParams size = (FrameLayout.LayoutParams) plate.getLayoutParams();
        size.height = Math.min(dp(268), Math.min(height, Math.round(width * 1.43f)));
        size.width = Math.max(1, Math.round(size.height / 1.43f));
        super.onMeasure(widthSpec, heightSpec);
    }

    @Override public boolean onTouchEvent(MotionEvent event) {
        if (!interactive) return super.onTouchEvent(event);
        switch (event.getActionMasked()) {
            case MotionEvent.ACTION_DOWN:
                startX = event.getX();
                startAngle = angle;
                dragged = false;
                return true;
            case MotionEvent.ACTION_MOVE:
                float delta = event.getX() - startX;
                dragged |= Math.abs(delta) > touchSlop;
                if (dragged) setAngle(startAngle + delta / density * 1.35f);
                return true;
            case MotionEvent.ACTION_UP:
                if (!dragged) performClick();
                return true;
            case MotionEvent.ACTION_CANCEL:
                return true;
            default:
                return super.onTouchEvent(event);
        }
    }

    @Override public boolean performClick() {
        super.performClick();
        flip();
        return true;
    }
}
