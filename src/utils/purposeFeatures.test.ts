import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildBiologicalRhythmProfile,
  buildExamCountdownCapsule,
  buildMistakeRootCauseRadar,
  buildMonthlyPortfolioReport,
  buildSilentStudyPairRecommendations,
  computeSoftDayPlan,
  evaluateFeynmanSummaryHeuristic,
} from './purposeFeatures';
import type {
  AcademicToolkitState,
  ClassGroupSummary,
  ExamCalendarEvent,
  FocusSession,
  MistakeCard,
  StudyBlock,
} from '../types/timecoach';
import type { PeerStudentRecord } from './crossRoleSync';

function makeSession(overrides: Partial<FocusSession> & { startIso: string }): FocusSession {
  const { startIso, ...rest } = overrides;
  return {
    sessionId: Math.floor(Math.random() * 10000),
    userId: 1,
    blockId: 1,
    dersAdi: 'Matematik',
    baslangicZamani: startIso,
    bitisZamani: startIso,
    hedefSureDk: overrides.hedefSureDk ?? 50,
    gerceklesenSure: overrides.gerceklesenSure ?? 40,
    gerceklesenSaniye: (overrides.gerceklesenSure ?? 40) * 60,
    engellenenUygulamaSayisi: overrides.engellenenUygulamaSayisi ?? 0,
    kesintiNedeni: overrides.kesintiNedeni ?? null,
    veliOnayDurumu: 'onay_gerekmiyor',
    ...rest,
  };
}

function makeBlock(overrides: Partial<StudyBlock> & { baslangicZamani: string }): StudyBlock {
  return {
    blockId: Math.floor(Math.random() * 10000),
    userId: 1,
    dersAdi: 'Matematik',
    konuNotu: 'Türev',
    sureDk: overrides.sureDk ?? 50,
    molaDk: 10,
    durum: overrides.durum ?? 'bekliyor',
    kaynak: 'manuel',
    ...overrides,
  };
}

test('buildBiologicalRhythmProfile identifies peak vs risk hours and calibrates heavy blocks without overlap', () => {
  const ref = new Date(2026, 4, 10, 9, 0, 0);
  const tomorrow17 = new Date(2026, 4, 11, 17, 0, 0).toISOString();
  const tomorrow22 = new Date(2026, 4, 11, 22, 0, 0).toISOString();
  const tomorrow16 = new Date(2026, 4, 11, 16, 0, 0).toISOString();

  const sessions: FocusSession[] = [
    makeSession({ startIso: new Date(2026, 4, 8, 16, 15, 0).toISOString(), gerceklesenSure: 50, engellenenUygulamaSayisi: 0 }),
    makeSession({ startIso: new Date(2026, 4, 9, 17, 5, 0).toISOString(), gerceklesenSure: 45, engellenenUygulamaSayisi: 0 }),
    makeSession({ startIso: new Date(2026, 4, 9, 22, 10, 0).toISOString(), gerceklesenSure: 15, engellenenUygulamaSayisi: 3, kesintiNedeni: 'Dikkat dağıldı' }),
  ];

  // Tomorrow 16:00 is already occupied by another block, so Math at 22:00 should move to 17:00
  const blocks: StudyBlock[] = [
    makeBlock({ blockId: 101, dersAdi: 'Edebiyat', baslangicZamani: tomorrow16, sureDk: 45 }),
    makeBlock({ blockId: 102, dersAdi: 'Matematik', baslangicZamani: tomorrow22, sureDk: 50 }),
    makeBlock({ blockId: 103, dersAdi: 'Tarih', baslangicZamani: tomorrow17, sureDk: 40, durum: 'tamamlandi' }),
  ];

  // Because blockId 103 is completed (or let's test when 17:00 has a waiting block -> collision avoidance)
  const blocksWithCollision: StudyBlock[] = [
    makeBlock({ blockId: 101, dersAdi: 'Edebiyat', baslangicZamani: tomorrow16, sureDk: 45 }),
    makeBlock({ blockId: 102, dersAdi: 'Matematik', baslangicZamani: tomorrow22, sureDk: 50 }),
  ];

  const profile = buildBiologicalRhythmProfile(sessions, blocksWithCollision, ref);
  assert.equal(profile.unlocked, true);
  assert.ok(profile.peakHours.includes(16));
  assert.ok(profile.peakHours.includes(17));
  assert.ok(profile.riskHours.includes(22));
  assert.equal(profile.recommendedMoves.length, 1);
  assert.equal(profile.recommendedMoves[0].blockId, 102);
  // 16:00 had Edebiyat, so it must pick 17:00 cleanly
  assert.equal(new Date(profile.recommendedMoves[0].toIso).getHours(), 17);
  assert.ok(blocks.length === 3);
});

