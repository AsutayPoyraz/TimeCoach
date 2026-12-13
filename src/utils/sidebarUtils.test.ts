import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SIDEBAR_COLLAPSED_STORAGE_KEY,
  computeVerticalNavLensGeometry,
  readSidebarCollapsed,
  writeSidebarCollapsed,
} from './sidebarUtils';

test('readSidebarCollapsed ve writeSidebarCollapsed depolamayı güvenle okur ve yazar', () => {
  const map = new Map<string, string>();
  const mockStorage = {
    getItem: (key: string) => map.get(key) ?? null,
    setItem: (key: string, val: string) => {
      map.set(key, val);
    },
  };

  assert.equal(readSidebarCollapsed(mockStorage), false);
  writeSidebarCollapsed(true, mockStorage);
  assert.equal(map.get(SIDEBAR_COLLAPSED_STORAGE_KEY), '1');
  assert.equal(readSidebarCollapsed(mockStorage), true);

  writeSidebarCollapsed(false, mockStorage);
  assert.equal(map.get(SIDEBAR_COLLAPSED_STORAGE_KEY), '0');
  assert.equal(readSidebarCollapsed(mockStorage), false);
});

test('readSidebarCollapsed/writeSidebarCollapsed hatalı depolamada çökmez', () => {
  const brokenStorage = {
    getItem: () => {
      throw new Error('blocked');
    },
    setItem: () => {
      throw new Error('quota');
    },
  };

  assert.equal(readSidebarCollapsed(brokenStorage), false);
  assert.doesNotThrow(() => writeSidebarCollapsed(true, brokenStorage));
  assert.equal(readSidebarCollapsed(null), false);
});

test('computeVerticalNavLensGeometry dikey gezinme öğeleri arasında sürekli mercek konumu hesaplar', () => {
  const segments = [
    { id: 'planner', left: 12, top: 8, width: 212, height: 42 },
    { id: 'exams', left: 12, top: 54, width: 212, height: 42 },
    { id: 'review', left: 12, top: 100, width: 212, height: 42 },
    { id: 'focus', left: 12, top: 146, width: 212, height: 42 },
  ];

  const geoMid = computeVerticalNavLensGeometry({
    pointer: { x: 96, y: 75 },
    trackWidth: 236,
    trackHeight: 200,
    segments,
    velocityY: 1200,
    fallbackSegmentId: 'planner',
  });

  assert.ok(geoMid);
  assert.equal(geoMid.hoveredId, 'exams');
  assert.equal(geoMid.x, 12);
  assert.equal(geoMid.width, 212);
  assert.ok(geoMid.y >= 50 && geoMid.y <= 58);
  assert.ok(geoMid.scaleY > 1.04);

  // Üst ve alt sınırlardan dışarı taşmaz
  const geoTop = computeVerticalNavLensGeometry({
    pointer: { x: 40, y: -40 },
    trackWidth: 236,
    trackHeight: 200,
    segments,
  });
  assert.ok(geoTop);
  assert.equal(geoTop.hoveredId, 'planner');
  assert.equal(geoTop.y, 8);

  const geoBottom = computeVerticalNavLensGeometry({
    pointer: { x: 40, y: 400 },
    trackWidth: 236,
    trackHeight: 200,
    segments,
  });
  assert.ok(geoBottom);
  assert.equal(geoBottom.hoveredId, 'focus');
  assert.equal(geoBottom.y, 146);
});
