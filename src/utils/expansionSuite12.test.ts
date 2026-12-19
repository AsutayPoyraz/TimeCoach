// src/utils/expansionSuite12.test.ts
// 12 yeni özelliğin saf iş mantığı ve güvenlik kontrolleri için birim testleri.

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  READING_PASSAGES,
  buildBatchParentMeetingHtml,
  buildMistakeTrendSeries,
  buildSafeQrInviteText,
  calculateObpPlacementScore,
  computeBuddyProgress,
  computeReadingSpeedStats,
  computeSchoolGradesSummary,
  computeWeekendBalance,
  correlateSchoolVsTrialExams,
  countWordsTr,
  normalizeConceptMap,
  parseExamResultCardText,
  summarizeConfidencePolls,
} from './expansionSuite12.ts';
import type { MistakeCard, TrialExamRecord } from '../types/timecoach.ts';

test('#1 calculateObpPlacementScore handles normal, broken OBP, and LGS', () => {
  const normal = calculateObpPlacementScore({
    examType: 'TYT',
    currentNet: 80,
    diplomaScore: 90,
    targetScore: 450,
  });
  assert.equal(normal.obpPoints, 54);
  assert.ok(normal.placementScore > normal.rawScore);

  const broken = calculateObpPlacementScore({
    examType: 'TYT',
    currentNet: 80,
    diplomaScore: 90,
    targetScore: 450,
    brokenObp: true,
  });
  assert.equal(broken.obpPoints, 27);

  const lgs = calculateObpPlacementScore({
    examType: 'LGS',
    currentNet: 70,
    diplomaScore: 95,
    targetScore: 460,
  });
  assert.equal(lgs.obpPoints, 0);
});

test('#2 computeSchoolGradesSummary calculates averages and OBP contribution', () => {
  const summary = computeSchoolGradesSummary([
    { id: '1', dersAdi: 'Matematik', written1: 80, written2: 90, oral: 100, project: null, updatedAt: '' },
    { id: '2', dersAdi: 'Fizik', written1: 60, written2: 70, oral: 80, project: 70, updatedAt: '' },
  ]);
  assert.equal(summary.rows[0].average, 90);
  assert.equal(summary.rows[1].average, 70);
  assert.equal(summary.overallAverage, 80);
  assert.equal(summary.estimatedObpContribution, 48);
  assert.equal(summary.strongestSubject, 'Matematik');
  assert.equal(summary.needsFocusSubject, 'Fizik');
});

test('#3 parseExamResultCardText parses Turkish result card lines safely', () => {
  const rows = parseExamResultCardText(
    'Türkçe D: 32 Y: 5 B: 3\nMatematik 28 6 6\nFizik 5D 1Y 1B\nGeçersiz satır 999'
  );
  assert.equal(rows.length, 3);
  assert.deepEqual(rows[0], { dersAdi: 'Türkçe', dogru: 32, yanlis: 5, bos: 3 });
  assert.deepEqual(rows[1], { dersAdi: 'Matematik', dogru: 28, yanlis: 6, bos: 6 });
  assert.deepEqual(rows[2], { dersAdi: 'Fizik', dogru: 5, yanlis: 1, bos: 1 });
});

test('#4 computeReadingSpeedStats calculates WPM and accuracy', () => {
  assert.ok(countWordsTr(READING_PASSAGES[0].text) > 30);
  const stats = computeReadingSpeedStats([
    { id: '2', passageId: 'rp-2', passageTitle: 'T2', wordCount: 60, elapsedSeconds: 18, wpm: 200, comprehensionCorrect: true, dateKey: '2026-12-19' },
    { id: '1', passageId: 'rp-1', passageTitle: 'T1', wordCount: 60, elapsedSeconds: 24, wpm: 150, comprehensionCorrect: false, dateKey: '2026-12-18' },
  ]);
  assert.equal(stats.avgWpm, 175);
  assert.equal(stats.bestWpm, 200);
  assert.equal(stats.accuracyPct, 50);
  assert.equal(stats.trendDeltaWpm, 50);
});

