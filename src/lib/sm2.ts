// src/lib/sm2.ts
// Saf SM-2 aralıklı tekrar algoritması + yaklaşan sınav tarihi sıkıştırması
// ve otomatik 15 dakikalık tekrar bloğu oluşturma yardımcısı.

import type { ExamCalendarEvent, MistakeCard } from '../types/timecoach';
import { addDaysYmd, toYmdLocal } from '../utils/academicFeatures';

export interface SM2CalculationInput {
  easeFactor: number;
  interval: number;
  repetitionCount: number;
  quality: 1 | 3 | 5;
  upcomingExamDate?: string | null;
  referenceDate?: Date;
}

export interface SM2CalculationResult {
  easeFactor: number;
  interval: number;
  repetitionCount: number;
  nextReviewDate: string; // YYYY-MM-DD
  compressedByExam: boolean;
  daysToExam: number | null;
}

export function calculateSM2(input: SM2CalculationInput): SM2CalculationResult {
  const ref = input.referenceDate ?? new Date();
  const baseYmd = toYmdLocal(ref);

  const prevEf = Number.isFinite(input.easeFactor) ? Math.max(1.3, input.easeFactor) : 2.5;
  const prevInterval = Number.isFinite(input.interval) ? Math.max(1, Math.round(input.interval)) : 1;
  const prevRep = Number.isFinite(input.repetitionCount) ? Math.max(0, Math.round(input.repetitionCount)) : 0;
  const q = input.quality;

  // SM-2 Ease Factor formülü: EF' = EF + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))
  let nextEf = prevEf + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02));
  nextEf = Math.max(1.3, Math.round(nextEf * 100) / 100);

  let nextRep = prevRep;
  let sm2Interval = 1;

  if (q < 3) {
    // Zor (1): sıfırla ve yarın tekrar et
    nextRep = 0;
    sm2Interval = 1;
  } else {
    nextRep = prevRep + 1;
    if (nextRep === 1) {
      sm2Interval = 1;
    } else if (nextRep === 2) {
      sm2Interval = 3;
    } else {
      sm2Interval = Math.max(1, Math.round(prevInterval * nextEf));
    }
  }

  let finalInterval = sm2Interval;
  let compressedByExam = false;
  let daysToExam: number | null = null;

  if (input.upcomingExamDate && /^\d{4}-\d{2}-\d{2}/.test(input.upcomingExamDate)) {
    const examYmd = input.upcomingExamDate.slice(0, 10);
    const [ty, tm, td] = baseYmd.split('-').map(Number);
    const [ey, em, ed] = examYmd.split('-').map(Number);
    const diffDays = Math.round(
      (Date.UTC(ey, (em || 1) - 1, ed || 1) - Date.UTC(ty, (tm || 1) - 1, td || 1)) /
        (1000 * 60 * 60 * 24)
    );
    if (diffDays >= 0 && diffDays <= 7) {
      daysToExam = diffDays;
      // 7 / 3 / 1 gün kademeli sıkıştırma:
      // <= 1 gün (sınav yarın veya bugün): aynı gün (0)
      // <= 3 gün: en fazla 1 gün
      // <= 7 gün: en fazla 3 gün
      const cap = diffDays <= 1 ? 0 : diffDays <= 3 ? 1 : 3;
      if (sm2Interval > cap) {
        finalInterval = cap;
        compressedByExam = true;
      }
    }
  }

  return {
    easeFactor: nextEf,
    interval: finalInterval,
    repetitionCount: nextRep,
    nextReviewDate: addDaysYmd(baseYmd, finalInterval),
    compressedByExam,
    daysToExam,
  };
}

export function findNearestExamDateForSubject(
  subject: string,
  examEvents: ExamCalendarEvent[],
  referenceDate: Date = new Date()
): string | null {
  const normalizedSubj = subject.trim().toLocaleLowerCase('tr-TR');
  const todayYmd = toYmdLocal(referenceDate);
  const candidates = examEvents
    .filter((ev) => {
      if (!ev.tarih || ev.tarih < todayYmd) return false;
      const evSubj = ev.dersAdi.trim().toLocaleLowerCase('tr-TR');
      return (
        evSubj === normalizedSubj ||
        evSubj.includes(normalizedSubj) ||
        normalizedSubj.includes(evSubj) ||
        evSubj === 'genel'
      );
    })
    .sort((a, b) => a.tarih.localeCompare(b.tarih));
  return candidates[0]?.tarih ?? null;
}

export function applySM2ToMistakeCard(
  card: MistakeCard,
  quality: 1 | 3 | 5,
  examEvents: ExamCalendarEvent[],
  referenceDate: Date = new Date()
): { updatedCard: MistakeCard; sm2: SM2CalculationResult } {
  const nearestExam = findNearestExamDateForSubject(card.dersAdi, examEvents, referenceDate);
  const sm2 = calculateSM2({
    easeFactor: card.easeFactor ?? 2.5,
    interval: card.intervalDays ?? 1,
    repetitionCount: card.repetitionCount ?? card.stage ?? 0,
    quality,
    upcomingExamDate: nearestExam,
    referenceDate,
  });

  const nextStage: MistakeCard['stage'] =
    quality === 1
      ? 0
      : sm2.repetitionCount >= 4 && sm2.interval >= 21
      ? 3
      : sm2.interval >= 7
      ? 2
      : 1;

  return {
    updatedCard: {
      ...card,
      easeFactor: sm2.easeFactor,
      intervalDays: sm2.interval,
      repetitionCount: sm2.repetitionCount,
      stage: nextStage,
      nextReviewDate: sm2.nextReviewDate,
      lastReviewedAt: referenceDate.toISOString(),
    },
    sm2,
  };
}

export function buildSM2ReviewStudyBlockDraft(
  card: MistakeCard,
  nextReviewDate: string,
  now: Date = new Date()
): {
  dersAdi: string;
  konuNotu: string;
  baslangicZamani: string;
  sureDk: number;
  molaDk: number;
} {
  const [y, m, d] = nextReviewDate.split('-').map(Number);
  const todayYmd = toYmdLocal(now);
  let target = new Date(y, (m || 1) - 1, d || 1, 18, 0, 0, 0);
  if (nextReviewDate === todayYmd && target.getTime() <= now.getTime()) {
    const plus30 = new Date(now.getTime() + 30 * 60 * 1000);
    if (plus30.getHours() >= 23) {
      target = new Date(y, (m || 1) - 1, d || 1, 22, 30, 0, 0);
    } else {
      target = plus30;
    }
  }
  return {
    dersAdi: card.dersAdi,
    konuNotu: `SM-2 Tekrar (15 dk): ${card.konu}`,
    baslangicZamani: target.toISOString(),
    sureDk: 15,
    molaDk: 5,
  };
}
