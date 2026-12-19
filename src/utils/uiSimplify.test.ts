// src/utils/uiSimplify.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import type { StudyBlock } from '../types/timecoach.ts';
import {
  normalizeExamCategoryTab,
  normalizeReviewCategoryTab,
  pickTodayPrimaryFocusBlock,
  resolveSimpleUiStorageKey,
} from './uiSimplify.ts';

function makeBlock(overrides: Partial<StudyBlock> & { blockId: number; baslangicZamani: string }): StudyBlock {
  return {
    blockId: overrides.blockId,
    userId: 1,
    dersAdi: overrides.dersAdi ?? 'Matematik',
    konuNotu: overrides.konuNotu ?? 'Konu tekrarı',
    baslangicZamani: overrides.baslangicZamani,
    sureDk: overrides.sureDk ?? 45,
    molaDk: overrides.molaDk ?? 10,
    durum: overrides.durum ?? 'bekliyor',
    kaynak: overrides.kaynak ?? 'manuel',
  };
}

test('pickTodayPrimaryFocusBlock prefers today pending block over future day block', () => {
  const now = new Date('2026-12-19T14:00:00');
  const blocks: StudyBlock[] = [
    makeBlock({
      blockId: 1,
      dersAdi: 'Türkçe',
      baslangicZamani: '2026-12-19T10:00:00',
      durum: 'tamamlandi',
    }),
    makeBlock({
      blockId: 2,
      dersAdi: 'Fizik',
      baslangicZamani: '2026-12-19T16:30:00',
      durum: 'bekliyor',
    }),
    makeBlock({
      blockId: 3,
      dersAdi: 'Kimya',
      baslangicZamani: '2026-12-20T18:00:00',
      durum: 'bekliyor',
    }),
  ];

  const picked = pickTodayPrimaryFocusBlock(blocks, now);
  assert.equal(picked.isToday, true);
  assert.equal(picked.block?.blockId, 2);
  assert.equal(picked.pendingCountToday, 1);
  assert.equal(picked.totalPendingCount, 2);
});

test('pickTodayPrimaryFocusBlock falls back to next future pending block when today is empty', () => {
  const now = new Date('2026-12-19T14:00:00');
  const blocks: StudyBlock[] = [
    makeBlock({
      blockId: 10,
      dersAdi: 'Biyoloji',
      baslangicZamani: '2026-12-21T17:00:00',
      durum: 'bekliyor',
    }),
  ];

  const picked = pickTodayPrimaryFocusBlock(blocks, now);
  assert.equal(picked.isToday, false);
  assert.equal(picked.block?.blockId, 10);
  assert.equal(picked.pendingCountToday, 0);
  assert.equal(picked.totalPendingCount, 1);
});

test('category normalizers and storage key helpers handle invalid inputs gracefully', () => {
  assert.equal(normalizeExamCategoryTab('stress'), 'stress');
  assert.equal(normalizeExamCategoryTab('unknown'), 'records');
  assert.equal(normalizeReviewCategoryTab('feynman'), 'feynman');
  assert.equal(normalizeReviewCategoryTab(undefined), 'mistakes');
  assert.equal(resolveSimpleUiStorageKey('u-42'), 'timecoach_simple_ui_mode_v1_u-42');
});
