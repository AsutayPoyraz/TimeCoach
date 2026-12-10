import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRICULUM_CATALOG,
  advanceMistakeReviewStage,
  build30DayHeatmap,
  buildPrintableScheduleHtml,
  buildSpacedReviewBlockDraft,
  buildTrialExamRecord,
  buildWeeklyProgressReportHtml,
  calculateSubjectNet,
  computeCurriculumProgress,
  computeSyncedRoomRemainingSeconds,
  createMistakeCard,
  getUpcomingExamsWithCountdown,
  isMistakeReviewDue,
  summarizeTrialExams,
} from './academicFeatures.ts';

test('calculateSubjectNet applies 4-wrong rule for TYT/AYT and 3-wrong rule for LGS', () => {
  assert.equal(calculateSubjectNet(28, 4, 'TYT'), 27);
  assert.equal(calculateSubjectNet(30, 6, 'AYT'), 28.5);
  assert.equal(calculateSubjectNet(18, 3, 'LGS'), 17);
});

test('summarizeTrialExams calculates net progression and weakest subject', () => {
  const e1 = buildTrialExamRecord({
    id: '1',
    sinavAdi: 'TYT-1',
    sinavTipi: 'TYT',
    tarih: '2026-03-01',
    rows: [
      { dersAdi: 'Türkçe', dogru: 28, yanlis: 4, bos: 8 },
      { dersAdi: 'Matematik', dogru: 20, yanlis: 4, bos: 16 },
    ],
  });
  const e2 = buildTrialExamRecord({
    id: '2',
    sinavAdi: 'TYT-2',
    sinavTipi: 'TYT',
    tarih: '2026-03-10',
    rows: [
      { dersAdi: 'Türkçe', dogru: 31, yanlis: 4, bos: 5 },
      { dersAdi: 'Matematik', dogru: 23, yanlis: 4, bos: 13 },
    ],
  });

  const summary = summarizeTrialExams([e1, e2]);
  assert.equal(summary.totalExams, 2);
  assert.equal(summary.latestTotalNet, 52);
  assert.equal(summary.previousTotalNet, 46);
  assert.equal(summary.netDelta, 6);
  assert.equal(summary.weakestSubject, 'Matematik');
});

test('MistakeCard follows 3-7-21 day spaced repetition lifecycle', () => {
  const createdAt = new Date(2026, 2, 1, 14, 0, 0);
  const card = createMistakeCard({
    id: 'm1',
    dersAdi: 'Fizik',
    konu: 'Optik',
    hataNedeni: 'dikkat_hatasi',
    notMetni: 'Odak noktası işaretini unuttum',
    referenceDate: createdAt,
  });
  assert.equal(card.stage, 0);
  assert.equal(card.nextReviewDate, '2026-03-04');
  assert.equal(isMistakeReviewDue(card, new Date(2026, 2, 3)), false);
  assert.equal(isMistakeReviewDue(card, new Date(2026, 2, 4)), true);

  const stage1 = advanceMistakeReviewStage(card, new Date(2026, 2, 4));
  assert.equal(stage1.stage, 1);
  assert.equal(stage1.nextReviewDate, '2026-03-11');

  const stage2 = advanceMistakeReviewStage(stage1, new Date(2026, 2, 11));
  assert.equal(stage2.stage, 2);
  assert.equal(stage2.nextReviewDate, '2026-04-01');

  const stage3 = advanceMistakeReviewStage(stage2, new Date(2026, 3, 1));
  assert.equal(stage3.stage, 3);
  assert.equal(isMistakeReviewDue(stage3, new Date(2026, 3, 5)), false);

  const draft = buildSpacedReviewBlockDraft(card, createdAt);
  assert.equal(draft.dersAdi, 'Fizik');
  assert.equal(draft.sureDk, 25);
});

test('computeCurriculumProgress calculates completion percentage accurately', () => {
  const progress = computeCurriculumProgress(CURRICULUM_CATALOG.slice(0, 4), {
    [CURRICULUM_CATALOG[0].id]: 'tamamlandi',
    [CURRICULUM_CATALOG[1].id]: 'tamamlandi',
    [CURRICULUM_CATALOG[2].id]: 'tekrar_gerekli',
  });
  assert.equal(progress.totalTopics, 4);
  assert.equal(progress.completedCount, 2);
  assert.equal(progress.reviewNeededCount, 1);
  assert.equal(progress.completionPct, 50);
});

test('getUpcomingExamsWithCountdown detects exam week within 7 days', () => {
  const ref = new Date(2026, 2, 10, 12, 0, 0);
  const res = getUpcomingExamsWithCountdown(
    [
      {
        id: 'yazili-1',
        baslik: 'Kimya Yazılısı',
        dersAdi: 'Kimya',
        tarih: '2026-03-15',
        tur: 'okul_yazilisi',
      },
    ],
    'YKS (TYT + AYT)',
    ref
  );
  assert.equal(res.isExamWeekActive, true);
  assert.equal(res.items[0].baslik, 'Kimya Yazılısı');
  assert.equal(res.items[0].daysLeft, 5);
});

test('build30DayHeatmap computes 30 rolling days and streak', () => {
  const ref = new Date(2026, 2, 20, 12, 0, 0);
  const res = build30DayHeatmap(
    [
      {
        gerceklesenSure: 50,
        baslangicZamani: '2026-03-20T15:00:00',
        bitisZamani: '2026-03-20T15:50:00',
      },
      {
        gerceklesenSure: 80,
        baslangicZamani: '2026-03-19T15:00:00',
        bitisZamani: '2026-03-19T16:20:00',
      },
    ],
    [],
    ref
  );
  assert.equal(res.days.length, 30);
  assert.equal(res.activeDaysCount, 2);
  assert.equal(res.currentStreakDays, 2);
  assert.equal(res.totalMinutes30d, 130);
});

test('computeSyncedRoomRemainingSeconds computes running and paused timer cleanly', () => {
  const now = Date.UTC(2026, 2, 20, 12, 0, 0);
  assert.equal(
    computeSyncedRoomRemainingSeconds(
      {
        odaId: 1,
        status: 'running',
        phase: 'odak',
        focusMinutes: 50,
        breakMinutes: 10,
        remainingSecondsOnPause: 3000,
        phaseEndsAt: new Date(now + 125_000).toISOString(),
        startedByName: 'Deniz',
        activeParticipantCount: 4,
        updatedAt: new Date(now).toISOString(),
      },
      now
    ),
    125
  );
});

test('Printable HTML exports escape special characters safely', () => {
  const html = buildPrintableScheduleHtml({
    studentName: '<script>Deniz</script>',
    sinifDuzeyi: '11. Sınıf',
    hedefSinav: 'YKS',
    blocks: [],
  });
  assert.equal(html.includes('<script>Deniz</script>'), false);
  assert.equal(html.includes('&lt;script&gt;Deniz&lt;/script&gt;'), true);

  const report = buildWeeklyProgressReportHtml({
    title: 'Veli Raporu',
    subtitle: 'Özet',
    studentSummary: {
      baglantiId: 1,
      ogrenciUserId: 1,
      adSoyad: 'Deniz',
      sinifDuzeyi: '11. Sınıf',
      hedefSinav: 'YKS',
      gunlukHedefDk: 150,
      toplamOdakDakika: 120,
      tamamlananOturumSayisi: 2,
      kacirilanOturumSayisi: 0,
      bekleyenBlokSayisi: 1,
      haftalikBloklar: [],
    },
  });
  assert.equal(report.includes('Veli Raporu'), true);
});
