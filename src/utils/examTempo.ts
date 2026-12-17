// src/utils/examTempo.ts
// Madde 1: Sınav Temposu & Turlama Simülatörü — deterministik saf mantık ve lokal geçmiş yönetimi.

import type { MistakeCard, MistakeDifficulty, MistakeReason } from '../types/timecoach';
import { MISTAKE_REASON_LABELS, isMistakeReviewDue } from './academicFeatures';

export interface TempoQuestionItem {
  id: string;
  cardId: string;
  dersAdi: string;
  konu: string;
  hataNedeni: MistakeReason;
  zorlukSeviyesi: MistakeDifficulty;
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
  recommendedSec: number;
  hasTwinQuestion: boolean;
}

export interface TempoAnswerRecord {
  questionId: string;
  dersAdi: string;
  selectedIndex: number | null;
  isCorrect: boolean;
  elapsedSec: number;
  recommendedSec: number;
  touredOut: boolean;
  tourSolved: 1 | 2;
  timedOut?: boolean;
}

export type TempoBottleneckKind = 'bilgi_eksigi' | 'zaman_yonetimi' | 'dengeli';

export interface TempoSubjectDiagnostic {
  dersAdi: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  avgSecPerQuestion: number;
  recommendedAvgSec: number;
  slowQuestionsCount: number;
  touredQuestionsCount: number;
  touredSavedCorrectCount: number;
  primaryBottleneck: TempoBottleneckKind;
  recommendation: string;
}

export interface TempoSimulationSession {
  id: string;
  createdAt: string;
  subjectFilter: string;
  totalQuestions: number;
  correctCount: number;
  wrongCount: number;
  blankCount: number;
  netScore: number;
  totalDurationSec: number;
  targetDurationSec: number;
  touredCount: number;
  touredRecoveredCount: number;
  overallBottleneck: 'bilgi_eksigi' | 'zaman_yonetimi' | 'karma' | 'guclu_tempo';
  summaryMessage: string;
  subjectDiagnostics: TempoSubjectDiagnostic[];
}

const RECOMMENDED_SEC_BY_DIFFICULTY: Record<MistakeDifficulty, number> = {
  kolay: 45,
  orta: 65,
  zor: 85,
};

const ALL_REASONS: MistakeReason[] = [
  'bilgi_eksigi',
  'dikkat_hatasi',
  'zaman_yonetimi',
  'yorum_hatasi',
];

function cleanSnippet(raw: string | null | undefined, maxLen = 96): string {
  const txt = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!txt) return '';
  return txt.length > maxLen ? `${txt.slice(0, maxLen - 1)}…` : txt;
}

