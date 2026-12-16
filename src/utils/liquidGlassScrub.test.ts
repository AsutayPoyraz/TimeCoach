// src/utils/liquidGlassScrub.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clampNumber,
  computeLiquidLensGeometry,
  resolveSegmentAtPoint,
  type ScrubSegmentRect,
} from './liquidGlassScrub';

const THREE_ROLE_SEGMENTS: ScrubSegmentRect[] = [
  { id: 'ogrenci', left: 4, top: 4, width: 140, height: 36 },
  { id: 'veli', left: 148, top: 4, width: 120, height: 36 },
  { id: 'ogretmen', left: 272, top: 4, width: 160, height: 36 },
];

test('clampNumber keeps values bounded and handles inverted bounds safely', () => {
  assert.equal(clampNumber(15, 0, 10), 10);
  assert.equal(clampNumber(-5, 0, 10), 0);
  assert.equal(clampNumber(6, 0, 10), 6);
  assert.equal(clampNumber(Number.NaN, 2, 10), 2);
});

test('resolveSegmentAtPoint picks exact segment and bridges inter-pill gaps smoothly', () => {
  const hit1 = resolveSegmentAtPoint({ x: 50, y: 20 }, THREE_ROLE_SEGMENTS);
  assert.equal(hit1?.id, 'ogrenci');

  // Gap between 'ogrenci' (ends at 144) and 'veli' (starts at 148)
  const hitGap = resolveSegmentAtPoint({ x: 146.5, y: 20 }, THREE_ROLE_SEGMENTS);
  assert.ok(hitGap !== null);

  const hit3 = resolveSegmentAtPoint({ x: 350, y: 22 }, THREE_ROLE_SEGMENTS);
  assert.equal(hit3?.id, 'ogretmen');
});

test('resolveSegmentAtPoint ignores disabled segments and supports wrapped multi-row tracks', () => {
  const wrapped: ScrubSegmentRect[] = [
    { id: 'all', left: 4, top: 4, width: 90, height: 32 },
    { id: 'motivation', left: 98, top: 4, width: 110, height: 32, disabled: true },
    { id: 'focus', left: 4, top: 40, width: 100, height: 32 },
    { id: 'exam', left: 108, top: 40, width: 120, height: 32 },
  ];

  // Point on disabled button falls back to nearest enabled segment
  const hitNearDisabled = resolveSegmentAtPoint({ x: 120, y: 18 }, wrapped);
  assert.equal(hitNearDisabled?.id, 'all');

  // Point on second row picks second-row segment
  const hitRow2 = resolveSegmentAtPoint({ x: 140, y: 56 }, wrapped);
  assert.equal(hitRow2?.id, 'exam');
});

test('computeLiquidLensGeometry tracks pointer smoothly, clamps inside track, and computes velocity stretch', () => {
  const midDrag = computeLiquidLensGeometry({
    pointer: { x: 208, y: 22 },
    trackWidth: 436,
    trackHeight: 44,
    segments: THREE_ROLE_SEGMENTS,
    velocityX: 1800,
  });

  assert.ok(midDrag !== null);
  assert.equal(midDrag.hoveredId, 'veli');
  assert.ok(midDrag.x >= 4 && midDrag.x <= 436 - midDrag.width - 4);
  assert.ok(midDrag.scaleX > 1.05, 'Fast horizontal scrub increases elastic scaleX');
  assert.ok(midDrag.scaleY > 1.03, 'Liquid lens lifts vertically during scrub');
  assert.ok(midDrag.glintPctX >= 8 && midDrag.glintPctX <= 92);

  // Far left pointer clamps cleanly at padding
  const leftEdge = computeLiquidLensGeometry({
    pointer: { x: -40, y: 22 },
    trackWidth: 436,
    trackHeight: 44,
    segments: THREE_ROLE_SEGMENTS,
    velocityX: 0,
  });
  assert.equal(leftEdge?.x, 4);

  // Far right pointer clamps cleanly at right padding
  const rightEdge = computeLiquidLensGeometry({
    pointer: { x: 600, y: 22 },
    trackWidth: 436,
    trackHeight: 44,
    segments: THREE_ROLE_SEGMENTS,
    velocityX: 0,
  });
  assert.ok(rightEdge !== null);
  assert.equal(Math.round(rightEdge.x + rightEdge.width), 432);
});

test('hasExceededScrubDragThreshold and shouldCommitScrubNavigation handle hold and drag cleanly', async () => {
  const {
    SCRUB_DRAG_THRESHOLD_PX,
    hasExceededScrubDragThreshold,
    shouldCommitScrubNavigation,
  } = await import('./liquidGlassScrub');

  assert.equal(hasExceededScrubDragThreshold(2, 2), false);
  assert.equal(hasExceededScrubDragThreshold(0, SCRUB_DRAG_THRESHOLD_PX), true);
  assert.equal(hasExceededScrubDragThreshold(Number.NaN, 10), false);

  assert.equal(
    shouldCommitScrubNavigation({
      didDrag: false,
      didHold: false,
      targetId: 'focus',
      currentId: 'planner',
    }),
    false
  );
  assert.equal(
    shouldCommitScrubNavigation({
      didDrag: false,
      didHold: true,
      targetId: 'focus',
      currentId: 'planner',
    }),
    true
  );
  assert.equal(
    shouldCommitScrubNavigation({
      didDrag: true,
      didHold: false,
      targetId: 'planner',
      currentId: 'planner',
    }),
    false
  );
});
