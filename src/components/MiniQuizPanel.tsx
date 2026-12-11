// src/components/MiniQuizPanel.tsx
// Madde 5: Aktif Geri Çağırma (Flashcard & 3 Soruluk Mini Quiz) ve Konu Pekiştirme Paneli.

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { MiniQuizResult, MistakeReason } from '../types/timecoach';
import { MISTAKE_REASON_LABELS } from '../utils/academicFeatures';

interface MiniQuizPanelProps {
  isOpen: boolean;
  dersAdi: string;
  konu: string;
  notMetni?: string;
  hataNedeni?: MistakeReason;
  gorselUrl?: string | null;
  hasActiveAiProvider: boolean;
  canAdvanceStage?: boolean;
  stageLabel?: string;
  onGenerateMiniQuiz: (params: {
    dersAdi: string;
    konu: string;
    notMetni?: string;
    hataNedeni?: MistakeReason;
    useAi?: boolean;
  }) => Promise<MiniQuizResult>;
  onAdvanceStage?: () => void;
  onClose: () => void;
}

export function MiniQuizPanel({
  isOpen,
  dersAdi,
  konu,
  notMetni,
  hataNedeni,
  gorselUrl,
  hasActiveAiProvider,
  canAdvanceStage = false,
  stageLabel,
  onGenerateMiniQuiz,
  onAdvanceStage,
  onClose,
}: MiniQuizPanelProps) {
  const [isFlipped, setIsFlipped] = useState(false);
  const [quiz, setQuiz] = useState<MiniQuizResult | null>(null);
  const [selectedAnswers, setSelectedAnswers] = useState<Record<string, number>>({});
  const [isLoading, setIsLoading] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);
  const [stageAdvanced, setStageAdvanced] = useState(false);

  const loadQuiz = useCallback(
    async (useAi: boolean) => {
      setQuizError(null);
      setIsLoading(true);
      setSelectedAnswers({});
      try {
        const result = await onGenerateMiniQuiz({
          dersAdi,
          konu,
          notMetni,
          hataNedeni,
          useAi,
        });
        setQuiz(result);
      } catch (err) {
        setQuizError(err instanceof Error ? err.message : 'Mini quiz üretilemedi.');
      } finally {
        setIsLoading(false);
      }
    },
    [dersAdi, hataNedeni, konu, notMetni, onGenerateMiniQuiz]
  );

  useEffect(() => {
    if (!isOpen) return;
    setIsFlipped(false);
    setStageAdvanced(false);
    void loadQuiz(false);
  }, [isOpen, loadQuiz]);

  useEffect(() => {
    if (!isOpen) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const questions = quiz?.questions ?? [];
  const answeredCount = questions.filter((q) => selectedAnswers[q.id] !== undefined).length;
  const correctCount = questions.filter(
    (q) => selectedAnswers[q.id] === q.dogruIndex
  ).length;
  const allAnswered = questions.length > 0 && answeredCount === questions.length;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="mini-quiz-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
      >
        <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />

        {/* Üst Başlık */}
        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-[#1f2633] dark:bg-[#11161f]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-300">
              Aktif Geri Çağırma · {dersAdi}
              {hataNedeni ? ` · ${MISTAKE_REASON_LABELS[hataNedeni]}` : ''}
            </p>
            <h2
              id="mini-quiz-modal-title"
              className="mt-0.5 font-display text-lg font-bold text-slate-900 dark:text-white truncate"
            >
              {konu}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Pekiştirme penceresini kapat"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-6 p-5 sm:p-6">
          {/* Bölüm 1: Flashcard (Çift Yüzlü Bilgi Kartı) */}
          <section
            aria-label="Flashcard kartı"
            className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#07090d]"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                {isFlipped ? 'Kartın Arka Yüzü · Çözüm Notu' : 'Kartın Ön Yüzü · Hatırlama İpucu'}
              </span>
              <button
                type="button"
                onClick={() => setIsFlipped((v) => !v)}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-sky-700 bg-sky-50 px-3 py-1.5 text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-300"
              >
                {isFlipped ? (
                  <>
                    <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    Notu Gizle
                  </>
                ) : (
                  <>
                    <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    Cevabı / Çözüm Notunu Göster
                  </>
                )}
              </button>
            </div>

            {!isFlipped ? (
              <div className="mt-3 space-y-2 text-xs text-slate-700 dark:text-slate-300">
                <p className="font-medium text-slate-900 dark:text-white">
                  "{konu}" konusunda dikkat edeceğin ana kuralı zihninden geçir, ardından kartı çevirip kendi notunla karşılaştır.
                </p>
                {stageLabel && (
                  <p className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                    Tekrar Aşaması: {stageLabel}
                  </p>
                )}
              </div>
            ) : (
              <div className="mt-3 space-y-3">
                <p className="rounded-lg border border-slate-200 bg-white p-3 text-xs leading-relaxed text-slate-800 whitespace-pre-wrap dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-200">
                  {notMetni?.trim()
                    ? notMetni
                    : `${dersAdi} — ${konu}: Temel formülü ve soru kökündeki kritik koşulu kontrol ederek ilerle.`}
                </p>
                {gorselUrl && (
                  <img
                    src={gorselUrl}
                    alt={`${dersAdi} soru kartı görseli`}
                    className="max-h-48 w-full rounded-lg border border-slate-200 object-contain dark:border-[#1f2633]"
                  />
                )}
              </div>
            )}
          </section>

          {/* Bölüm 2: 3 Soruluk Mini Quiz */}
          <section aria-label="3 Soruluk Mini Quiz" className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                  3 Soruluk Aktif Pekiştirme Quizi
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {quiz?.source === 'ai'
                    ? `AI üretimi (${quiz.modelUsed || 'seçili model'})`
                    : 'Kart notuna göre anında üretilen çevrimdışı pekiştirme soruları'}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  disabled={isLoading}
                  onClick={() => void loadQuiz(false)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-800 hover:bg-slate-100 disabled:opacity-60 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Kart Notundan Quiz
                </button>
                <button
                  type="button"
                  disabled={isLoading || !hasActiveAiProvider}
                  onClick={() => void loadQuiz(true)}
                  title={
                    hasActiveAiProvider
                      ? 'Seçili AI modelinle konuya özel yeni sorular üret'
                      : 'AI soruları için Profilim sekmesinden bir sağlayıcı bağlayın'
                  }
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-50"
                >
                  {isLoading ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  AI ile Üret
                </button>
              </div>
            </div>

            {quizError && (
              <p
                role="alert"
                className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
              >
                {quizError}
              </p>
            )}

            {isLoading && questions.length === 0 ? (
              <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-8 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
                <Loader2 className="h-4 w-4 animate-spin text-sky-700" aria-hidden="true" />
                Mini quiz hazırlanıyor...
              </div>
            ) : (
              <div className="space-y-4">
                {questions.map((q, qIdx) => {
                  const picked = selectedAnswers[q.id];
                  const isAnswered = picked !== undefined;
                  const isCorrect = picked === q.dogruIndex;
                  return (
                    <article
                      key={q.id}
                      className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017]"
                    >
                      <p className="text-xs font-semibold leading-relaxed text-slate-900 dark:text-white">
                        {qIdx + 1}. {q.soru}
                      </p>
                      <div className="grid grid-cols-1 gap-2">
                        {q.secenekler.map((opt, optIdx) => {
                          const isSelected = picked === optIdx;
                          const isRightChoice = optIdx === q.dogruIndex;
                          let style =
                            'border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-sky-500/50';
                          if (isAnswered) {
                            if (isRightChoice) {
                              style =
                                'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-200';
                            } else if (isSelected) {
                              style =
                                'border-red-400 bg-red-50 text-red-950 dark:border-red-500/60 dark:bg-red-950/40 dark:text-red-200';
                            }
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() =>
                                setSelectedAnswers((prev) => ({
                                  ...prev,
                                  [q.id]: optIdx,
                                }))
                              }
                              className={`flex min-h-[40px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${style}`}
                            >
                              <span>{opt}</span>
                              {isAnswered && isRightChoice && (
                                <CheckCircle2
                                  className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400"
                                  aria-hidden="true"
                                />
                              )}
                              {isAnswered && isSelected && !isRightChoice && (
                                <XCircle
                                  className="h-4 w-4 shrink-0 text-red-600 dark:text-red-400"
                                  aria-hidden="true"
                                />
                              )}
                            </button>
                          );
                        })}
                      </div>
                      {isAnswered && (
                        <p
                          className={`rounded-lg px-3 py-2 text-[11px] leading-relaxed ${
                            isCorrect
                              ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-200'
                              : 'bg-amber-50 text-amber-950 dark:bg-amber-950/30 dark:text-amber-200'
                          }`}
                        >
                          {q.aciklama}
                        </p>
                      )}
                    </article>
                  );
                })}
              </div>
            )}

            {/* Skor ve 3-7-21 Tekrar İlerletme Aksiyonu */}
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="font-mono-tabular text-xs font-semibold text-slate-800 dark:text-slate-200">
                {allAnswered
                  ? `Sonuç: ${correctCount} / ${questions.length} Doğru`
                  : `Yanıtlanan: ${answeredCount} / ${questions.length}`}
              </p>

              <div className="flex flex-wrap items-center gap-2">
                {canAdvanceStage && onAdvanceStage && (
                  <button
                    type="button"
                    disabled={stageAdvanced}
                    onClick={() => {
                      onAdvanceStage();
                      setStageAdvanced(true);
                    }}
                    className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-800 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-900 disabled:opacity-60"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    {stageAdvanced
                      ? 'Tekrar Aşaması İlerletildi'
                      : 'Tekrar Aşamasını İlerlet (3→7→21)'}
                  </button>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                >
                  Kapat
                </button>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
}