function buildFallbackQuizForCard(card: MistakeCard): {
  prompt: string;
  options: string[];
  correctIndex: number;
  explanation: string;
} {
  const hint = cleanSnippet(card.ipucu || card.solutionSteps?.[0] || card.notMetni, 90);
  const lesson = card.dersAdi.trim() || 'Genel';
  const topic = card.konu.trim() || 'Temel Kavram';

  if (hint.length >= 12) {
    const distractorsByLesson: Record<string, string[]> = {
      Matematik: [
        'Değişken sınırlarını ve işaret tablosunu kontrol etmeden doğrudan işlem sonucunu işaretlemek',
        'Soru kökündeki koşulu atlayıp yalnızca katsayıların mutlak değerini toplamak',
        'İlk akla gelen özel değerle tüm reel sayılar kümesi için genelleme yapmak',
      ],
      Fizik: [
        'Birim dönüşümü ve vektörel yönleri yok sayarak skaler toplam almak',
        'Sürtünme veya sistem sınır koşullarını okumadan sabit formülü doğrudan uygulamak',
        'Grafik eğimi yerine yalnızca eksen kesişim noktasını yorumlamak',
      ],
      Kimya: [
        'Mol katsayılarını denkleştirmeden kütle oranını doğrudan eşitlemek',
        'Sıcaklık ve faz durumu bilgisini göz ardı ederek standart değer varsaymak',
        'Bileşik formülündeki değerlik elektronlarını saymadan bağ türünü seçmek',
      ],
      Biyoloji: [
        'Hücresel olayların gerçekleştiği organel ve evreyi karıştırarak sıralamak',
        'Enzim veya hormon etkisini geri bildirim mekanizmasından bağımsız düşünmek',
        'Soru kökündeki "olamaz / değildir" ifadesini olumlu kabul ederek şık seçmek',
      ],
      Türkçe: [
        'Paragrafın ana düşüncesi yerine yalnızca ilk cümledeki örneğe odaklanmak',
        'Ek-kök ve bağlam anlamını incelemeden sözcüğü günlük alışkanlıkla yorumlamak',
        'Olumsuz soru kökünü gözden kaçırıp ilk uyumlu seçeneği işaretlemek',
      ],
    };
    const fallbackDistractors = distractorsByLesson[lesson] ?? [
      `${topic} sorusunda kök şartını kontrol etmeden ezber adımla ilerlemek`,
      'Zaman baskısıyla ara adımları ve birim/işaret kontrolünü atlamak',
      'İkinci tura bırakmak yerine tek soruda gereğinden fazla süre harcamak',
    ];
    const hash = Math.abs(
      Array.from(card.id).reduce((acc, ch) => acc * 31 + ch.charCodeAt(0), 7)
    );
    const correctIndex = hash % 4;
    const options = [...fallbackDistractors];
    options.splice(correctIndex, 0, hint);

    return {
      prompt: `[${lesson} · ${topic}] Bu soru tipinde doğru çözüme ulaştıran kilit adım hangisidir?`,
      options: options.slice(0, 4),
      correctIndex,
      explanation: `Not & İpucu: ${hint} (Kayıtlı hata nedeni: ${MISTAKE_REASON_LABELS[card.hataNedeni]}).`,
    };
  }

  const reasonIdx = Math.max(0, ALL_REASONS.indexOf(card.hataNedeni));
  return {
    prompt: `[${lesson} · ${topic}] Yanlış kutusu kaydına göre bu sorudaki ana hata kaynağın hangisiydi?`,
    options: ALL_REASONS.map((r) => MISTAKE_REASON_LABELS[r]),
    correctIndex: reasonIdx,
    explanation: `Bu kart "${MISTAKE_REASON_LABELS[card.hataNedeni]}" etiketiyle kaydedildi.`,
  };
}

export function buildTempoDeckFromMistakeCards(
  cards: MistakeCard[],
  options?: { subjectFilter?: string; limit?: number; now?: Date }
): TempoQuestionItem[] {
  const now = options?.now ?? new Date();
  const limit = Math.max(1, Math.min(20, options?.limit ?? 6));
  const filterNorm = (options?.subjectFilter ?? '').trim().toLocaleLowerCase('tr-TR');

  const filtered = cards.filter((c) => {
    if (!filterNorm || filterNorm === 'tümü' || filterNorm === 'tumü') return true;
    return c.dersAdi.trim().toLocaleLowerCase('tr-TR') === filterNorm;
  });

  const sorted = [...filtered].sort((a, b) => {
    const aDue = isMistakeReviewDue(a, now) ? 1 : 0;
    const bDue = isMistakeReviewDue(b, now) ? 1 : 0;
    if (aDue !== bDue) return bDue - aDue;
    const aHasTwin = a.twinQuestion && a.twinQuestion.options.length >= 2 ? 1 : 0;
    const bHasTwin = b.twinQuestion && b.twinQuestion.options.length >= 2 ? 1 : 0;
    if (aHasTwin !== bHasTwin) return bHasTwin - aHasTwin;
    if (a.stage !== b.stage) return a.stage - b.stage;
    return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
  });

  return sorted.slice(0, limit).map((card, idx) => {
    const diff: MistakeDifficulty = card.zorlukSeviyesi ?? 'orta';
    const recommendedSec = RECOMMENDED_SEC_BY_DIFFICULTY[diff] ?? 65;

    if (
      card.twinQuestion &&
      Array.isArray(card.twinQuestion.options) &&
      card.twinQuestion.options.length >= 2 &&
      card.twinQuestion.q.trim().length > 0
    ) {
      const safeCorrectIdx = Math.min(
        card.twinQuestion.options.length - 1,
        Math.max(0, card.twinQuestion.correct_index)
      );
      return {
        id: `tempo-q-${card.id}-${idx}`,
        cardId: card.id,
        dersAdi: card.dersAdi,
        konu: card.konu,
        hataNedeni: card.hataNedeni,
        zorlukSeviyesi: diff,
        prompt: card.twinQuestion.q.trim(),
        options: card.twinQuestion.options.slice(0, 4),
        correctIndex: safeCorrectIdx,
        explanation:
          cleanSnippet(card.twinQuestion.explanation, 160) ||
          cleanSnippet(card.ipucu || card.notMetni, 140),
        recommendedSec,
        hasTwinQuestion: true,
      };
    }

    const built = buildFallbackQuizForCard(card);
    return {
      id: `tempo-q-${card.id}-${idx}`,
      cardId: card.id,
      dersAdi: card.dersAdi,
      konu: card.konu,
      hataNedeni: card.hataNedeni,
      zorlukSeviyesi: diff,
      prompt: built.prompt,
      options: built.options,
      correctIndex: built.correctIndex,
      explanation: built.explanation,
      recommendedSec,
      hasTwinQuestion: false,
    };
  });
}

