import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CURRICULUM_CATALOG,
  advanceMistakeReviewStage,
  build30DayHeatmap,
  buildAssignmentAiReviewHeuristic,
  buildDeterministicMiniQuiz,
  buildPrintableScheduleHtml,
  buildSmartBoostFromAcademicState,
  buildSpacedReviewBlockDraft,
  buildStudentWeeklyProgressReportHtml,
  buildTrialExamRecord,
  buildWeeklyProgressReportHtml,
  calculateSubjectNet,
  computeCurriculumProgress,
  computeExamTrendAndTarget,
  computeParentWeeklyMetrics,
  computeStudentWeeklyReportMetrics,
  computeSyncedRoomRemainingSeconds,
  createMistakeCard,
  escapeHtml,
  getCurriculumCatalogForProfile,
  getUpcomingExamsWithCountdown,
  isMistakeReviewDue,
  isValidYmdDate,
  parseMiniQuizJsonResponse,
  summarizeTrialExams,
  validateTrialExamRows,
} from './academicFeatures.ts';
import { generateWeeklySchedule } from './planner.ts';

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

test('getCurriculumCatalogForProfile returns track-appropriate LGS, EA, and Sayisal topics', () => {
  const lgs = getCurriculumCatalogForProfile('8. Sınıf', 'LGS');
  assert.equal(lgs.trackKey, 'lgs');
  assert.equal(lgs.topics.some((t) => t.sinavGrubu === 'LGS'), true);
  assert.equal(lgs.topics.some((t) => t.sinavGrubu === 'AYT_Sayisal'), false);

  const ea = getCurriculumCatalogForProfile('12. Sınıf', 'YKS (AYT Eşit Ağırlık)');
  assert.equal(ea.trackKey, 'ayt_ea');
  assert.equal(ea.topics.some((t) => t.sinavGrubu === 'AYT_EA'), true);
  assert.equal(ea.topics.some((t) => t.sinavGrubu === 'AYT_Sayisal'), false);

  const say = getCurriculumCatalogForProfile('12. Sınıf', 'YKS (TYT + AYT)');
  assert.equal(say.trackKey, 'ayt_sayisal');
  assert.equal(say.topics.some((t) => t.sinavGrubu === 'AYT_Sayisal'), true);
});

test('computeExamTrendAndTarget computes chronological deltas, subject stats, and target net gap', () => {
  const e1 = buildTrialExamRecord({
    id: 'ex-1',
    sinavAdi: 'Deneme 1',
    sinavTipi: 'TYT',
    tarih: '2026-03-01',
    rows: [
      { dersAdi: 'Türkçe', dogru: 26, yanlis: 4, bos: 10 },
      { dersAdi: 'Matematik', dogru: 18, yanlis: 4, bos: 18 },
    ],
  });
  const e2 = buildTrialExamRecord({
    id: 'ex-2',
    sinavAdi: 'Deneme 2',
    sinavTipi: 'TYT',
    tarih: '2026-03-10',
    rows: [
      { dersAdi: 'Türkçe', dogru: 30, yanlis: 4, bos: 6 },
      { dersAdi: 'Matematik', dogru: 22, yanlis: 4, bos: 14 },
    ],
  });
  const trend = computeExamTrendAndTarget([e2, e1], 65);
  assert.equal(trend.points[0].id, 'ex-1');
  assert.equal(trend.points[1].deltaFromPrev, 8);
  assert.equal(trend.latestTotalNet, 50);
  assert.equal(trend.targetGap, 15);
  assert.equal(trend.subjectStats[0].dersAdi, 'Matematik');
});

test('buildDeterministicMiniQuiz and parseMiniQuizJsonResponse return 3 active-recall questions', () => {
  const q = buildDeterministicMiniQuiz({
    dersAdi: 'Matematik',
    konu: 'Türev',
    notMetni: 'İşaret tablosu hatası',
    hataNedeni: 'dikkat_hatasi',
  });
  assert.equal(q.length, 3);
  assert.equal(q[0].secenekler.length, 4);

  const parsed = parseMiniQuizJsonResponse(
    '```json\n{"questions":[{"soru":"S1","secenekler":["A","B","C"],"dogruIndex":1,"aciklama":"Açık"},{"soru":"S2","secenekler":["X","Y"],"dogruIndex":0,"aciklama":"Tam"}]}\n```',
    { dersAdi: 'Matematik', konu: 'Türev' }
  );
  assert.equal(parsed.usedFallback, false);
  assert.equal(parsed.questions[0].dogruIndex, 1);

  const invalid = parseMiniQuizJsonResponse('not json', { dersAdi: 'Fizik', konu: 'Optik' });
  assert.equal(invalid.usedFallback, true);
  assert.equal(invalid.questions.length, 3);
});

