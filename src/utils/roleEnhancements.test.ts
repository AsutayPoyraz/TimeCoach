// src/utils/roleEnhancements.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTONOMY_LEVEL_CONFIG,
  FAMILY_ACTIVITY_REWARD_TEMPLATES,
  activateRestDayFreezeInBlocks,
  buildExamCurriculumBridge,
  buildParentCoachingCards,
  buildParentMeetingBrief,
  buildParentMeetingBriefHtml,
  buildReflectionSummaryStats,
  computeFamilyMilestones,
  computeStreakWithFreezes,
  computeWorkloadCalibration,
  findFamilyBusyConflicts,
  getRemainingWeeklyRestDays,
  isSlotInFamilyBusyWindow,
  pickSlotAvoidingFamilyWindows,
  resolveApprovalFromAutonomyLevel,
} from './roleEnhancements.ts';
import {
  buildFallbackExitTicket,
  validateExitTicketJson,
} from '../lib/aiV2Schemas.ts';
import type {
  FamilyBusyWindow,
  FocusSelfReflection,
  FocusSession,
  ParentStudentSummary,
  StudyBlock,
  TeacherStudentDetail,
  TrialExamRecord,
} from '../types/timecoach.ts';

test('Student #1: activateRestDayFreezeInBlocks shifts today pending blocks and enforces weekly quota', () => {
  const refDate = new Date('2026-12-16T10:00:00.000Z'); // Çarşamba
  const blocks: StudyBlock[] = [
    {
      blockId: 1,
      userId: 10,
      dersAdi: 'Matematik',
      konuNotu: 'Türev',
      baslangicZamani: '2026-12-16T17:00:00.000Z',
      sureDk: 45,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'kural_motoru',
    },
    {
      blockId: 2,
      userId: 10,
      dersAdi: 'Fizik',
      konuNotu: 'Dinamik',
      baslangicZamani: '2026-12-16T19:00:00.000Z',
      sureDk: 40,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'kural_motoru',
    },
  ];

  const first = activateRestDayFreezeInBlocks({
    blocks,
    restState: { frozenDates: [], weeklyQuota: 1, lastActivatedDate: null },
    reason: 'Yorgunluk',
    referenceDate: refDate,
  });

  assert.equal(first.alreadyActive, false);
  assert.equal(first.quotaExceeded, false);
  assert.equal(first.shiftedCount, 1);
  assert.equal(first.shiftedBlocks[0].blockId, 1);
  assert.equal(first.shiftedBlocks[0].durum, 'kurtarildi');
  assert.match(first.shiftedBlocks[0].konuNotu ?? '', /Dinlenme günü sonrası kaydırıldı/);

  const remainingAfter = getRemainingWeeklyRestDays(first.nextRestState, refDate);
  assert.equal(remainingAfter.isTodayFrozen, true);
  assert.equal(remainingAfter.remaining, 0);

  // Aynı hafta içinde farklı bir gün denersek kota aşılmalı
  const thursday = new Date('2026-12-17T10:00:00.000Z');
  const second = activateRestDayFreezeInBlocks({
    blocks,
    restState: first.nextRestState,
    referenceDate: thursday,
  });
  assert.equal(second.quotaExceeded, true);
  assert.equal(second.shiftedCount, 0);
});

test('Student #1: computeStreakWithFreezes preserves streak across frozen rest day', () => {
  const refDate = new Date('2026-12-16T20:00:00.000Z');
  const sessions: FocusSession[] = [
    {
      sessionId: 1,
      blockId: 1,
      userId: 10,
      baslangicZamani: '2026-12-16T16:00:00.000Z',
      bitisZamani: '2026-12-16T16:45:00.000Z',
      hedefSureDk: 45,
      gerceklesenSure: 45,
      gerceklesenSaniye: 2700,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
    },
    {
      sessionId: 2,
      blockId: 2,
      userId: 10,
      baslangicZamani: '2026-12-14T16:00:00.000Z',
      bitisZamani: '2026-12-14T16:45:00.000Z',
      hedefSureDk: 45,
      gerceklesenSure: 45,
      gerceklesenSaniye: 2700,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onaylandi',
    },
  ];

  // 15 Aralık dinlenme günü dondurulduğu için 14 + 16 = 2 günlük seri korunur
  const streak = computeStreakWithFreezes(
    sessions,
    { frozenDates: ['2026-12-15'], weeklyQuota: 1, lastActivatedDate: '2026-12-15' },
    refDate
  );
  assert.equal(streak, 2);
});

