// src/components/SpacedRepetitionQueue.tsx
// Özellik 4: SM-2 Aralıklı Tekrar Kuyruğu + Zor (1) / Orta (3) / Kolay (5) değerlendirme butonları
// ve yaklaşan sınav sıkıştırma göstergesi.

import { useMemo, useState } from 'react';
import { CalendarClock, CheckCircle2, Flame, Loader2, Sparkles } from 'lucide-react';
import type { ExamCalendarEvent, MistakeCard } from '../types/timecoach';
import { findNearestExamDateForSubject } from '../lib/sm2';
import { toYmdLocal } from '../utils/academicFeatures';

interface RecallQualityButtonsProps {
  disabled?: boolean;
  onSelect: (quality: 1 | 3 | 5) => void;
}

export function RecallQualityButtons({ disabled = false, onSelect }: RecallQualityButtonsProps) {
  return (
    <div
      role="group"
      aria-label="SM-2 hatırlama kalitesi puanla"
      className="flex flex-wrap items-center gap-1.5"
    >
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(1)}
        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-300 bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-900 hover:bg-red-100 disabled:opacity-50 dark:border-red-500/40 dark:bg-red-950/35 dark:text-red-200"
      >
        Zor (1)
        <span className="font-normal opacity-80">· 1g</span>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(3)}
        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-900 hover:bg-amber-100 disabled:opacity-50 dark:border-amber-500/40 dark:bg-amber-950/35 dark:text-amber-200"
      >
        Orta (3)
        <span className="font-normal opacity-80">· SM-2</span>
      </button>
      <button
        type="button"
        disabled={disabled}
        onClick={() => onSelect(5)}
        className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-emerald-300 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-900 hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-500/40 dark:bg-emerald-950/35 dark:text-emerald-200"
      >
        Kolay (5)
        <span className="font-normal opacity-80">· Uzun</span>
      </button>
    </div>
  );
}

interface SpacedRepetitionQueueProps {
  cards: MistakeCard[];
  examEvents?: ExamCalendarEvent[];
  onReviewSM2: (cardId: string, quality: 1 | 3 | 5) => Promise<unknown>;
  onOpenTwinQuiz: (card: MistakeCard) => void;
}

export function SpacedRepetitionQueue({
  cards,
  examEvents = [],
  onReviewSM2,
  onOpenTwinQuiz,
}: SpacedRepetitionQueueProps) {
  const [busyCardId, setBusyCardId] = useState<string | null>(null);
  const todayYmd = toYmdLocal(new Date());

  const dueCards = useMemo(() => {
    return cards
      .filter((c) => c.stage < 3 && c.nextReviewDate <= todayYmd)
      .sort((a, b) => a.nextReviewDate.localeCompare(b.nextReviewDate));
  }, [cards, todayYmd]);

  const upcomingCount = useMemo(
    () => cards.filter((c) => c.stage < 3 && c.nextReviewDate > todayYmd).length,
    [cards, todayYmd]
  );

  const handleRate = async (cardId: string, quality: 1 | 3 | 5) => {
    if (busyCardId) return;
    setBusyCardId(cardId);
    try {
      await onReviewSM2(cardId, quality);
    } finally {
      setBusyCardId(null);
    }
  };

  return (
    <section
      aria-label="SM-2 Bugünkü Tekrar Kuyruğu"
      className="overflow-hidden rounded-2xl border border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#11161f]"
    >
      <div className="h-[2px] w-full bg-emerald-500" aria-hidden="true" />
      <div className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              <CalendarClock className="h-3.5 w-3.5" aria-hidden="true" />
              SM-2 Akıllı Tekrar Kuyruğu
            </p>
            <h3 className="mt-0.5 font-display text-base font-bold text-slate-900 dark:text-white">
              Bugün Tekrarı Gelen Kartlar ({dueCards.length})
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300">
              Hatırlama zorluğunu puanla; sistem bir sonraki tekrar tarihini otomatik ayarlasın ve programına 15 dk blok eklesin.
            </p>
          </div>
          <span className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 font-mono-tabular text-xs font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200">
            Yaklaşan Kuyruk: {upcomingCount} kart
          </span>
        </div>

        {dueCards.length === 0 ? (
          <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 text-xs text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-950/20 dark:text-emerald-200">
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            <span>
              Bugün için SM-2 kuyruğundaki tüm tekrarların tamamlandı! Aşağıdaki kartlardan istediğin zaman ikiz soru pratiği yapabilirsin.
            </span>
          </div>
        ) : (
          <div className="space-y-2.5">
            {dueCards.slice(0, 4).map((card) => {
              const nearestExam = findNearestExamDateForSubject(card.dersAdi, examEvents);
              let daysToExam: number | null = null;
              if (nearestExam) {
                const [ty, tm, td] = todayYmd.split('-').map(Number);
                const [ey, em, ed] = nearestExam.split('-').map(Number);
                const diff = Math.round(
                  (Date.UTC(ey, (em || 1) - 1, ed || 1) - Date.UTC(ty, (tm || 1) - 1, td || 1)) /
                    (1000 * 60 * 60 * 24)
                );
                if (diff >= 0 && diff <= 7) daysToExam = diff;
              }

              return (
                <div
                  key={card.id}
                  className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/80 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#1f2633] dark:bg-[#07090d]"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                      <span className="text-sky-800 dark:text-sky-400">{card.dersAdi}</span>
                      <span className="text-slate-400">·</span>
                      <span className="font-mono-tabular text-slate-600 dark:text-slate-300">
                        EF {(card.easeFactor ?? 2.5).toFixed(2)} · {card.intervalDays ?? 1}g aralık
                      </span>
                      {daysToExam !== null && (
                        <span className="inline-flex items-center gap-1 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-900 dark:bg-amber-950/60 dark:text-amber-200">
                          <Flame className="h-3 w-3" aria-hidden="true" />
                          Sınava {daysToExam} gün · Sıkıştırılmış
                        </span>
                      )}
                    </div>
                    <p className="truncate text-xs font-bold text-slate-900 dark:text-white">
                      {card.konu}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onOpenTwinQuiz(card)}
                      className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-sky-300 bg-sky-50 px-2.5 py-1 text-[11px] font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-200"
                    >
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      İkiz Soru
                    </button>
                    {busyCardId === card.id ? (
                      <span className="inline-flex items-center gap-1 px-2 text-xs text-slate-500">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                        Planlanıyor...
                      </span>
                    ) : (
                      <RecallQualityButtons onSelect={(q) => void handleRate(card.id, q)} />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