test('buildAssignmentAiReviewHeuristic clusters weak topics and prepares submission draft feedback', () => {
  const result = buildAssignmentAiReviewHeuristic({
    odevId: 77,
    baslik: 'Türev Karma Testi',
    aciklama: 'Ekstremum soruları',
    submissions: [
      {
        cevapId: 1,
        odevId: 77,
        ogrenciUserId: 10,
        ogrenciAdSoyad: 'Ali Yılmaz',
        cevapMetni: 'Türev alırken işaret hatası yaptım ve son 3 soruda sürem yetişmedi.',
        cevapDosyaUrl: null,
        cevapDosyaAdi: null,
        notPuan: null,
        ogretmenGeriBildirimi: null,
        createdAt: '2026-03-10T10:00:00.000Z',
      },
      {
        cevapId: 2,
        odevId: 77,
        ogrenciUserId: 11,
        ogrenciAdSoyad: 'Ayşe Demir',
        cevapMetni: 'Ekstremum noktalarında tablo kurarken eksi işaretini unuttum.',
        cevapDosyaUrl: null,
        cevapDosyaAdi: null,
        notPuan: null,
        ogretmenGeriBildirimi: null,
        createdAt: '2026-03-10T11:00:00.000Z',
      },
    ],
  });

  assert.equal(result.zayifKonular.length >= 1, true);
  assert.equal(result.onerilenGeriBildirimler.length, 2);
});

test('computeParentWeeklyMetrics calculates weekly target completion and attention trend', () => {
  const ref = new Date(2026, 2, 20, 12, 0, 0);
  const metrics = computeParentWeeklyMetrics({
    gunlukHedefDk: 60,
    sessions: [
      {
        gerceklesenSure: 105,
        engellenenUygulamaSayisi: 4,
        baslangicZamani: '2026-03-15T16:00:00',
        bitisZamani: '2026-03-15T17:45:00',
      },
      {
        gerceklesenSure: 105,
        engellenenUygulamaSayisi: 1,
        baslangicZamani: '2026-03-19T16:00:00',
        bitisZamani: '2026-03-19T17:45:00',
      },
    ],
    blocks: [],
    referenceDate: ref,
  });

  assert.equal(metrics.haftalikHedefDk, 420);
  assert.equal(metrics.haftalikHedefTamamlanmaYuzdesi, 50);
  assert.equal(metrics.toplamDikkatUyarisi, 5);
  assert.equal(metrics.dikkatTrendi, 'iyilesiyor');
});

test('generateWeeklySchedule with smartBoost prioritizes weak trial subject and due mistake cards', () => {
  const ref = new Date(2026, 2, 20, 10, 0, 0);
  const dueCard = createMistakeCard({
    id: 'm-due',
    dersAdi: 'Kimya',
    konu: 'Denge',
    hataNedeni: 'bilgi_eksigi',
    notMetni: 'Kp Kc ilişkisi',
    referenceDate: new Date(2026, 2, 16, 10, 0, 0),
  });
  const boost = buildSmartBoostFromAcademicState(
    {
      trialExams: [
        buildTrialExamRecord({
          id: 'e-smart',
          sinavAdi: 'TYT',
          sinavTipi: 'TYT',
          tarih: '2026-03-18',
          rows: [
            { dersAdi: 'Matematik', dogru: 30, yanlis: 0, bos: 10 },
            { dersAdi: 'Kimya', dogru: 1, yanlis: 2, bos: 4 },
          ],
        }),
      ],
      mistakeCards: [dueCard],
      curriculumStatus: {},
      examEvents: [],
    },
    ref
  );

  const blocks = generateWeeklySchedule({
    availability: {
      musaitGunler: [0, 1, 2, 3, 4, 5, 6],
      baslangicSaati: '16:00',
      bitisSaati: '20:00',
      dersler: [
        { dersAdi: 'Matematik', haftalikSaatHedefi: 3, oncelik: 'normal' },
        { dersAdi: 'Kimya', haftalikSaatHedefi: 2, oncelik: 'normal' },
      ],
      dikkatDagiticiSiteler: [],
    },
    gunlukHedefDk: 120,
    oturumSuresiDk: 50,
    molaSuresiDk: 10,
    weekStartDate: ref,
    smartBoost: boost,
  });

  assert.equal(blocks[0].dersAdi, 'Kimya');
  assert.equal(blocks[0].konuNotu.includes('Zayıf deneme dersi'), true);
});