test('Student #2: buildExamCurriculumBridge maps weakest trial exam subject to uncompleted curriculum topics', () => {
  const trialExams: TrialExamRecord[] = [
    {
      id: 'ex-1',
      sinavAdi: 'TYT Deneme 4',
      sinavTipi: 'TYT',
      tarih: '2026-12-15',
      toplamNet: 68,
      createdAt: '2026-12-15T18:00:00.000Z',
      dersSonuclari: [
        { dersAdi: 'Türkçe', dogru: 30, yanlis: 4, bos: 6, net: 29 },
        { dersAdi: 'Matematik', dogru: 14, yanlis: 8, bos: 18, net: 12 },
      ],
    },
  ];

  const bridge = buildExamCurriculumBridge({
    trialExams,
    curriculumStatus: {},
    sinifDuzeyi: '12. Sınıf',
    hedefSinav: 'YKS',
  });

  assert.equal(bridge.latestExamTitle, 'TYT Deneme 4');
  assert.ok(bridge.items.length > 0);
  assert.equal(bridge.items[0].dersAdi, 'Matematik');
  assert.match(bridge.items[0].priorityReason, /en düşük ders/i);
});

test('Student #3: buildReflectionSummaryStats aggregates ratings', () => {
  const reflections: FocusSelfReflection[] = [
    { id: 'r1', dersAdi: 'Matematik', konuNotu: 'Türev', rating: 'peki', createdAt: '2026-12-16T18:00:00Z' },
    { id: 'r2', dersAdi: 'Fizik', konuNotu: 'Atışlar', rating: 'zorlandim', createdAt: '2026-12-15T18:00:00Z' },
    { id: 'r3', dersAdi: 'Türkçe', konuNotu: 'Paragraf', rating: 'tekrar', createdAt: '2026-12-14T18:00:00Z' },
  ];
  const stats = buildReflectionSummaryStats(reflections);
  assert.equal(stats.total, 3);
  assert.equal(stats.pekiCount, 1);
  assert.equal(stats.tekrarCount, 1);
  assert.equal(stats.zorlandimCount, 1);
  assert.equal(stats.latest?.id, 'r1');
});

test('Parent #4 & #5: buildParentCoachingCards and autonomy level mapping', () => {
  const student: ParentStudentSummary = {
    baglantiId: 1,
    ogrenciUserId: 20,
    adSoyad: 'Elif Yılmaz',
    sinifDuzeyi: '12. Sınıf',
    hedefSinav: 'YKS',
    gunlukHedefDk: 150,
    toplamOdakDakika: 320,
    tamamlananOturumSayisi: 4,
    bekleyenBlokSayisi: 3,
    kacirilanOturumSayisi: 2,
    toplamDikkatUyarisi: 4,
    dikkatTrendi: 'artiyor',
    haftalikBloklar: [],
    sonDenemeOzeti: null,
    yaklasanSinavlar: [
      {
        id: 'sinav-1',
        baslik: 'TYT Genel',
        dersAdi: 'Genel',
        tarih: '2026-12-20',
        tur: 'deneme',
        daysLeft: 4,
        hazirlikBlokSayisi: 2,
      },
    ],
    haftalikHedefTamamlanmaYuzdesi: 70,
  };

  const cards = buildParentCoachingCards(student);
  assert.equal(cards.length, 3);
  assert.ok(cards[0].sayThis.length > 10);
  assert.ok(cards[0].avoidThis.length > 10);
  assert.ok(cards[0].suggestedCheerText.includes('Elif'));

  assert.equal(resolveApprovalFromAutonomyLevel('rehberli'), true);
  assert.equal(resolveApprovalFromAutonomyLevel('dengeli'), false);
  assert.equal(resolveApprovalFromAutonomyLevel('ozgur'), false);
  assert.ok(AUTONOMY_LEVEL_CONFIG.ozgur.studentBannerText.includes('Özgür'));
});

test('Parent #6: family busy window conflict detection and conflict-free slot selection', () => {
  const windows: FamilyBusyWindow[] = [
    {
      id: 'win-1',
      dayOfWeek: 'all',
      startTime: '19:00',
      endTime: '20:30',
      label: 'Aile Yemeği',
      createdAt: '2026-12-16T09:00:00Z',
    },
  ];

  const conflictDate = new Date(2026, 11, 17, 19, 15, 0, 0);
  assert.equal(isSlotInFamilyBusyWindow(conflictDate, 45, windows)?.id, 'win-1');

  const conflicts = findFamilyBusyConflicts(
    [
      {
        blockId: 501,
        dersAdi: 'Matematik',
        baslangicZamani: new Date(2026, 11, 17, 19, 0, 0, 0).toISOString(),
        sureDk: 45,
        durum: 'bekliyor',
      },
      {
        blockId: 502,
        dersAdi: 'Türkçe',
        baslangicZamani: new Date(2026, 11, 17, 17, 0, 0, 0).toISOString(),
        sureDk: 40,
        durum: 'bekliyor',
      },
    ],
    windows
  );
  assert.equal(conflicts.length, 1);
  assert.equal(conflicts[0].blockId, 501);
  assert.equal(conflicts[0].windowLabel, 'Aile Yemeği');

  const chosenSlot = pickSlotAvoidingFamilyWindows({
    existingBlocks: [],
    busyWindows: windows,
    durationDk: 45,
    minDayOffset: 1,
    preferredHour: 19,
    referenceDate: new Date(2026, 11, 16, 10, 0, 0, 0),
  });
  assert.equal(isSlotInFamilyBusyWindow(chosenSlot, 45, windows), null);
});

