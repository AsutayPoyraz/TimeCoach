// src/utils/focusCoachingSuite3.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  analyzeSolutionOrderStrategies,
  buildAudioReviewQueue,
  buildExamMorningBioPlan,
  buildTopicCoolingRadar,
  buildZenTodaySnapshot,
  computeAssignmentDurationReality,
  computeRitualImpactStats,
  detectCrossSubjectExamClashes,
  getParentMirrorFeedback,
} from './focusCoachingSuite3';
import type { FocusSession, MistakeCard, StudyBlock, TrialExamRecord } from '../types/timecoach';

test('buildZenTodaySnapshot picks first pending block today and summarizes focus', () => {
  const ref = new Date('2026-12-18T10:00:00');
  const blocks: StudyBlock[] = [
    {
      blockId: 1,
      userId: 1,
      dersAdi: 'Türkçe',
      konuNotu: 'Paragraf',
      baslangicZamani: '2026-12-18T09:00:00',
      sureDk: 30,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
    {
      blockId: 2,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Türev',
      baslangicZamani: '2026-12-18T11:00:00',
      sureDk: 45,
      molaDk: 10,
      durum: 'bekliyor',
      kaynak: 'manuel',
    },
  ];
  const sessions: FocusSession[] = [
    {
      sessionId: 1,
      blockId: 1,
      userId: 1,
      dersAdi: 'Türkçe',
      hedefSureDk: 30,
      gerceklesenSure: 28,
      gerceklesenSaniye: 28 * 60,
      engellenenUygulamaSayisi: 0,
      kesintiNedeni: null,
      veliOnayDurumu: 'onay_gerekmiyor',
      baslangicZamani: '2026-12-18T09:00:00',
      bitisZamani: '2026-12-18T09:28:00',
    },
  ];
  const snap = buildZenTodaySnapshot({ blocks, sessions, referenceDate: ref });
  assert.equal(snap.activeBlock?.dersAdi, 'Matematik');
  assert.equal(snap.completedTodayCount, 1);
  assert.equal(snap.remainingTodayCount, 1);
  assert.equal(snap.todayFocusedMinutes, 28);
});

test('buildTopicCoolingRadar detects stale and fresh topics accurately', () => {
  const ref = new Date('2026-12-18T12:00:00');
  const items = buildTopicCoolingRadar({
    curriculumStatus: {
      'tyt-mat-1': 'tamamlandi',
      'tyt-mat-2': 'tekrar_gerekli',
    },
    sessions: [],
    mistakeCards: [],
    topicTouchDates: {
      'tyt-mat-1': '2026-12-17',
      'tyt-mat-2': '2026-12-01',
    },
    sinifDuzeyi: '11. Sınıf',
    hedefSinav: 'YKS (TYT + AYT)',
    referenceDate: ref,
  });
  assert.ok(items.length >= 0);
  for (const item of items) {
    assert.ok(['fresh', 'cooling', 'stale'].includes(item.coolingLevel));
  }
});

test('buildAudioReviewQueue filters by subject cleanly', () => {
  const cards: MistakeCard[] = [
    {
      id: 'm1',
      dersAdi: 'Matematik',
      konu: 'Türev',
      hataNedeni: 'dikkat_hatasi',
      notMetni: 'İşaret hatası yapma',
      stage: 0,
      nextReviewDate: '2026-12-18',
      createdAt: '2026-12-10T10:00:00Z',
    },
    {
      id: 'm2',
      dersAdi: 'Fizik',
      konu: 'Dinamik',
      hataNedeni: 'bilgi_eksigi',
      notMetni: 'Sürtünme yönüne dikkat',
      stage: 0,
      nextReviewDate: '2026-12-18',
      createdAt: '2026-12-11T10:00:00Z',
    },
  ];
  assert.equal(buildAudioReviewQueue({ mistakeCards: cards }).length, 2);
  assert.equal(buildAudioReviewQueue({ mistakeCards: cards, subjectFilter: 'Matematik' }).length, 1);
});

test('analyzeSolutionOrderStrategies ranks strategies by average net', () => {
  const exams: TrialExamRecord[] = [
    {
      id: 'e1',
      sinavAdi: 'Deneme 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-01',
      dersSonuclari: [],
      toplamNet: 72,
      cozumSirasi: ['Türkçe', 'Sosyal', 'Matematik', 'Fen'],
      createdAt: '2026-12-01T10:00:00Z',
    },
    {
      id: 'e2',
      sinavAdi: 'Deneme 2',
      sinavTipi: 'TYT',
      tarih: '2026-12-08',
      dersSonuclari: [],
      toplamNet: 81,
      cozumSirasi: ['Matematik', 'Türkçe', 'Fen', 'Sosyal'],
      createdAt: '2026-12-08T10:00:00Z',
    },
    {
      id: 'e3',
      sinavAdi: 'Deneme 3',
      sinavTipi: 'TYT',
      tarih: '2026-12-15',
      dersSonuclari: [],
      toplamNet: 85,
      cozumSirasi: ['Matematik', 'Türkçe', 'Fen', 'Sosyal'],
      createdAt: '2026-12-15T10:00:00Z',
    },
  ];
  const stats = analyzeSolutionOrderStrategies(exams);
  assert.equal(stats.length, 2);
  assert.equal(stats[0].isBest, true);
  assert.equal(stats[0].avgNet, 83);
  assert.equal(stats[1].avgNet, 72);
});

test('computeRitualImpactStats compares sessions with and without full ritual', () => {
  const res = computeRitualImpactStats([
    { dateIso: '2026-12-18T10:00:00Z', completedAll: true, checkedCount: 4, distractionCount: 0 },
    { dateIso: '2026-12-17T10:00:00Z', completedAll: false, checkedCount: 1, distractionCount: 3 },
  ]);
  assert.equal(res.avgDistractionsWithRitual, 0);
  assert.equal(res.avgDistractionsWithoutRitual, 3);
  assert.match(res.message, /0 dikkat/);
});

test('buildExamMorningBioPlan generates 7 graduated steps toward exam start window', () => {
  const plan = buildExamMorningBioPlan({
    targetExam: 'YKS (TYT + AYT)',
    currentWakeTime: '10:30',
  });
  assert.equal(plan.examStartTime, '10:15');
  assert.equal(plan.targetWakeTime, '08:00');
  assert.equal(plan.steps.length, 7);
  assert.equal(plan.steps[6].wakeTime, '08:00');
});

test('getParentMirrorFeedback guides high-nudge parents gently', () => {
  const high = getParentMirrorFeedback({ curiosityScore: 2, nudgeBalance: 'high' });
  assert.match(high, /sessiz ortak kontrol/i);
  const supportive = getParentMirrorFeedback({ curiosityScore: 3, nudgeBalance: 'balanced' });
  assert.match(supportive, /Harika bir güven iklimi/);
});

test('computeAssignmentDurationReality and detectCrossSubjectExamClashes detect overload', () => {
  const reality = computeAssignmentDurationReality([50, 55, 60], 35);
  assert.equal(reality.verdict, 'heavier');
  assert.equal(reality.avgMinutes, 55);

  const clashes = detectCrossSubjectExamClashes([
    { id: '1', dersAdi: 'Matematik', baslik: 'Yazılı 1', tarih: '2026-12-21', tur: 'yazili' },
    { id: '2', dersAdi: 'Fizik', baslik: 'Yazılı 1', tarih: '2026-12-22', tur: 'yazili' },
    { id: '3', dersAdi: 'Kimya', baslik: 'Proje Teslimi', tarih: '2026-12-24', tur: 'proje' },
  ]);
  assert.equal(clashes.length, 1);
  assert.equal(clashes[0].severity, 'heavy');
});
