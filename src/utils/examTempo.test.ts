import test from 'node:test';
import assert from 'node:assert/strict';
import type { MistakeCard } from '../types/timecoach';
import {
  buildEarlyFinishEvaluationInput,
  buildTempoDeckFromMistakeCards,
  evaluateTempoSimulation,
} from './examTempo';

const SAMPLE_CARDS: MistakeCard[] = [
  {
    id: 'm1',
    dersAdi: 'Matematik',
    konu: 'Türev',
    hataNedeni: 'dikkat_hatasi',
    zorlukSeviyesi: 'zor',
    ipucu: 'Ekstremum noktasında f türev işaret değişimini kontrol et',
    notMetni: 'İşaret tablosunda çift katlı kökü unuttum.',
    createdAt: '2026-12-01T10:00:00.000Z',
    stage: 0,
    nextReviewDate: '2026-12-02',
    lastReviewedAt: null,
    twinQuestion: {
      q: 'f(x)=x^3-3x^2 fonksiyonunun yerel minimum apsisi kaçtır?',
      options: ['0', '1', '2', '3'],
      correct_index: 2,
      explanation: "f'(x)=3x(x-2) olduğundan x=2 noktasında negatiften pozitife geçer.",
    },
  },
  {
    id: 'm2',
    dersAdi: 'Fizik',
    konu: 'Mercekler',
    hataNedeni: 'bilgi_eksigi',
    zorlukSeviyesi: 'orta',
    ipucu: 'İnce kenarlı mercekte odak-merkez arası cismin görüntüsü merkezin dışında ters ve büyüktür',
    notMetni: 'Görüntü büyüklüğünü karıştırdım.',
    createdAt: '2026-12-10T10:00:00.000Z',
    stage: 1,
    nextReviewDate: '2026-12-12',
    lastReviewedAt: null,
  },
];

test('buildTempoDeckFromMistakeCards prioritizes due cards and preserves twinQuestion', () => {
  const deck = buildTempoDeckFromMistakeCards(SAMPLE_CARDS, {
    now: new Date('2026-12-16T10:00:00.000Z'),
  });
  assert.equal(deck.length, 2);
  assert.equal(deck[0].cardId, 'm1');
  assert.equal(deck[0].hasTwinQuestion, true);
  assert.equal(deck[0].correctIndex, 2);
  assert.equal(deck[1].hasTwinQuestion, false);
  assert.equal(deck[1].options.length, 4);
});

test('evaluateTempoSimulation distinguishes time management vs knowledge gaps and tracks touring recovery', () => {
  const deck = buildTempoDeckFromMistakeCards(SAMPLE_CARDS, {
    now: new Date('2026-12-16T10:00:00.000Z'),
  });

  const result = evaluateTempoSimulation({
    deck,
    answers: [
      {
        questionId: deck[0].id,
        dersAdi: deck[0].dersAdi,
        selectedIndex: deck[0].correctIndex,
        isCorrect: true,
        elapsedSec: 120, // hedef 85 sn -> yavaş / turlanan soru ama 2. turda kurtarıldı
        recommendedSec: deck[0].recommendedSec,
        touredOut: true,
        tourSolved: 2,
      },
      {
        questionId: deck[1].id,
        dersAdi: deck[1].dersAdi,
        selectedIndex: (deck[1].correctIndex + 1) % 4,
        isCorrect: false,
        elapsedSec: 40, // hızlı ama yanlış -> bilgi eksiği
        recommendedSec: deck[1].recommendedSec,
        touredOut: false,
        tourSolved: 1,
      },
    ],
  });

  assert.equal(result.correctCount, 1);
  assert.equal(result.wrongCount, 1);
  assert.equal(result.netScore, 0.75);
  assert.equal(result.touredCount, 1);
  assert.equal(result.touredRecoveredCount, 1);

  const mathDiag = result.subjectDiagnostics.find((d) => d.dersAdi === 'Matematik');
  const physicsDiag = result.subjectDiagnostics.find((d) => d.dersAdi === 'Fizik');
  assert.ok(mathDiag);
  assert.ok(physicsDiag);
  assert.equal(mathDiag.primaryBottleneck, 'zaman_yonetimi');
  assert.equal(physicsDiag.primaryBottleneck, 'bilgi_eksigi');
});

test('#21 buildEarlyFinishEvaluationInput records active question time and excludes unvisited questions', () => {
  const twoDeck = buildTempoDeckFromMistakeCards(SAMPLE_CARDS, {
    now: new Date('2026-12-16T10:00:00.000Z'),
  });
  const thirdCard = { ...SAMPLE_CARDS[0], id: 'm3', dersAdi: 'Kimya' };
  const deck = buildTempoDeckFromMistakeCards([...SAMPLE_CARDS, thirdCard], {
    now: new Date('2026-12-16T10:00:00.000Z'),
  });
  assert.equal(twoDeck.length, 2);
  assert.equal(deck.length, 3);

  const early = buildEarlyFinishEvaluationInput({
    deck,
    answers: {
      [deck[0].id]: {
        questionId: deck[0].id,
        dersAdi: deck[0].dersAdi,
        selectedIndex: deck[0].correctIndex,
        isCorrect: true,
        elapsedSec: 32,
        recommendedSec: deck[0].recommendedSec,
        touredOut: false,
        tourSolved: 1,
      },
    },
    elapsedByQuestion: {},
    touredIds: { [deck[1].id]: true },
    currentQuestionId: deck[1].id,
    questionElapsedSec: 18,
    currentTour: 1,
  });

  // 3. soru hiç görülmediği için hariç tutulmalı; 2. soru aktif 18 sn ile boş olarak kaydedilmeli
  assert.equal(early.evaluatedDeck.length, 2);
  assert.equal(early.answers.length, 2);
  assert.equal(early.answers[0].elapsedSec, 32);
  assert.equal(early.answers[1].questionId, deck[1].id);
  assert.equal(early.answers[1].selectedIndex, null);
  assert.equal(early.answers[1].elapsedSec, 18);
  assert.equal(early.answers[1].touredOut, true);
});

