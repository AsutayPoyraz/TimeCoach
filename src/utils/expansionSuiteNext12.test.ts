import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_EXAM_PREP_CHECKLIST,
  buildBalancedStudyGroups,
  buildPersonalTrapChecklist,
  buildPrescriptionSchedule,
  buildPrintableWallPlanHtml,
  classifyPreferenceOption,
  compareExamPacing,
  computeChecklistProgress,
  computeHabitChainStats,
  computeRubricScore,
  findMissingPrerequisites,
  formatRubricFeedbackText,
  summarizeOfflineSyncStatus,
  summarizePreferenceList,
  summarizeTermReflections,
  toggleHabitDate,
} from './expansionSuiteNext12';

test('#1 preference classifier groups hayal / hedef / guvenli and warns without safe pick', () => {
  assert.equal(classifyPreferenceOption(420, 440).tier, 'hayal');
  assert.equal(classifyPreferenceOption(420, 425).tier, 'hedef');
  assert.equal(classifyPreferenceOption(420, 405).tier, 'guvenli');

  const summary = summarizePreferenceList(420, [
    { id: '1', kurumAdi: 'A', programAdi: 'Bilgisayar', sehir: 'İstanbul', tabanPuan: 450, kontenjan: 60 },
    { id: '2', kurumAdi: 'B', programAdi: 'Endüstri', sehir: 'Ankara', tabanPuan: 425, kontenjan: 50 },
  ]);
  assert.equal(summary.counts.guvenli, 0);
  assert.ok(summary.warning?.includes('güvenli'));
});

test('#2 printable wall plan escapes user HTML and groups blocks by weekday', () => {
  const html = buildPrintableWallPlanHtml({
    studentName: '<script>alert(1)</script>',
    targetExam: 'TYT',
    blocks: [
      {
        blockId: 1,
        userId: 1,
        dersAdi: 'Matematik',
        konuNotu: '<b>Türev</b>',
        baslangicZamani: '2026-12-21T16:30:00',
        sureDk: 45,
        molaDk: 10,
        durum: 'bekliyor',
        kaynak: 'kural_motoru',
      },
    ],
  });
  assert.ok(!html.includes('<script>alert(1)</script>'));
  assert.ok(html.includes('&lt;script&gt;'));
  assert.ok(html.includes('Matematik'));
  assert.ok(html.includes('16:30'));
});

test('#3 prerequisite lookup identifies completed vs missing foundation topics', () => {
  const list = findMissingPrerequisites('mat-integral', {
    'ayt-matematik-fonksiyonlar': 'tamamlandi',
    'ayt-matematik-turev': 'calisiliyor',
  });
  const fn = list.find((p) => p.konu === 'Fonksiyonlar');
  const deriv = list.find((p) => p.konu === 'Türev');
  assert.equal(fn?.isCompleted, true);
  assert.equal(deriv?.isCompleted, false);
});

test('#4 personal trap checklist detects keywords and error reasons', () => {
  const items = buildPersonalTrapChecklist([
    {
      id: 'm1',
      dersAdi: 'Türkçe',
      konu: 'Paragraf',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'Soru kökü değildir diye soruyormuş, altı çizili ifadeyi kaçırdım.',
      stage: 0,
      nextReviewDate: '2026-12-22',
      createdAt: new Date().toISOString(),
    },
  ]);
  assert.ok(items.some((i) => i.id === 'negative-root'));
  assert.ok(items.some((i) => i.id === 'reason-dikkat'));
});

test('#5 daily habit chain toggles dates and respects freeze days without breaking streak', () => {
  const base = {
    id: 'h1',
    label: 'Paragraf',
    targetText: '15 soru',
    completedDates: ['2026-12-17', '2026-12-19'],
    freezeDates: ['2026-12-18'],
  };
  const stats = computeHabitChainStats(base, '2026-12-19');
  assert.equal(stats.streakDays, 2);
  assert.equal(stats.doneToday, true);
  assert.equal(stats.last7Count, 2);

  const toggled = toggleHabitDate(base, '2026-12-19');
  assert.equal(toggled.completedDates.includes('2026-12-19'), false);
});

test('#6 and #7 checklist progress and term reflection summaries', () => {
  const prog = computeChecklistProgress(
    DEFAULT_EXAM_PREP_CHECKLIST.map((i, idx) => ({ ...i, done: idx < 3 }))
  );
  assert.equal(prog.pct, 50);

  const ref = summarizeTermReflections([
    {
      id: 't1',
      donemAdi: '1. Dönem',
      iyiGiden: 'Düzenli paragraf',
      zorlanilan: 'Geometri',
      gelecekHedef: 'Haftada 3 geometri bloğu',
      studentSigned: true,
      parentSigned: true,
      updatedAt: '2026-12-19T10:00:00Z',
    },
  ]);
  assert.equal(ref.bothSignedCount, 1);
  assert.equal(ref.latest?.donemAdi, '1. Dönem');
});

test('#8 rubric scoring clamps values and produces clean Turkish feedback text', () => {
  const score = computeRubricScore({ dogruluk: 4, cozumYolu: 3, duzen: 5 });
  assert.equal(score.totalPoints, 11);
  assert.equal(score.score100, 92);
  assert.equal(score.levelLabel, 'Çok İyi');
  assert.ok(formatRubricFeedbackText({ dogruluk: 4, cozumYolu: 3, duzen: 4 }, 'Aferin').includes('Aferin'));
});

test('#9 coaching prescription produces future ISO blocks', () => {
  const schedule = buildPrescriptionSchedule('rx-recovery', '2026-12-19T10:00:00Z');
  assert.equal(schedule.length, 3);
  assert.ok(schedule.every((s) => !Number.isNaN(new Date(s.baslangicZamani).getTime())));
});

test('#10 balanced study group snake draft spreads stronger and developing students evenly', () => {
  const groups = buildBalancedStudyGroups(
    [
      { userId: 1, adSoyad: 'A' },
      { userId: 2, adSoyad: 'B' },
      { userId: 3, adSoyad: 'C' },
      { userId: 4, adSoyad: 'D' },
    ],
    { 1: 400, 2: 300, 3: 200, 4: 100 },
    2
  );
  assert.equal(groups.length, 2);
  // Snake draft: [400, 100] and [300, 200] -> both avg 250!
  assert.equal(groups[0].avgScore, 250);
  assert.equal(groups[1].avgScore, 250);
});

test('#11 offline sync summary hides banner when online and clean', () => {
  assert.equal(summarizeOfflineSyncStatus({ isOnline: true, pendingCount: 0 }).visible, false);
  const offline = summarizeOfflineSyncStatus({ isOnline: false, pendingCount: 3 });
  assert.equal(offline.visible, true);
  assert.equal(offline.canRetry, false);
  const pendingOnline = summarizeOfflineSyncStatus({ isOnline: true, pendingCount: 2 });
  assert.equal(pendingOnline.canRetry, true);
});

test('#12 exam pacing flags over-budget sections and suggests turlama', () => {
  const result = compareExamPacing(
    [
      { dersAdi: 'Türkçe', plannedMin: 40, actualMin: 52 },
      { dersAdi: 'Matematik', plannedMin: 60, actualMin: 58 },
    ],
    135
  );
  assert.equal(result.rows[0].status, 'over');
  assert.equal(result.rows[1].status, 'on_track');
  assert.equal(result.budgetDiff, -35);
});
