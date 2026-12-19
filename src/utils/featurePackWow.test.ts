// src/utils/featurePackWow.test.ts
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  assignAnonymousTeam,
  CLASS_SPRINT_TOPICS,
  computeGhostSelfPace,
  computeRankingLeverageMap,
  computeSprintSubmissionPoints,
  computeStressImmunityScore,
  evaluateFeynmanExplanation,
  evaluateParentEmpathySession,
  extractExpectedConceptsForPrompt,
  PARENT_EMPATHY_QUESTIONS,
} from './featurePackWow.ts';
import type { MistakeCard, StudyBlock, TrialExamRecord } from '../types/timecoach.ts';

test('evaluateFeynmanExplanation detects causal reasoning and missing keywords', () => {
  const { keywords } = extractExpectedConceptsForPrompt({
    dersAdi: 'Matematik',
    konu: 'Türev ve Ekstremum',
  });
  assert.ok(keywords.includes('eğim'));

  const strong = evaluateFeynmanExplanation({
    explanationText:
      'Türev eğim demektir çünkü fonksiyon artan konumdan azalan konuma geçerken işaret değişim yaşar ve kök sıfır olur.',
    expectedKeywords: keywords,
  });
  assert.equal(strong.verdict, 'gercek_kavrama');
  assert.ok(strong.score >= 70);

  const weak = evaluateFeynmanExplanation({
    explanationText: 'Türev sıfır olur işte.',
    expectedKeywords: keywords,
  });
  assert.equal(weak.verdict, 'eksik');
  assert.ok(weak.missingKeywords.length > 0);
});

test('computeRankingLeverageMap ranks AYT Matematik above TYT Sosyal for sayisal', () => {
  const exams: TrialExamRecord[] = [
    {
      id: 'ex1',
      sinavAdi: 'Deneme 1',
      sinavTipi: 'TYT',
      tarih: '2026-12-15',
      toplamNet: 65,
      dersSonuclari: [
        { dersAdi: 'Matematik', dogru: 18, yanlis: 4, bos: 18, net: 17 },
        { dersAdi: 'Sosyal', dogru: 12, yanlis: 2, bos: 6, net: 11.5 },
      ],
      createdAt: '2026-12-15T00:00:00.000Z',
    },
  ];
  const mistakes: MistakeCard[] = [
    {
      id: 'm1',
      dersAdi: 'Matematik',
      konu: 'Türev',
      hataNedeni: 'bilgi_eksigi',
      notMetni: 'Ekstremum',
      stage: 1,
      nextReviewDate: '2026-12-20',
      createdAt: '2026-12-15T00:00:00.000Z',
    },
  ];

  const map = computeRankingLeverageMap({
    track: 'sayisal',
    exams,
    mistakeCards: mistakes,
  });
  assert.equal(map.items[0].dersAdi, 'AYT Matematik');
  assert.ok(map.items[0].relativeLeverageRatio > 2);
  assert.ok(map.items[0].mistakeTopics.includes('Türev'));
});

test('computeStressImmunityScore awards pace and ambient stress bonus', () => {
  const res = computeStressImmunityScore({
    correctCount: 5,
    totalQuestions: 5,
    durationSec: 70,
    ambientStressEnabled: true,
  });
  assert.equal(res.calmScore, 100);
  assert.ok(res.badge.includes('Çelik İrade'));
});

test('computeGhostSelfPace compares last 7 days vs prior 7 days', () => {
  const now = new Date('2026-12-19T12:00:00.000Z');
  const blocks: StudyBlock[] = [
    {
      blockId: 1,
      userId: 1,
      dersAdi: 'Matematik',
      konuNotu: 'Türev',
      baslangicZamani: '2026-12-18T10:00:00.000Z',
      sureDk: 120,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
    {
      blockId: 2,
      userId: 1,
      dersAdi: 'Fizik',
      konuNotu: 'Optik',
      baslangicZamani: '2026-12-09T10:00:00.000Z',
      sureDk: 60,
      molaDk: 10,
      durum: 'tamamlandi',
      kaynak: 'manuel',
    },
  ];

  const snap = computeGhostSelfPace({ blocks, sessions: [], exams: [], now });
  assert.equal(snap.currentWeekMinutes, 120);
  assert.equal(snap.ghostWeekMinutes, 60);
  assert.equal(snap.minuteDiff, 60);
  assert.equal(snap.status, 'onde');
});

test('sprint helpers assign balanced anonymous teams and score speed + accuracy', () => {
  assert.equal(assignAnonymousTeam(2), 'A');
  assert.equal(assignAnonymousTeam(3), 'B');
  assert.ok(CLASS_SPRINT_TOPICS.length >= 3);
  const fastPoints = computeSprintSubmissionPoints(4, 30);
  const slowPoints = computeSprintSubmissionPoints(4, 150);
  assert.ok(fastPoints > slowPoints);
});

test('evaluateParentEmpathySession summarizes parent pressure experience', () => {
  assert.equal(PARENT_EMPATHY_QUESTIONS.length, 3);
  const summary = evaluateParentEmpathySession({ correctCount: 2, elapsedSec: 180 });
  assert.equal(summary.accuracyPct, 67);
  assert.equal(summary.avgSecPerQuestion, 60);
  assert.ok(summary.empathyMessage.includes('60 saniye'));
});
