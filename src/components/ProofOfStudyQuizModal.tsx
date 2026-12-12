// src/components/ProofOfStudyQuizModal.tsx
// Özellik 8: Kanıtlı Odak Kilidi — Oturum bitiminde 3 soruluk mini quiz;
// 2/3 ve üzeri başarıda +50 XP ve "Kanıtlanmış Odak" rozeti verir; başarısızsa +5 dk ek çalışma veya yeni sorular sunar.

import { useCallback, useEffect, useState } from 'react';
import {
  Award,
  CheckCircle2,
  ClockPlus,
  Loader2,
  RefreshCw,
  ShieldCheck,
  XCircle,
} from 'lucide-react';
import type { ProofQuizQuestionItem } from '../types/timecoach';
import { callProofQuizAi } from '../lib/v2Service';

interface ProofOfStudyQuizModalProps {
  isOpen: boolean;
  subject: string;
  topic?: string | null;
  durationMin: number;
  preferEdge?: boolean;
  onPassed: (awardedXp: number) => void;
  onReturnToExtraStudy: () => void;
  onClose: () => void;
}

export function ProofOfStudyQuizModal({
  isOpen,
  subject,
  topic,
  durationMin,
  preferEdge = false,
  onPassed,
  onReturnToExtraStudy,
  onClose,
}: ProofOfStudyQuizModalProps) {
  const [questions, setQuestions] = useState<ProofQuizQuestionItem[]>([]);
  const [source, setSource] = useState<'ai' | 'fallback'>('ai');
  const [loading, setLoading] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [submitted, setSubmitted] = useState(false);

  const loadQuestions = useCallback(async () => {
    setLoading(true);
    setAnswers({});
    setSubmitted(false);
    const res = await callProofQuizAi({
      subject,
      topic,
      durationMin,
      preferEdge,
    });
    setQuestions(res.questions);
    setSource(res.source);
    setLoading(false);
  }, [durationMin, preferEdge, subject, topic]);

  useEffect(() => {
    if (!isOpen) return;
    void loadQuestions();
  }, [isOpen, loadQuestions]);

  if (!isOpen) return null;

  const answeredCount = questions.filter((_, idx) => answers[idx] !== undefined).length;
  const allAnswered = questions.length > 0 && answeredCount === questions.length;
  const correctCount = questions.filter(
    (q, idx) => answers[idx] === q.correct_index
  ).length;
  const passed = submitted && correctCount >= 2;
  const failed = submitted && correctCount < 2;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="proof-quiz-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
    >
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]">
        <div className="h-[2px] w-full bg-emerald-500" aria-hidden="true" />

        <div className="border-b border-slate-200 px-6 py-4 dark:border-[#1f2633]">
          <p className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            Kanıtlı Odak Kilidi · 3 Soru Doğrulama
          </p>
          <h2
            id="proof-quiz-title"
            className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white"
          >
            {subject} {topic ? `— ${topic}` : ''}
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-300">
            En az 2/3 doğru yaparak oturumu &ldquo;Kanıtlanmış Odak (+50 XP)&rdquo; rozetiyle tamamla.
          </p>
        </div>

        <div className="p-6 space-y-5">
          {source === 'fallback' && !loading && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
              <span>Yerel doğrulama soruları yüklendi.</span>
              <button
                type="button"
                onClick={() => void loadQuestions()}
                className="inline-flex items-center gap-1 font-semibold underline"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                AI İle Yeniden Dene
              </button>
            </div>
          )}

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-10 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin text-emerald-600" aria-hidden="true" />
              <span>Çalıştığın konuya özel 3 doğrulama sorusu hazırlanıyor...</span>
            </div>
          ) : (
            <div className="space-y-4">
              {questions.map((q, qIdx) => {
                const picked = answers[qIdx];
                return (
                  <article
                    key={qIdx}
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 dark:border-[#1f2633] dark:bg-[#07090d]"
                  >
                    <p className="text-xs font-semibold leading-relaxed text-slate-900 dark:text-white">
                      {qIdx + 1}. {q.q}
                    </p>
                    <div className="space-y-1.5">
                      {q.options.map((opt, optIdx) => {
                        const isPicked = picked === optIdx;
                        const isRight = optIdx === q.correct_index;
                        let cls =
                          'border-slate-200 bg-white text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200';
                        if (submitted) {
                          if (isRight) {
                            cls =
                              'border-emerald-500 bg-emerald-50 text-emerald-950 dark:border-emerald-500/60 dark:bg-emerald-950/40 dark:text-emerald-200';
                          } else if (isPicked) {
                            cls =
                              'border-red-400 bg-red-50 text-red-950 dark:border-red-500/60 dark:bg-red-950/40 dark:text-red-200';
                          }
                        } else if (isPicked) {
                          cls =
                            'border-sky-600 bg-sky-50 text-sky-950 dark:border-sky-500 dark:bg-[#102538] dark:text-sky-200';
                        }

                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={submitted}
                            onClick={() => setAnswers((prev) => ({ ...prev, [qIdx]: optIdx }))}
                            className={`flex min-h-[38px] w-full items-center justify-between gap-2 rounded-lg border px-3 py-1.5 text-left text-xs font-medium transition-colors ${cls}`}
                          >
                            <span>{opt}</span>
                            {submitted && isRight && (
                              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                            )}
                            {submitted && isPicked && !isRight && (
                              <XCircle className="h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                    {submitted && (
                      <p className="rounded-lg bg-white px-3 py-2 text-[11px] text-slate-700 dark:bg-[#11161f] dark:text-slate-300">
                        {q.explanation}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}

          {passed && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-2 dark:border-emerald-500/45 dark:bg-emerald-950/30">
              <p className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-900 dark:text-emerald-200">
                <Award className="h-4 w-4" aria-hidden="true" />
                Kanıtlanmış Odak (+50 XP) · {correctCount}/3 Doğru
              </p>
              <p className="text-xs text-emerald-800 dark:text-emerald-300">
                Çalıştığın konuyu doğruladın. +50 XP liderlik puanına eklendi!
              </p>
            </div>
          )}

          {failed && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-4 space-y-2 dark:border-amber-500/45 dark:bg-amber-950/30">
              <p className="text-sm font-bold text-amber-950 dark:text-amber-200">
                Skor: {correctCount}/3 · En az 2 doğru gerekiyor
              </p>
              <p className="text-xs text-amber-900 dark:text-amber-300">
                Yukarıdaki açıklamaları inceleyip 3 yeni soruyla tekrar deneyebilir veya 5 dakika daha odaklanarak pekiştirebilirsin.
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 dark:border-[#1f2633]">
            {!submitted ? (
              <>
                <button
                  type="button"
                  onClick={onClose}
                  className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-300"
                >
                  Vazgeç
                </button>
                <button
                  type="button"
                  disabled={!allAnswered || loading}
                  onClick={() => setSubmitted(true)}
                  className="min-h-[40px] rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-50"
                >
                  Yanıtları Doğrula ({answeredCount}/3)
                </button>
              </>
            ) : passed ? (
              <button
                type="button"
                onClick={() => onPassed(50)}
                className="ml-auto inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                <Award className="h-4 w-4" aria-hidden="true" />
                Onayla ve Molaya Geç (+50 XP)
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={onReturnToExtraStudy}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-amber-400 bg-amber-50 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200"
                >
                  <ClockPlus className="h-4 w-4" aria-hidden="true" />
                  +5 Dk Ek Çalışmaya Dön
                </button>
                <button
                  type="button"
                  onClick={() => void loadQuestions()}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900"
                >
                  <RefreshCw className="h-4 w-4" aria-hidden="true" />
                  3 Yeni Soru İle Tekrar Dene
                </button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