test('Parent #7: computeFamilyMilestones & FAMILY_ACTIVITY_REWARD_TEMPLATES', () => {
  assert.ok(FAMILY_ACTIVITY_REWARD_TEMPLATES.length >= 4);
  const milestones = computeFamilyMilestones({
    completedSessionsCount: 6,
    weeklyTargetPct: 105,
    xpTotal: 280,
    streakDays: 4,
    celebratedIds: ['ms-streak-3'],
  });
  assert.equal(milestones.length, 4);
  assert.equal(milestones.every((m) => m.achieved), true);
  assert.equal(milestones.find((m) => m.id === 'ms-streak-3')?.celebrated, true);
  assert.equal(milestones.find((m) => m.id === 'ms-xp-250')?.celebrated, false);
});

test('Teacher #9: computeWorkloadCalibration detects overload and suggests calibrated duration', () => {
  const high = computeWorkloadCalibration({
    dailyTargetDk: 120,
    plannedBlocks: Array.from({ length: 16 }, () => ({ sureDk: 50, durum: 'bekliyor' })), // 800 / 840 = 95.2%
    proposedDurationDk: 60,
  });
  assert.equal(high.level, 'yuksek');
  assert.ok(high.recommendedDurationDk < 60);

  const ok = computeWorkloadCalibration({
    dailyTargetDk: 180,
    plannedBlocks: [{ sureDk: 45, durum: 'bekliyor' }],
    proposedDurationDk: 45,
  });
  assert.equal(ok.level, 'uygun');
  assert.equal(ok.recommendedDurationDk, 45);
});

test('Teacher #10 & #11: Exit ticket schema + Parent meeting brief & XSS-safe HTML export', () => {
  const fallback = buildFallbackExitTicket({
    subject: 'Matematik',
    topicId: 'mat-turev',
    topicName: 'Türev',
  });
  assert.equal(fallback.estimatedMinutes, 5);
  assert.equal(fallback.questions.length, 3);

  const validated = validateExitTicketJson(
    {
      title: 'Türev Çıkış Testi',
      estimatedMinutes: 5,
      questions: fallback.questions,
    },
    'Matematik',
    'mat-turev',
    'Türev'
  );
  assert.ok(validated);
  assert.equal(validated.questions.length, 3);

  const detail: TeacherStudentDetail = {
    ogrenciUserId: 77,
    adSoyad: '<script>alert(1)</script> Ali Demir',
    sinifDuzeyi: '12. Sınıf',
    hedefSinav: 'YKS',
    gunlukHedefDk: 150,
    toplamOdakDakika: 210,
    tamamlananBlokSayisi: 4,
    bekleyenBlokSayisi: 2,
    haftalikBloklar: [
      {
        blockId: 1,
        dersAdi: 'Matematik',
        konuNotu: 'Limit',
        baslangicZamani: '2026-12-16T17:00:00Z',
        sureDk: 45,
        durum: 'tamamlandi',
        kaynak: 'kural_motoru',
      },
    ],
    sonDenemeOzeti: {
      sinavAdi: 'TYT Deneme 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-15',
      toplamNet: 72,
      hedefNet: 85,
      zayifDers: 'Fizik',
    },
    yanlisKutusuOzeti: {
      toplamKart: 5,
      tekrariGelenKart: 2,
      pekistirilenKart: 3,
      sonKartlar: [],
    },
  };

  const brief = buildParentMeetingBrief(detail, new Date('2026-12-16T12:00:00Z'));
  assert.equal(brief.studentId, 77);
  assert.equal(brief.weeklyFocusMin, 210);
  assert.ok(brief.homeSupportActions.length >= 2);
  assert.ok(brief.parentMessageDraft.includes('210 dk'));

  const html = buildParentMeetingBriefHtml(brief);
  assert.equal(html.includes('<script>alert(1)</script>'), false);
  assert.ok(html.includes('&lt;script&gt;alert(1)&lt;/script&gt;'));
});