export function buildEarlyFinishEvaluationInput(params: {
  deck: TempoQuestionItem[];
  answers: Record<string, TempoAnswerRecord>;
  elapsedByQuestion: Record<string, number>;
  touredIds: Record<string, boolean>;
  currentQuestionId: string | null;
  questionElapsedSec: number;
  currentTour?: 1 | 2;
}): { evaluatedDeck: TempoQuestionItem[]; answers: TempoAnswerRecord[] } {
  const {
    deck,
    answers,
    elapsedByQuestion,
    touredIds,
    currentQuestionId,
    questionElapsedSec,
    currentTour = 1,
  } = params;

  const mergedElapsed: Record<string, number> = { ...elapsedByQuestion };
  if (currentQuestionId && !answers[currentQuestionId]) {
    mergedElapsed[currentQuestionId] =
      (mergedElapsed[currentQuestionId] ?? 0) + Math.max(1, Math.round(questionElapsedSec));
  }

  const visitedQuestions = deck.filter(
    (q) => Boolean(answers[q.id]) || (mergedElapsed[q.id] ?? 0) > 0
  );
  const evaluatedDeck = visitedQuestions.length > 0 ? visitedQuestions : deck.slice(0, 1);

  const list: TempoAnswerRecord[] = evaluatedDeck.map((q) => {
    const existing = answers[q.id];
    if (existing) return existing;
    return {
      questionId: q.id,
      dersAdi: q.dersAdi,
      selectedIndex: null,
      isCorrect: false,
      elapsedSec: Math.max(1, mergedElapsed[q.id] ?? Math.max(1, Math.round(questionElapsedSec))),
      recommendedSec: q.recommendedSec,
      touredOut: Boolean(touredIds[q.id]),
      tourSolved: currentQuestionId === q.id ? currentTour : touredIds[q.id] ? 2 : 1,
    };
  });

  return { evaluatedDeck, answers: list };
}