test('evaluateFeynmanSummaryHeuristic rewards cause connectors and concrete explanations', () => {
  const shortRes = evaluateFeynmanSummaryHeuristic({
    subject: 'Fizik',
    topic: 'Optik',
    summaryText: 'Işık yansır.',
  });
  const richRes = evaluateFeynmanSummaryHeuristic({
    subject: 'Fizik',
    topic: 'Optik',
    summaryText:
      'Işık düzlem aynaya geldiğinde gelme açısı yansıma açısına eşittir çünkü yüzey normali simetri eksenidir ve bu yüzden sanal görüntü oluşur.',
  });

  assert.ok(richRes.clarityScore > shortRes.clarityScore);
  assert.equal(richRes.xpAwarded, 20);
  assert.equal(shortRes.xpAwarded, 15);
  assert.equal(richRes.source, 'heuristic');
});

test('computeSoftDayPlan compresses first 2 today blocks and shifts surplus without collision', () => {
  const ref = new Date(2026, 4, 10, 10, 0, 0);
  const b1 = makeBlock({ blockId: 1, dersAdi: 'Matematik', baslangicZamani: new Date(2026, 4, 10, 14, 0, 0).toISOString(), sureDk: 50 });
  const b2 = makeBlock({ blockId: 2, dersAdi: 'Fizik', baslangicZamani: new Date(2026, 4, 10, 16, 0, 0).toISOString(), sureDk: 40 });
  const b3 = makeBlock({ blockId: 3, dersAdi: 'Türkçe', baslangicZamani: new Date(2026, 4, 10, 18, 0, 0).toISOString(), sureDk: 50 });
  // Tomorrow 16:00 already occupied -> shifted block 3 must pick another hour (e.g. 17:00)
  const tomorrowOccupied = makeBlock({
    blockId: 4,
    dersAdi: 'Kimya',
    baslangicZamani: new Date(2026, 4, 11, 16, 0, 0).toISOString(),
    sureDk: 50,
  });

  const plan = computeSoftDayPlan([b1, b2, b3, tomorrowOccupied], ref);
  assert.equal(plan.affectedCount, 3);
  assert.equal(plan.originalTotalMin, 140);
  assert.equal(plan.updates[0].action, 'compressed');
  assert.equal(plan.updates[0].newDurationMin, 25);
  assert.equal(plan.updates[1].action, 'compressed');
  assert.equal(plan.updates[1].newDurationMin, 20);
  assert.equal(plan.updates[2].action, 'shifted');
  assert.equal(plan.shiftedOutMin, 50);
  assert.notEqual(new Date(plan.updates[2].newStartIso).getHours(), 16);
});

test('buildExamCountdownCapsule detects urgent exam within 48h and ranks subject mistake cards', () => {
  const ref = new Date(2026, 4, 10, 10, 0, 0);
  const exams: ExamCalendarEvent[] = [
    { id: 'ex1', baslik: 'Matematik 2. Yazılı', dersAdi: 'Matematik', tarih: '2026-05-11', tur: 'okul_yazilisi' },
    { id: 'ex2', baslik: 'Fizik Denemesi', dersAdi: 'Fizik', tarih: '2026-05-20', tur: 'deneme' },
  ];
  const cards: MistakeCard[] = [
    {
      id: 'c1',
      dersAdi: 'Fizik',
      konu: 'Elektrik',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'Birim çevrimi',
      zorlukSeviyesi: 'orta',
      createdAt: '2026-05-01T10:00:00.000Z',
      nextReviewDate: '2026-05-10',
      stage: 0,
    },
    {
      id: 'c2',
      dersAdi: 'Matematik',
      konu: 'İntegral',
      hataNedeni: 'bilgi_eksigi',
      notMetni: 'Sınır değişimi',
      zorlukSeviyesi: 'zor',
      createdAt: '2026-05-02T10:00:00.000Z',
      nextReviewDate: '2026-05-10',
      stage: 0,
    },
  ];

  const capsule = buildExamCountdownCapsule(exams, cards, ref);
  assert.ok(capsule);
  assert.equal(capsule.isWithin48Hours, true);
  assert.equal(capsule.exam.id, 'ex1');
  assert.equal(capsule.cards.length, 1);
  assert.equal(capsule.cards[0].id, 'c2');
});

