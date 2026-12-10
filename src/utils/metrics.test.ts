// src/utils/metrics.test.ts
// Aşama 1 (P0) sayaç tutarlılığı ve zaman çizelgesi aritmetiği birim testleri.

import test from 'node:test';
import assert from 'node:assert/strict';
import { createDemoState } from './demoSeed';
import {
  addMinutes,
  computeTeacherStatsFromSessions,
  createDeterministicPilotCompletedSessions,
  summarizeParentBlocks,
} from './metrics';
import { calculateRuleSchedulePreview } from './visionPreview';
import {
  formatDateTime24h,
  formatTime24h,
  formatTimeWithSeconds24h,
  normalizeTime24h,
  TIME_SLOTS_24H_5M,
} from './timeFormat';
import { contrastRatio, WCAG_AAA_BUTTON_PALETTES } from './a11yContrast';

test('parent summary mutually exclusive buckets always equal weeklyBlocks.length', () => {
  // 1) 18:00 referansında (dünkü 2 blok gecikmiş, bugünkü 2 ve yarınki 1 blok bekliyor)
  const refEvening = new Date('2026-12-07T18:00:00');
  const demo = createDemoState(refEvening, 'veli');
  const weeklyBlocks = demo.linkedStudents[0].haftalikBloklar;

  const summary = summarizeParentBlocks({
    blocks: weeklyBlocks,
    sessions: demo.sessions,
    referenceDate: refEvening,
  });

  assert.equal(weeklyBlocks.length, 8);
  assert.equal(
    summary.completed + summary.missedOrDelayed + summary.pending,
    weeklyBlocks.length
  );

  // 2) 19:45 referansında (dünkü 2 blok + bugünkü 16:30 bloğu >3 saat gecikmiş -> 3 + 3 + 2 = 8)
  const refAfterFirstBlock = new Date('2026-12-07T19:45:00');
  const midEveningSummary = summarizeParentBlocks({
    blocks: weeklyBlocks,
    sessions: demo.sessions,
    referenceDate: refAfterFirstBlock,
  });

  assert.equal(midEveningSummary.completed, 3);
  assert.equal(midEveningSummary.missedOrDelayed, 3);
  assert.equal(midEveningSummary.pending, 2);
  assert.equal(
    midEveningSummary.completed + midEveningSummary.missedOrDelayed + midEveningSummary.pending,
    weeklyBlocks.length
  );

  // 3) 21:00 referansında (bugünkü 17:30 bloğu da >3 saat gecikmiş -> 3 + 4 + 1 = 8)
  const refLateNight = new Date('2026-12-07T21:00:00');
  const lateSummary = summarizeParentBlocks({
    blocks: weeklyBlocks,
    sessions: demo.sessions,
    referenceDate: refLateNight,
  });

  assert.equal(lateSummary.completed, 3);
  assert.equal(lateSummary.missedOrDelayed, 4);
  assert.equal(lateSummary.pending, 1);
  assert.equal(
    lateSummary.completed + lateSummary.missedOrDelayed + lateSummary.pending,
    weeklyBlocks.length
  );
});

test('teacher subject bar counts always sum to totalSessions (164)', () => {
  const demo = createDemoState(new Date('2026-12-07T12:00:00'), 'ogretmen');
  const teacherSummary = demo.teacherStats;
  const subjectBars = teacherSummary.dersDagilimi;

  assert.equal(teacherSummary.toplamTamamlananOturum, 164);
  assert.equal(
    subjectBars.reduce((acc, s) => acc + s.tamamlananSayisi, 0),
    teacherSummary.toplamTamamlananOturum
  );

  // Ek dinamik oturum dizisi testi
  const customSessions = createDeterministicPilotCompletedSessions().slice(0, 42);
  const customStats = computeTeacherStatsFromSessions({
    completedSessions: customSessions,
    plannedBlocksBySubject: { Matematik: 40, Fizik: 20 },
    totalStudents: 12,
  });

  assert.equal(customStats.toplamTamamlananOturum, 42);
  assert.equal(
    customStats.dersDagilimi.reduce((acc, s) => acc + s.tamamlananSayisi, 0),
    customStats.toplamTamamlananOturum
  );
});

test('addMinutes and calculateRuleSchedulePreview compute exact 17:30 break and 17:40 next block', () => {
  assert.equal(addMinutes('16:30', 60), '17:30');
  assert.equal(addMinutes('17:30', 10), '17:40');
  assert.equal(addMinutes('23:50', 20), '00:10');

  const preview = calculateRuleSchedulePreview(70, 50);
  assert.equal(preview.block1Dk, 60);
  assert.equal(preview.breakDk, 10);
  assert.equal(preview.items[0].time, '16:30');
  assert.equal(preview.items[0].endTime, '17:30');
  assert.equal(preview.items[1].time, '17:30');
  assert.equal(preview.items[1].endTime, '17:40');
  assert.equal(preview.items[2].time, '17:40');
});

test('24-hour time helpers generate 288 5-min slots and never emit AM/PM', () => {
  assert.equal(TIME_SLOTS_24H_5M.length, 288);
  assert.equal(TIME_SLOTS_24H_5M[0], '00:00');
  assert.equal(TIME_SLOTS_24H_5M[TIME_SLOTS_24H_5M.length - 1], '23:55');

  assert.equal(normalizeTime24h('04:30 PM'), '16:30');
  assert.equal(normalizeTime24h('12:05 AM'), '00:05');
  assert.equal(normalizeTime24h('19:30'), '19:30');

  const sampleDate = new Date('2026-12-07T16:45:09');
  const t24 = formatTime24h(sampleDate);
  const ts24 = formatTimeWithSeconds24h(sampleDate);
  const dt24 = formatDateTime24h(sampleDate);

  for (const formatted of [t24, ts24, dt24]) {
    assert.equal(/\b(AM|PM|ÖÖ|ÖS)\b/i.test(formatted), false);
  }
  assert.match(t24, /16:45/);
  assert.match(ts24, /16:45:09/);
});

test('every interactive button state in WCAG_AAA_BUTTON_PALETTES meets >= 7.0:1 contrast', () => {
  for (const [paletteName, states] of Object.entries(WCAG_AAA_BUTTON_PALETTES)) {
    for (const [stateName, pair] of Object.entries(states)) {
      const ratio = contrastRatio(pair.fg, pair.bg);
      assert.ok(
        ratio >= 7.0,
        `${paletteName}.${stateName} (${pair.fg} on ${pair.bg}) = ${ratio}:1 < 7.0:1`
      );
    }
  }
});