test('#5 normalizeConceptMap strips invalid and duplicate edges', () => {
  const normalized = normalizeConceptMap({
    id: 'cm-1',
    dersAdi: 'Biyoloji',
    title: 'Hücre',
    nodes: [
      { id: 'a', label: 'Mitokondri', x: 20, y: 20 },
      { id: 'b', label: 'ATP', x: 80, y: 50 },
    ],
    edges: [
      { id: 'e1', fromId: 'a', toId: 'b', label: 'üretir' },
      { id: 'e2', fromId: 'b', toId: 'a', label: 'dup' },
      { id: 'e3', fromId: 'a', toId: 'missing' },
      { id: 'e4', fromId: 'a', toId: 'a' },
    ],
    updatedAt: '',
  });
  assert.equal(normalized.edges.length, 1);
  assert.equal(normalized.edges[0].label, 'üretir');
});

test('#6 & #7 buddy progress and weekend balance work cleanly', () => {
  const buddy = computeBuddyProgress({
    partnerName: 'Ece',
    inviteCode: 'BDY123',
    dateKey: '2026-12-19',
    myGoalBlocks: 4,
    myCompletedBlocks: 4,
    myCheckedIn: true,
    partnerGoalBlocks: 4,
    partnerCompletedBlocks: 4,
    partnerCheckedIn: true,
    streakDays: 3,
  });
  assert.equal(buddy.mutualComplete, true);
  assert.equal(buddy.myPct, 100);

  const weekend = computeWeekendBalance({
    restHours: 6,
    hobbyHours: 4,
    recoveryHours: 4,
    sleepStart: '23:30',
    wakeTime: '08:00',
    note: '',
  });
  assert.equal(weekend.sleepDurationHours, 8.5);
  assert.equal(weekend.balanceLabel, 'Dengeli');
});

test('#8 correlateSchoolVsTrialExams detects school stronger vs aligned', () => {
  const exams: TrialExamRecord[] = [
    {
      id: 'ex-1',
      sinavAdi: 'TYT 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-10',
      dersSonuclari: [],
      toplamNet: 60, // %50
      createdAt: '2026-12-10T10:00:00Z',
    },
  ];
  const res = correlateSchoolVsTrialExams({ schoolAverage: 88, exams });
  assert.equal(res.status, 'school_stronger');
});

test('#9 buildBatchParentMeetingHtml escapes untrusted names', () => {
  const html = buildBatchParentMeetingHtml({
    className: '11-A <script>x</script>',
    students: [
      {
        adSoyad: 'Ali <b>Veli</b>',
        grupAdi: '11-A',
        focusMinutes: 180,
        completedAssignments: 3,
        totalAssignments: 4,
        strengths: ['İstikrarlı'],
        actionPlan: 'Haftalık tekrar',
      },
    ],
  });
  assert.equal(html.includes('<script>x</script>'), false);
  assert.equal(html.includes('&lt;script&gt;x&lt;/script&gt;'), true);
  assert.equal(html.includes('Ali &lt;b&gt;Veli&lt;/b&gt;'), true);
});

test('#10, #11, #12 polls, QR text, and mistake leak trend', () => {
  const pollRes = summarizeConfidencePolls([
    { id: 'p1', dersAdi: 'Fizik', konu: 'Optik', votes: [1, 2, 2, 3], createdAt: '' },
    { id: 'p2', dersAdi: 'Matematik', konu: 'Fonksiyon', votes: [4, 5, 5], createdAt: '' },
  ]);
  assert.equal(pollRes.remedialTopics.length, 1);
  assert.equal(pollRes.remedialTopics[0].konu, 'Optik');

  assert.equal(buildSafeQrInviteText('class', 'SNF-123!<script>'), 'timecoach://class-join?code=SNF-123script');
  assert.equal(buildSafeQrInviteText('parent', 'VELI_99'), 'timecoach://parent-link?code=VELI_99');

  const cards: MistakeCard[] = [
    { id: '1', dersAdi: 'Matematik', konu: 'A', hataNedeni: 'dikkat_hatasi', notMetni: '', stage: 1, nextReviewDate: '', createdAt: '2026-11-05T10:00:00Z' },
    { id: '2', dersAdi: 'Matematik', konu: 'B', hataNedeni: 'dikkat_hatasi', notMetni: '', stage: 1, nextReviewDate: '', createdAt: '2026-11-12T10:00:00Z' },
    { id: '3', dersAdi: 'Matematik', konu: 'C', hataNedeni: 'bilgi_eksigi', notMetni: '', stage: 1, nextReviewDate: '', createdAt: '2026-12-03T10:00:00Z' },
  ];
  const trend = buildMistakeTrendSeries(cards, 'Matematik');
  assert.equal(trend.points.length, 2);
  assert.equal(trend.dominantReason, 'dikkat_hatasi');
  assert.equal(trend.totalCards, 3);
});
