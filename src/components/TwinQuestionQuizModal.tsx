// src/components/TwinQuestionQuizModal.tsx
// Özellik 15: Hata Kutusu Fotoğraftan OCR + Adım Adım Çözüm + İkiz Soru (Soru Değişimi) + Mini Quiz Modalı.
// Statik placeholder yerine gerçek AI (ai-twin-question) ve etkileşimli ikiz soru quizi sunar.

import { useCallback, useEffect, useState } from 'react';
import {
  BookOpenCheck,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  RefreshCw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type {
  MiniQuizResult,
  MistakeCard,
  MistakeReason,
  TwinQuestionItem,
} from '../types/timecoach';
import { callTwinQuestionAi } from '../lib/v2Service';
import { MISTAKE_REASON_LABELS } from '../utils/academicFeatures';
import { RecallQualityButtons } from './SpacedRepetitionQueue';

interface TwinQuestionQuizModalProps {
  card: MistakeCard | null;
  hasActiveAiProvider: boolean;
  onSaveTwinFields: (
    cardId: string,
    updates: {
      ocrText?: string | null;
      solutionSteps?: string[];
      twinQuestion?: TwinQuestionItem | null;
    }
  ) => void;
  onReviewSM2?: (cardId: string, quality: 1 | 3 | 5) => Promise<unknown>;
  onGenerateMiniQuiz?: (params: {
    dersAdi: string;
    konu: string;
    notMetni?: string;
    hataNedeni?: MistakeReason;
    useAi?: boolean;
  }) => Promise<MiniQuizResult>;
  onClose: () => void;
}

export function TwinQuestionQuizModal({
  card,
  hasActiveAiProvider,
  onSaveTwinFields,
  onReviewSM2,
  onGenerateMiniQuiz,
  onClose,
}: TwinQuestionQuizModalProps) {
  const [activeTab, setActiveTab] = useState<'twin' | 'steps' | 'flashcard'>('twin');
  const [ocrText, setOcrText] = useState<string>('');
  const [solutionSteps, setSolutionSteps] = useState<string[]>([]);
  const [twinQuestion, setTwinQuestion] = useState<TwinQuestionItem | null>(null);
  const [twinSource, setTwinSource] = useState<'ai' | 'fallback'>('ai');
  const [isLoadingTwin, setIsLoadingTwin] = useState(false);
  const [twinError, setTwinError] = useState<string | null>(null);
  const [pickedTwinOpt, setPickedTwinOpt] = useState<number | null>(null);

  // Flashcard & 3'lü mini quiz bölümü
  const [isFlipped, setIsFlipped] = useState(false);
  const [miniQuiz, setMiniQuiz] = useState<MiniQuizResult | null>(null);
  const [miniAnswers, setMiniAnswers] = useState<Record<string, number>>({});
  const [isLoadingMini, setIsLoadingMini] = useState(false);
  const [sm2Rated, setSm2Rated] = useState(false);

  const generateTwinPayload = useCallback(
    async (targetCard: MistakeCard) => {
      setIsLoadingTwin(true);
      setTwinError(null);
      setPickedTwinOpt(null);
      try {
        let imageBase64: string | undefined;
        let mimeType: string | undefined;
        if (targetCard.gorselUrl && targetCard.gorselUrl.startsWith('data:')) {
          const commaIdx = targetCard.gorselUrl.indexOf(',');
          const header = targetCard.gorselUrl.slice(5, commaIdx);
          mimeType = header.split(';')[0] || 'image/png';
          imageBase64 = targetCard.gorselUrl.slice(commaIdx + 1);
        }

        const res = await callTwinQuestionAi({
          subject: targetCard.dersAdi,
          topic: targetCard.konu,
          noteText: targetCard.notMetni,
          imageBase64,
          mimeType,
        });
        setOcrText(res.ocrText);
        setSolutionSteps(res.solutionSteps);
        setTwinQuestion(res.twinQuestion);
        setTwinSource(res.source);

        onSaveTwinFields(targetCard.id, {
          ocrText: res.ocrText,
          solutionSteps: res.solutionSteps,
          twinQuestion: res.twinQuestion,
        });
      } catch (err) {
        setTwinError(err instanceof Error ? err.message : 'İkiz soru üretilemedi.');
      } finally {
        setIsLoadingTwin(false);
      }
    },
    [onSaveTwinFields]
  );

  useEffect(() => {
    if (!card) return;
    setActiveTab('twin');
    setPickedTwinOpt(null);
    setIsFlipped(false);
    setMiniAnswers({});
    setSm2Rated(false);

    if (card.twinQuestion && card.solutionSteps && card.solutionSteps.length > 0) {
      setOcrText(card.ocrText ?? '');
      setSolutionSteps(card.solutionSteps);
      setTwinQuestion(card.twinQuestion);
      setTwinSource('ai');
    } else {
      void generateTwinPayload(card);
    }

    if (onGenerateMiniQuiz) {
      setIsLoadingMini(true);
      void onGenerateMiniQuiz({
        dersAdi: card.dersAdi,
        konu: card.konu,
        notMetni: card.notMetni,
        hataNedeni: card.hataNedeni,
        useAi: hasActiveAiProvider,
      })
        .then((res) => setMiniQuiz(res))
        .catch(() => setMiniQuiz(null))
        .finally(() => setIsLoadingMini(false));
    }
  }, [card?.id]);

  useEffect(() => {
    if (!card) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [card, onClose]);

  if (!card) return null;

  const isTwinCorrect =
    twinQuestion !== null && pickedTwinOpt !== null && pickedTwinOpt === twinQuestion.correct_index;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="twin-quiz-modal-title"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
      >
        <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />

        <div className="sticky top-0 z-10 flex items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 dark:border-[#1f2633] dark:bg-[#11161f]">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-sky-800 dark:text-sky-300">
              İkiz Soru &amp; Adım Adım Çözüm · {card.dersAdi} · {MISTAKE_REASON_LABELS[card.hataNedeni]}
            </p>
            <h2
              id="twin-quiz-modal-title"
              className="mt-0.5 truncate font-display text-lg font-bold text-slate-900 dark:text-white"
            >
              {card.konu}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="İkiz soru penceresini kapat"
            className="inline-flex min-h-[40px] min-w-[40px] shrink-0 items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-5 sm:p-6">
          <div
            role="tablist"
            aria-label="Soru çalışma sekmeleri"
            className="inline-flex flex-wrap gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'twin'}
              onClick={() => setActiveTab('twin')}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'twin'
                  ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              İkiz Soru (Soru Değişimi)
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'steps'}
              onClick={() => setActiveTab('steps')}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'steps'
                  ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              OCR &amp; Adım Adım Çözüm
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'flashcard'}
              onClick={() => setActiveTab('flashcard')}
              className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                activeTab === 'flashcard'
                  ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                  : 'text-slate-700 dark:text-slate-300'
              }`}
            >
              Flashcard &amp; 3&apos;lü Quiz
            </button>
          </div>

          {twinSource === 'fallback' && !isLoadingTwin && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
              <span>Kural tabanlı ikiz soru yedeği yüklendi.</span>
              <button
                type="button"
                onClick={() => void generateTwinPayload(card)}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                AI İle Yeniden Üret
              </button>
            </div>
          )}

          {twinError && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200">
              <span>{twinError}</span>
              <button
                type="button"
                onClick={() => void generateTwinPayload(card)}
                className="font-semibold underline"
              >
                Tekrar Dene
              </button>
            </div>
          )}

          {activeTab === 'twin' && (
            <section className="space-y-4">
              <div className="flex items-center justify-between">
                <p className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                  Aynı kazanımı ölçen yeni değerlerle üretilmiş ikiz soru:
                </p>
                <button
                  type="button"
                  disabled={isLoadingTwin}
                  onClick={() => void generateTwinPayload(card)}
                  className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-300 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900 hover:bg-sky-100 disabled:opacity-50 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-200"
                >
                  {isLoadingTwin ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                  ) : (
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  Yeni İkiz Soru Üret
                </button>
              </div>

              {isLoadingTwin || !twinQuestion ? (
                <div className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 p-8 text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300">
                  <Loader2 className="h-4 w-4 animate-spin text-sky-600" aria-hidden="true" />
                  Görsel/not analiz edilip yeni ikiz soru üretiliyor...
                </div>
              ) : (
                <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
                  <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
                    {twinQuestion.q}
                  </p>
                  <div className="space-y-2">
                    {twinQuestion.options.map((opt, idx) => {
                      const answered = pickedTwinOpt !== null;
                      const isRight = idx === twinQuestion.correct_index;
                      const isPicked = pickedTwinOpt === idx;
                      let cls =
                        'border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200';
                      if (answered) {
                        if (isRight) {
                          cls =
                            'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-200';
                        } else if (isPicked) {
                          cls =
                            'border-red-400 bg-red-50 text-red-950 dark:border-red-500/60 dark:bg-red-950/40 dark:text-red-200';
                        }
                      }
                      return (
                        <button
                          key={idx}
                          type="button"
                          onClick={() => setPickedTwinOpt(idx)}
                          className={`flex min-h-[42px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-2 text-left text-xs font-medium transition-colors ${cls}`}
                        >
                          <span>{opt}</span>
                          {answered && isRight && (
                            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          )}
                          {answered && isPicked && !isRight && (
                            <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                          )}
                        </button>
                      );
                    })}
                  </div>
                  {pickedTwinOpt !== null && (
                    <p
                      className={`rounded-lg px-3 py-2 text-xs leading-relaxed ${
                        isTwinCorrect
                          ? 'bg-emerald-50 text-emerald-900 dark:bg-emerald-950/35 dark:text-emerald-200'
                          : 'bg-amber-50 text-amber-950 dark:bg-amber-950/35 dark:text-amber-200'
                      }`}
                    >
                      <strong>{isTwinCorrect ? 'Doğru! ' : 'Açıklama: '}</strong>
                      {twinQuestion.explanation}
                    </p>
                  )}
                </div>
              )}
            </section>
          )}

          {activeTab === 'steps' && (
            <section className="space-y-4">
              {card.gorselUrl && (
                <img
                  src={card.gorselUrl}
                  alt={`${card.dersAdi} soru fotoğrafı`}
                  className="max-h-48 w-full rounded-xl border border-slate-200 object-contain dark:border-[#1f2633]"
                />
              )}

              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#07090d]">
                <p className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                  OCR ile Çıkarılan Soru Metni
                </p>
                <p className="text-xs leading-relaxed text-slate-700 whitespace-pre-wrap dark:text-slate-300">
                  {ocrText || card.notMetni}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#0d1017]">
                <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300">
                  <BookOpenCheck className="h-4 w-4" aria-hidden="true" />
                  Adım Adım Çözüm Rehberi
                </p>
                {solutionSteps.length === 0 ? (
                  <p className="text-xs text-slate-500">Çözüm adımları hazırlanıyor...</p>
                ) : (
                  <ol className="space-y-2 list-decimal list-inside text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                    {solutionSteps.map((step, i) => (
                      <li key={i} className="rounded-lg bg-slate-50 px-3 py-2 dark:bg-[#11161f]">
                        {step}
                      </li>
                    ))}
                  </ol>
                )}
              </div>
            </section>
          )}

          {activeTab === 'flashcard' && (
            <section className="space-y-4">
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 dark:border-[#1f2633] dark:bg-[#07090d]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                    {isFlipped ? 'Arka Yüz · Çözüm Notu' : 'Ön Yüz · İpucu'}
                  </span>
                  <button
                    type="button"
                    onClick={() => setIsFlipped((v) => !v)}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-sky-700 bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-900 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-300"
                  >
                    {isFlipped ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                        Gizle
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                        Cevabı Göster
                      </>
                    )}
                  </button>
                </div>
                <p className="mt-3 text-xs leading-relaxed text-slate-800 dark:text-slate-200">
                  {isFlipped
                    ? card.notMetni
                    : card.ipucu || `${card.konu} için ana formülü veya soru kökündeki sınırı hatırla.`}
                </p>
              </div>

              {isLoadingMini ? (
                <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
                  <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                  3 soruluk pekiştirme hazırlanıyor...
                </div>
              ) : (
                miniQuiz && (
                  <div className="space-y-3">
                    {miniQuiz.questions.map((q, qIdx) => {
                      const picked = miniAnswers[q.id];
                      const answered = picked !== undefined;
                      return (
                        <div
                          key={q.id}
                          className="rounded-xl border border-slate-200 bg-white p-4 space-y-2.5 dark:border-[#1f2633] dark:bg-[#0d1017]"
                        >
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {qIdx + 1}. {q.soru}
                          </p>
                          <div className="space-y-1.5">
                            {q.secenekler.map((opt, idx) => {
                              const right = idx === q.dogruIndex;
                              const sel = picked === idx;
                              let cls =
                                'border-slate-200 bg-slate-50 text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200';
                              if (answered && right) {
                                cls =
                                  'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-200';
                              } else if (answered && sel) {
                                cls =
                                  'border-red-400 bg-red-50 text-red-950 dark:border-red-500/60 dark:bg-red-950/40 dark:text-red-200';
                              }
                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  onClick={() =>
                                    setMiniAnswers((prev) => ({ ...prev, [q.id]: idx }))
                                  }
                                  className={`flex min-h-[38px] w-full items-center justify-between rounded-lg border px-3 py-1.5 text-left text-xs ${cls}`}
                                >
                                  <span>{opt}</span>
                                </button>
                              );
                            })}
                          </div>
                          {answered && (
                            <p className="text-[11px] text-slate-600 dark:text-slate-300">
                              {q.aciklama}
                            </p>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )
              )}
            </section>
          )}

          {/* Alt Kısım: SM-2 Zorluk Puanla ve Kapat */}
          <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4 dark:border-[#1f2633]">
            {onReviewSM2 ? (
              <div className="space-y-1">
                <p className="text-[11px] font-semibold text-slate-600 dark:text-slate-300">
                  {sm2Rated
                    ? 'SM-2 aralığı güncellendi ve 15 dk tekrar planlandı.'
                    : 'Bu soruyu hatırlama kolaylığını puanla:'}
                </p>
                <RecallQualityButtons
                  disabled={sm2Rated}
                  onSelect={(q) => {
                    void onReviewSM2(card.id, q).then(() => setSm2Rated(true));
                  }}
                />
              </div>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-900 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-100"
            >
              Kapat
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