export function evaluateTempoSimulation(params: {
  deck: TempoQuestionItem[];
  answers: TempoAnswerRecord[];
  subjectFilter?: string;
  now?: Date;
}): TempoSimulationSession {
  const { deck, answers, subjectFilter = 'Tümü', now = new Date() } = params;
  const answerMap = new Map<string, TempoAnswerRecord>();
  for (const ans of answers) {
    answerMap.set(ans.questionId, ans);
  }

  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  let totalDurationSec = 0;
  let targetDurationSec = 0;
  let touredCount = 0;
  let touredRecoveredCount = 0;

  const bySubject = new Map<
    string,
    {
      totalQuestions: number;
      correctCount: number;
      wrongCount: number;
      blankCount: number;
      totalSec: number;
      recommendedTotalSec: number;
      slowQuestionsCount: number;
      touredQuestionsCount: number;
      touredSavedCorrectCount: number;
    }
  >();

  for (const q of deck) {
    const rec = answerMap.get(q.id);
    const elapsedSec = Math.max(1, Math.round(rec?.elapsedSec ?? 0));
    const recommendedSec = Math.max(20, q.recommendedSec);
    targetDurationSec += recommendedSec;
    totalDurationSec += elapsedSec;

    const bucket = bySubject.get(q.dersAdi) ?? {
      totalQuestions: 0,
      correctCount: 0,
      wrongCount: 0,
      blankCount: 0,
      totalSec: 0,
      recommendedTotalSec: 0,
      slowQuestionsCount: 0,
      touredQuestionsCount: 0,
      touredSavedCorrectCount: 0,
    };

    bucket.totalQuestions += 1;
    bucket.totalSec += elapsedSec;
    bucket.recommendedTotalSec += recommendedSec;

    if (elapsedSec > recommendedSec * 1.2) {
      bucket.slowQuestionsCount += 1;
    }

    const isBlank = !rec || rec.selectedIndex === null;
    if (isBlank) {
      blankCount += 1;
      bucket.blankCount += 1;
    } else if (rec.isCorrect) {
      correctCount += 1;
      bucket.correctCount += 1;
    } else {
      wrongCount += 1;
      bucket.wrongCount += 1;
    }

    if (rec?.touredOut) {
      touredCount += 1;
      bucket.touredQuestionsCount += 1;
      if (rec.isCorrect) {
        touredRecoveredCount += 1;
        bucket.touredSavedCorrectCount += 1;
      }
    }

    bySubject.set(q.dersAdi, bucket);
  }

  const subjectDiagnostics: TempoSubjectDiagnostic[] = [];
  let knowledgeHeavySubjects = 0;
  let timeHeavySubjects = 0;

  for (const [dersAdi, b] of bySubject.entries()) {
    const avgSecPerQuestion = Math.round(b.totalSec / Math.max(1, b.totalQuestions));
    const recommendedAvgSec = Math.round(
      b.recommendedTotalSec / Math.max(1, b.totalQuestions)
    );
    const errorRatio = (b.wrongCount + b.blankCount) / Math.max(1, b.totalQuestions);
    const slowRatio = b.slowQuestionsCount / Math.max(1, b.totalQuestions);
    const timeOverrun = avgSecPerQuestion > recommendedAvgSec * 1.18 || slowRatio >= 0.5;

    let primaryBottleneck: TempoBottleneckKind = 'dengeli';
    let recommendation = `${dersAdi} dersinde soru başına ortalama ${avgSecPerQuestion} sn ile hedef tempo korunuyor.`;

    if (timeOverrun) {
      primaryBottleneck = 'zaman_yonetimi';
      timeHeavySubjects += 1;
      recommendation =
        b.touredSavedCorrectCount > 0
          ? `${dersAdi} sorularında ortalama ${avgSecPerQuestion} sn (hedef ~${recommendedAvgSec} sn) harcandı; turlama sayesinde 2. turda ${b.touredSavedCorrectCount} soru kurtarıldı. İlk turda takılınca daha erken geçebilirsin.`
          : b.slowQuestionsCount > 0
          ? `${dersAdi} sorularında ortalama ${avgSecPerQuestion} sn (hedef ~${recommendedAvgSec} sn) harcandı. 60 sn sınırında takılan soruları Tur 1'de turlayarak net kurtarabilirsin.`
          : `${dersAdi} dersinde süre yönetimi baskısı görünüyor; turlama eşiğini daha erken kullan.`;
    } else if (errorRatio >= 0.35) {
      primaryBottleneck = 'bilgi_eksigi';
      knowledgeHeavySubjects += 1;
      recommendation = `${dersAdi} dersinde süre normal (${avgSecPerQuestion} sn/soru) ancak hata oranı yüksek (%${Math.round(errorRatio * 100)}). Yanlış kutusundaki kavram özetlerine odaklan.`;
    } else if (b.touredSavedCorrectCount > 0) {
      recommendation = `Turlama tekniği ${dersAdi} dersinde ${b.touredSavedCorrectCount} soruyu 2. turda doğru çözmeni sağladı.`;
    }

    subjectDiagnostics.push({
      dersAdi,
      totalQuestions: b.totalQuestions,
      correctCount: b.correctCount,
      wrongCount: b.wrongCount,
      blankCount: b.blankCount,
      avgSecPerQuestion,
      recommendedAvgSec,
      slowQuestionsCount: b.slowQuestionsCount,
      touredQuestionsCount: b.touredQuestionsCount,
      touredSavedCorrectCount: b.touredSavedCorrectCount,
      primaryBottleneck,
      recommendation,
    });
  }

  let overallBottleneck: TempoSimulationSession['overallBottleneck'] = 'guclu_tempo';
  if (knowledgeHeavySubjects > 0 && timeHeavySubjects > 0) {
    overallBottleneck = 'karma';
  } else if (timeHeavySubjects > 0) {
    overallBottleneck = 'zaman_yonetimi';
  } else if (knowledgeHeavySubjects > 0) {
    overallBottleneck = 'bilgi_eksigi';
  }

  const netScore = Math.round((correctCount - wrongCount * 0.25) * 100) / 100;
  let summaryMessage = '';
  if (overallBottleneck === 'zaman_yonetimi') {
    summaryMessage = `Ana darboğaz: Zaman Yönetimi. ${touredCount > 0 ? `${touredCount} soruyu turladın ve ${touredRecoveredCount} tanesini 2. turda kurtardın.` : '60 saniyeyi aşan soruları Tur 1 sonunda "Turla" ile geçmek netini artırır.'}`;
  } else if (overallBottleneck === 'bilgi_eksigi') {
    summaryMessage = `Ana darboğaz: Bilgi / Kavram Eksikliği. Süre tempon yeterli (${totalDurationSec} sn / hedef ${targetDurationSec} sn), ancak yanlış kartların çözümlerini pekiştirmek netleri hızla yükseltir.`;
  } else if (overallBottleneck === 'karma') {
    summaryMessage = `Karma bulgu: Bazı derslerde süre taşması, bazılarında kavram eksiği öne çıktı. Turlama disiplini ve konu tekrarı birlikte önerilir.`;
  } else {
    summaryMessage = `Güçlü sınav temposu! ${touredRecoveredCount > 0 ? `Turlama stratejisiyle 2. turda +${touredRecoveredCount} doğru kazandın.` : 'Hem doğruluk hem soru başı hız dengede.'}`;
  }

  return {
    id: `tempo-${now.getTime()}`,
    createdAt: now.toISOString(),
    subjectFilter,
    totalQuestions: deck.length,
    correctCount,
    wrongCount,
    blankCount,
    netScore,
    totalDurationSec,
    targetDurationSec,
    touredCount,
    touredRecoveredCount,
    overallBottleneck,
    summaryMessage,
    subjectDiagnostics,
  };
}

function tempoStorageKey(userUid: string): string {
  return `timecoach_exam_tempo_v1_${userUid || 'local-user'}`;
}

export function readExamTempoHistory(userUid: string): TempoSimulationSession[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(tempoStorageKey(userUid));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as TempoSimulationSession[]) : [];
  } catch {
    return [];
  }
}

export function saveExamTempoSession(
  userUid: string,
  session: TempoSimulationSession
): TempoSimulationSession[] {
  const existing = readExamTempoHistory(userUid).filter((s) => s.id !== session.id);
  const next = [session, ...existing].slice(0, 15);
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(tempoStorageKey(userUid), JSON.stringify(next));
    } catch {
      // Depolama kotası aşımında sessiz geç
    }
  }
  return next;
}