test('buildMonthlyPortfolioReport computes 1M vs 3M focus, consistency, net delta and mastery', () => {
  const ref = new Date(2026, 4, 15, 12, 0, 0);
  const sessions: FocusSession[] = [
    makeSession({ startIso: '2026-05-10T16:00:00.000Z', gerceklesenSure: 60, dersAdi: 'Matematik' }),
    makeSession({ startIso: '2026-03-20T16:00:00.000Z', gerceklesenSure: 90, dersAdi: 'Fizik' }),
  ];
  const blocks: StudyBlock[] = [
    makeBlock({ blockId: 1, baslangicZamani: '2026-05-10T16:00:00.000Z', durum: 'tamamlandi' }),
    makeBlock({ blockId: 2, baslangicZamani: '2026-05-11T16:00:00.000Z', durum: 'bekliyor' }),
  ];
  const academicState: AcademicToolkitState = {
    trialExams: [
      {
        id: 't1',
        sinavAdi: 'TYT-1',
        sinavTipi: 'TYT',
        tarih: '2026-04-20',
        toplamNet: 65,
        dersSonuclari: [],
        createdAt: '2026-04-20T12:00:00.000Z',
      },
      {
        id: 't2',
        sinavAdi: 'TYT-2',
        sinavTipi: 'TYT',
        tarih: '2026-05-12',
        toplamNet: 74,
        dersSonuclari: [],
        createdAt: '2026-05-12T12:00:00.000Z',
      },
    ],
    mistakeCards: [
      {
        id: 'm1',
        dersAdi: 'Matematik',
        konu: 'Fonksiyon',
        hataNedeni: 'yorum_hatasi',
        notMetni: 'Grafik',
        zorlukSeviyesi: 'orta',
        createdAt: '2026-05-01T00:00:00.000Z',
        nextReviewDate: '2026-05-20',
        stage: 3,
        repetitionCount: 3,
      },
      {
        id: 'm2',
        dersAdi: 'Fizik',
        konu: 'Dalga',
        hataNedeni: 'bilgi_eksigi',
        notMetni: 'Frekans',
        zorlukSeviyesi: 'kolay',
        createdAt: '2026-05-01T00:00:00.000Z',
        nextReviewDate: '2026-05-10',
        stage: 0,
      },
    ],
    curriculumStatus: {},
    examEvents: [],
    hedefNet: 85,
  };

  const oneMonth = buildMonthlyPortfolioReport({
    profile: { adSoyad: 'Deniz Yılmaz', hedefSinav: 'YKS Sayısal' },
    blocks,
    sessions,
    academicState,
    rangeMonths: 1,
    referenceDate: ref,
  });
  const threeMonth = buildMonthlyPortfolioReport({
    profile: { adSoyad: 'Deniz Yılmaz', hedefSinav: 'YKS Sayısal' },
    blocks,
    sessions,
    academicState,
    rangeMonths: 3,
    referenceDate: ref,
  });

  assert.equal(oneMonth.totalFocusedMinutes, 60);
  assert.equal(threeMonth.totalFocusedMinutes, 150);
  assert.equal(oneMonth.consistencyPct, 50);
  assert.equal(oneMonth.netDelta, 9);
  assert.equal(oneMonth.mistakeClosurePct, 50);
  assert.equal(oneMonth.topSubject, 'Matematik');
});

