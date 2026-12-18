// src/components/FeynmanSummaryModal.tsx
// 2) Odak Sonu "30 Saniyelik Feynman Özeti":
// Aktif hatırlama (active recall) ile konuyu sade dille özetlemeyi ölçer,
// AI / kural tabanlı netlik puanı ve eksik nokta ipucu verip +15/+20 XP kazandırır.

import { useEffect, useRef, useState } from 'react';
import {
  Award,
  CheckCircle2,
  Lightbulb,
  Loader2,
  Mic,
  MicOff,
  RotateCcw,
  Sparkles,
  Timer,
  X,
} from 'lucide-react';
import type { FeynmanEvaluationResult } from '../types/timecoach';
import { callFeynmanEvaluateAi } from '../lib/v2Service';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';

interface FeynmanSummaryModalProps {
  isOpen: boolean;
  subject: string;
  topic?: string | null;
  onAwardXp?: (deltaXp: number, reason: string) => void;
  onClose: () => void;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  0: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike {
  results: ArrayLike<SpeechRecognitionResultLike>;
}

interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function FeynmanSummaryModal({
  isOpen,
  subject,
  topic,
  onAwardXp,
  onClose,
}: FeynmanSummaryModalProps) {
  const [summaryText, setSummaryText] = useState('');
  const [secondsLeft, setSecondsLeft] = useState(30);
  const [isEvaluating, setIsEvaluating] = useState(false);
  const [isListening, setIsListening] = useState(false);
  const [errorText, setErrorText] = useState<string | null>(null);
  const [result, setResult] = useState<(FeynmanEvaluationResult & { warning?: string }) | null>(null);

  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const awardedThisOpenRef = useRef(false);

  const speechSupported =
    typeof window !== 'undefined' &&
    Boolean(
      (window as unknown as Record<string, unknown>).SpeechRecognition ||
        (window as unknown as Record<string, unknown>).webkitSpeechRecognition
    );

  useEffect(() => {
    if (!isOpen) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // yoksay
      }
      setIsListening(false);
      return;
    }
    setSummaryText('');
    setSecondsLeft(30);
    setErrorText(null);
    setResult(null);
    awardedThisOpenRef.current = false;
  }, [isOpen, subject, topic]);

  useEffect(() => {
    if (!isOpen || result || secondsLeft <= 0) return;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen, result, secondsLeft]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toggleVoiceDictation = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // yoksay
      }
      setIsListening(false);
      return;
    }
    const win = window as unknown as Record<string, new () => SpeechRecognitionLike>;
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition;
    if (!Ctor) return;
    try {
      const rec = new Ctor();
      rec.lang = 'tr-TR';
      rec.continuous = true;
      rec.interimResults = false;
      rec.onresult = (ev) => {
        const chunks: string[] = [];
        for (let i = 0; i < ev.results.length; i += 1) {
          const item = ev.results[i]?.[0]?.transcript;
          if (item) chunks.push(item.trim());
        }
        if (chunks.length > 0) {
          setSummaryText((prev) => {
            const addition = chunks.join(' ');
            return prev.trim() ? `${prev.trim()} ${addition}` : addition;
          });
        }
      };
      rec.onerror = () => setIsListening(false);
      rec.onend = () => setIsListening(false);
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
    }
  };

  const handleEvaluate = async () => {
    const clean = summaryText.trim();
    if (clean.length < 6) {
      setErrorText('Lütfen konuyu kendi cümlelerinle en az birkaç kelimeyle özetle.');
      return;
    }
    if (isListening) {
      try {
        recognitionRef.current?.stop();
      } catch {
        // yoksay
      }
      setIsListening(false);
    }
    setErrorText(null);
    setIsEvaluating(true);
    try {
      const res = await callFeynmanEvaluateAi({
        subject,
        topic,
        summaryText: clean,
      });
      setResult(res);
      if (!awardedThisOpenRef.current && onAwardXp) {
        awardedThisOpenRef.current = true;
        onAwardXp(res.xpAwarded, `Feynman 30 sn özeti (${subject})`);
      }
    } catch (err) {
      setErrorText(err instanceof Error ? err.message : 'Feynman özeti değerlendirilemedi.');
    } finally {
      setIsEvaluating(false);
    }
  };

  const topicLabel = topic?.trim() || 'Genel Tekrar';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="feynman-modal-title"
      data-testid="feynman-summary-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="tc-glass-panel w-full max-w-lg rounded-2xl p-6 space-y-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
              {subject} · {topicLabel}
            </p>
            <h2
              id="feynman-modal-title"
              className="mt-1 font-display text-xl font-bold text-slate-900 dark:text-white"
            >
              30 Saniyelik Feynman Özeti
            </h2>
          </div>

          <div className="flex items-center gap-2">
            <div
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 font-mono-tabular text-xs font-semibold ${
                secondsLeft <= 5 && !result
                  ? 'border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-300'
                  : 'border-slate-200 bg-slate-50 text-slate-700 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300'
              }`}
            >
              <Timer className="h-3.5 w-3.5" aria-hidden="true" />
              <span>00:{String(secondsLeft).padStart(2, '0')}</span>
            </div>
            <GlassInteractiveButton
              type="button"
              onClick={onClose}
              aria-label="Feynman özet penceresini kapat"
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-300"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </GlassInteractiveButton>
          </div>
        </div>

        <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
          Çalıştığın kavramı kitaba bakmadan, hiç bilmeyen bir arkadaşına 30 saniyede anlatır gibi kendi cümlelerinle özetle.
        </p>

        {!result ? (
          <div className="space-y-3">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
              <div
                className="h-full rounded-full bg-sky-600 transition-all duration-500 dark:bg-sky-400"
                style={{ width: `${Math.round((secondsLeft / 30) * 100)}%` }}
              />
            </div>

            <textarea
              data-testid="feynman-summary-input"
              value={summaryText}
              onChange={(e) => setSummaryText(e.target.value)}
              rows={4}
              maxLength={1200}
              placeholder="Örnek: Türev bir fonksiyonun anlık değişim hızıdır; çünkü bir noktadaki teğetin eğimini verir ve bu sayede artan/azalan aralıkları buluruz."
              aria-label="Feynman aktif hatırlama özeti"
              className="w-full rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-sky-600 focus:outline-none dark:border-[#1f2633] dark:bg-[#07090d] dark:text-white dark:placeholder:text-slate-500"
            />

            {errorText && (
              <p role="alert" className="text-xs font-medium text-red-700 dark:text-red-400">
                {errorText}
              </p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                {speechSupported && (
                  <GlassActionButton
                    type="button"
                    variant="secondary"
                    size="md"
                    onClick={toggleVoiceDictation}
                  >
                    {isListening ? (
                      <>
                        <MicOff className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
                        Dikteyi Durdur
                      </>
                    ) : (
                      <>
                        <Mic className="h-4 w-4" aria-hidden="true" />
                        Sesle Anlat
                      </>
                    )}
                  </GlassActionButton>
                )}
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() => setSecondsLeft(30)}
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  30 sn Sıfırla
                </GlassActionButton>
              </div>

              <GlassActionButton
                type="button"
                variant="primary"
                size="md"
                data-testid="feynman-evaluate-btn"
                disabled={isEvaluating}
                onClick={() => void handleEvaluate()}
              >
                {isEvaluating ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    Değerlendiriliyor...
                  </>
                ) : (
                  <>
                    <Sparkles className="h-4 w-4" aria-hidden="true" />
                    Özeti Değerlendir &amp; XP Al
                  </>
                )}
              </GlassActionButton>
            </div>
          </div>
        ) : (
          <div className="space-y-4" data-testid="feynman-evaluation-result">
            <div className="grid grid-cols-2 gap-px overflow-hidden rounded-xl border border-slate-200 bg-slate-200 dark:border-[#1f2633] dark:bg-[#1f2633]">
              <div className="bg-white p-4 dark:bg-[#11161f]">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Netlik Puanı</p>
                <p className="mt-1 font-mono-tabular text-2xl font-bold text-sky-700 dark:text-sky-300">
                  %{result.clarityScore}
                </p>
              </div>
              <div className="bg-white p-4 dark:bg-[#11161f]">
                <p className="text-xs font-medium text-slate-500 dark:text-slate-400">Kazanılan Ödül</p>
                <p className="mt-1 inline-flex items-center gap-1.5 font-mono-tabular text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                  <Award className="h-5 w-5" aria-hidden="true" />
                  +{result.xpAwarded} XP
                </p>
              </div>
            </div>

            <div className="space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-xs leading-relaxed dark:border-[#1f2633] dark:bg-[#07090d]">
              <p className="flex items-start gap-2 text-slate-800 dark:text-slate-200">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">Güçlü Yönün: </strong>
                  {result.strengths}
                </span>
              </p>
              <p className="flex items-start gap-2 text-slate-800 dark:text-slate-200">
                <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" aria-hidden="true" />
                <span>
                  <strong className="font-semibold">Pekiştirme İpucu: </strong>
                  {result.missingHint}
                </span>
              </p>
              <p className="pt-1 font-semibold text-sky-800 dark:text-sky-300">
                {result.encouragement}
              </p>
            </div>

            <div className="flex items-center justify-end gap-2">
              <GlassActionButton
                type="button"
                variant="secondary"
                size="md"
                onClick={() => {
                  setResult(null);
                  setSecondsLeft(30);
                }}
              >
                Yeni Özet Yaz
              </GlassActionButton>
              <GlassActionButton type="button" variant="primary" size="md" onClick={onClose}>
                Tamamla
              </GlassActionButton>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