test('isValidYmdDate rejects invalid calendar dates and escapeHtml neutralizes tags', () => {
  assert.equal(isValidYmdDate('2026-05-15'), true);
  assert.equal(isValidYmdDate('2026-02-30'), false);
  assert.equal(isValidYmdDate(''), false);
  assert.equal(isValidYmdDate('15-05-2026'), false);

  const escaped = escapeHtml('<img src=x onerror="alert(1)">\'&');
  assert.equal(escaped.includes('<'), false);
  assert.equal(escaped, '&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&#39;&amp;');
});

test('computeStudentWeeklyReportMetrics and buildStudentWeeklyProgressReportHtml compute metrics and escape HTML', () => {
  const ref = new Date(2026, 11, 10, 12, 0, 0);
  const c1 = createMistakeCard({
    id: 'm-1',
    dersAdi: 'Matematik',
    konu: 'Türev',
    hataNedeni: 'dikkat_hatasi',
    notMetni: 'İşaret',
    referenceDate: new Date(2026, 11, 5, 10, 0, 0),
  });
  const c2 = advanceMistakeReviewStage(c1, new Date(2026, 11, 8, 10, 0, 0));
  const exam1 = buildTrialExamRecord({
    id: 'e1',
    sinavAdi: 'Deneme <1>',
    sinavTipi: 'TYT',
    tarih: '2026-12-01',
    rows: [{ dersAdi: 'Matematik', dogru: 24, yanlis: 4, bos: 12 }],
  });
  const exam2 = buildTrialExamRecord({
    id: 'e2',
    sinavAdi: 'Deneme 2',
    sinavTipi: 'TYT',
    tarih: '2026-12-09',
    rows: [{ dersAdi: 'Matematik', dogru: 28, yanlis: 4, bos: 8 }],
  });
  const metrics = computeStudentWeeklyReportMetrics({
    studentName: 'Deniz <Yılmaz>',
    sinifDuzeyi: '11. Sınıf',
    hedefSinav: 'YKS',
    gunlukHedefDk: 100,
    blocks: [
      {
        blockId: 1,
        userId: 1,
        dersAdi: 'Matematik',
        konuNotu: 'Türev',
        baslangicZamani: '2026-12-10T16:00:00',
        sureDk: 50,
        molaDk: 10,
        durum: 'tamamlandi',
        kaynak: 'kural_motoru',
      },
    ],
    sessions: [
      {
        sessionId: 1,
        userId: 1,
        blockId: 1,
        hedefSureDk: 140,
        gerceklesenSure: 140,
        gerceklesenSaniye: 8400,
        molaVerilenDk: 10,
        engellenenUygulamaSayisi: 0,
        kesintiNedeni: null,
        veliOnayDurumu: 'onay_gerekmiyor',
        baslangicZamani: '2026-12-10T16:00:00',
        bitisZamani: '2026-12-10T18:20:00',
      },
    ],
    academicState: {
      trialExams: [exam1, exam2],
      mistakeCards: [c1, c2],
      curriculumStatus: {},
      examEvents: [],
      hedefNet: 80,
    },
    referenceDate: ref,
  });

  assert.equal(metrics.weeklyFocusMinutes, 140);
  assert.equal(metrics.weeklyTargetMinutes, 700);
  assert.equal(metrics.focusCompletionPct, 20);
  assert.equal(metrics.totalMistakeCards, 2);
  assert.equal(metrics.reviewedMistakeCards, 1);
  assert.equal(metrics.mistakeReviewRatePct, 50);
  assert.equal(metrics.latestExamNet, 27);
  assert.equal(metrics.overallNetChange, 4);

  const html = buildStudentWeeklyProgressReportHtml(metrics);
  assert.equal(html.includes('Deniz &lt;Yılmaz&gt;'), true);
  assert.equal(html.includes('Deneme &lt;1&gt;'), true);
});

test('#20 validateTrialExamRows enforces non-negative counts and per-subject question ceilings', () => {
  assert.deepEqual(
    validateTrialExamRows('TYT', [
      { dersAdi: 'Türkçe', dogru: 30, yanlis: 5, bos: 5 },
      { dersAdi: 'Matematik', dogru: 25, yanlis: 4, bos: 11 },
    ]),
    { ok: true }
  );
  const exceedRes = validateTrialExamRows('TYT', [
    { dersAdi: 'Türkçe', dogru: 35, yanlis: 6, bos: 0 },
  ]);
  assert.equal(exceedRes.ok, false);
  assert.match(exceedRes.error ?? '', /40/);

  const negRes = validateTrialExamRows('LGS', [
    { dersAdi: 'Matematik', dogru: -1, yanlis: 0, bos: 21 },
  ]);
  assert.equal(negRes.ok, false);
});