test('buildSilentStudyPairRecommendations pairs students struggling in the same subject', () => {
  const groups: ClassGroupSummary[] = [
    {
      grupId: 10,
      grupAdi: '12-A Sayısal',
      davetKodu: 'SAY12A',
      ogretmenUserId: 3,
      ogretmenAdSoyad: 'Selim Demir',
      createdAt: '2026-05-01T00:00:00.000Z',
      uyeSayisi: 2,
      assignments: [],
      uyeler: [
        { userId: 1, adSoyad: 'Deniz Yılmaz', joinedAt: '2026-05-01T00:00:00.000Z' },
        { userId: 2, adSoyad: 'Ece Kaya', joinedAt: '2026-05-01T00:00:00.000Z' },
      ],
    },
  ];
  const emptyState: AcademicToolkitState = {
    trialExams: [],
    mistakeCards: [],
    curriculumStatus: {},
    examEvents: [],
  };
  const peers: Record<number, PeerStudentRecord> = {
    1: {
      userId: 1,
      adSoyad: 'Deniz Yılmaz',
      sinifDuzeyi: '12. Sınıf',
      hedefSinav: 'YKS',
      gunlukHedefDk: 120,
      blocks: [],
      sessions: [],
      academicState: {
        ...emptyState,
        mistakeCards: [
          {
            id: 'a',
            dersAdi: 'Matematik',
            konu: 'Limit',
            hataNedeni: 'bilgi_eksigi',
            notMetni: 'Belirsizlik',
            zorlukSeviyesi: 'orta',
            createdAt: '2026-05-01T00:00:00.000Z',
            nextReviewDate: '2026-05-04',
            stage: 0,
          },
        ],
      },
    },
    2: {
      userId: 2,
      adSoyad: 'Ece Kaya',
      sinifDuzeyi: '12. Sınıf',
      hedefSinav: 'YKS',
      gunlukHedefDk: 120,
      blocks: [],
      sessions: [],
      academicState: {
        ...emptyState,
        mistakeCards: [
          {
            id: 'b',
            dersAdi: 'Matematik',
            konu: 'Türev',
            hataNedeni: 'dikkat_hatasi',
            notMetni: 'İşaret',
            zorlukSeviyesi: 'orta',
            createdAt: '2026-05-01T00:00:00.000Z',
            nextReviewDate: '2026-05-04',
            stage: 1,
          },
        ],
      },
    },
  };

  const pairs = buildSilentStudyPairRecommendations(groups, peers);
  assert.equal(pairs.length, 1);
  assert.equal(pairs[0].dersAdi, 'Matematik');
  assert.deepEqual(pairs[0].studentIds, [1, 2]);
});

test('buildMistakeRootCauseRadar calculates global and subject-level root causes and prescriptions', () => {
  const cards: MistakeCard[] = [
    {
      id: '1',
      dersAdi: 'Matematik',
      konu: 'Problemler',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'n1',
      zorlukSeviyesi: 'orta',
      createdAt: '2026-05-01T00:00:00.000Z',
      nextReviewDate: '2026-05-04',
      stage: 0,
    },
    {
      id: '2',
      dersAdi: 'Matematik',
      konu: 'Olasılık',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'n2',
      zorlukSeviyesi: 'kolay',
      createdAt: '2026-05-01T00:00:00.000Z',
      nextReviewDate: '2026-05-04',
      stage: 1,
    },
    {
      id: '3',
      dersAdi: 'Fizik',
      konu: 'Kuvvet',
      hataNedeni: 'zaman_yonetimi',
      notMetni: 'n3',
      zorlukSeviyesi: 'zor',
      createdAt: '2026-05-01T00:00:00.000Z',
      nextReviewDate: '2026-05-04',
      stage: 3,
    },
  ];

  const radar = buildMistakeRootCauseRadar(cards);
  assert.equal(radar.totalCards, 3);
  assert.equal(radar.globalDominantReason, 'dikkat_hatasi');
  assert.equal(radar.globalDominantPct, 67);
  assert.equal(radar.subjects.length, 2);
  assert.equal(radar.subjects[0].dersAdi, 'Matematik');
  assert.equal(radar.subjects[0].dominantReason, 'dikkat_hatasi');
  assert.equal(radar.subjects[0].recommendedDurationMin, 20);
  assert.equal(radar.subjects[1].dersAdi, 'Fizik');
  assert.equal(radar.subjects[1].dominantReason, 'zaman_yonetimi');
});
