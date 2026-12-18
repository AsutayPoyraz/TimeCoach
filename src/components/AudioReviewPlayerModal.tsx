// src/components/AudioReviewPlayerModal.tsx
// Ekran Dışı Sesli Tekrar Oynatıcısı (Yolculuk Modu):
// Yanlış kutusu kartlarını Türkçe seslendirme (speechSynthesis) veya sessiz görsel zamanlayıcıyla
// soru -> 4 sn düşünme boşluğu -> cevap -> sonraki kart ritminde oynatır.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, Pause, Play, SkipBack, SkipForward, Volume2, VolumeX, X } from 'lucide-react';
import type { MistakeCard } from '../types/timecoach';
import { buildAudioReviewQueue } from '../utils/focusCoachingSuite3';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

interface AudioReviewPlayerModalProps {
  isOpen: boolean;
  onClose: () => void;
  mistakeCards: MistakeCard[];
}

type AudioPhase = 'prompt' | 'pause' | 'answer';

export function AudioReviewPlayerModal({
  isOpen,
  onClose,
  mistakeCards,
}: AudioReviewPlayerModalProps) {
  const [subjectFilter, setSubjectFilter] = useState<string>('Tümü');
  const [index, setIndex] = useState(0);
  const [phase, setPhase] = useState<AudioPhase>('prompt');
  const [isPlaying, setIsPlaying] = useState(false);
  const [muted, setMuted] = useState(false);
  const [rate, setRate] = useState<'0.9' | '1' | '1.15'>('1');
  const timerRef = useRef<number | null>(null);

  const subjects = useMemo(() => {
    const uniq = Array.from(new Set(mistakeCards.map((c) => c.dersAdi).filter(Boolean)));
    return ['Tümü', ...uniq];
  }, [mistakeCards]);

  const queue = useMemo(
    () => buildAudioReviewQueue({ mistakeCards, subjectFilter }),
    [mistakeCards, subjectFilter]
  );

  const currentItem = queue[index] ?? null;
  const ttsSupported =
    typeof window !== 'undefined' && typeof window.speechSynthesis !== 'undefined';

  const stopSpeechAndTimers = useCallback(() => {
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (ttsSupported) {
      try {
        window.speechSynthesis.cancel();
      } catch {
        // yoksay
      }
    }
  }, [ttsSupported]);

  useEffect(() => {
    if (!isOpen) {
      setIsPlaying(false);
      stopSpeechAndTimers();
    }
    return () => stopSpeechAndTimers();
  }, [isOpen, stopSpeechAndTimers]);

  useEffect(() => {
    setIndex(0);
    setPhase('prompt');
  }, [subjectFilter]);

  useEffect(() => {
    if (!isOpen || !isPlaying || !currentItem) {
      stopSpeechAndTimers();
      return;
    }

    const advance = () => {
      if (phase === 'prompt') {
        setPhase('pause');
      } else if (phase === 'pause') {
        setPhase('answer');
      } else {
        setPhase('prompt');
        setIndex((prev) => (prev + 1) % Math.max(1, queue.length));
      }
    };

    if (phase === 'pause') {
      timerRef.current = window.setTimeout(advance, 4000);
      return stopSpeechAndTimers;
    }

    let cancelled = false;
    const spokenText = phase === 'prompt' ? currentItem.prompt : currentItem.answer;

    const cleanup = () => {
      cancelled = true;
      stopSpeechAndTimers();
    };

    if (ttsSupported && !muted) {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(spokenText);
        utter.lang = 'tr-TR';
        utter.rate = Number(rate) || 1;
        utter.onend = () => {
          if (cancelled) return;
          timerRef.current = window.setTimeout(advance, 500);
        };
        utter.onerror = (event) => {
          if (cancelled) return;
          const errCode = (event as SpeechSynthesisErrorEvent)?.error;
          if (errCode === 'canceled' || errCode === 'interrupted') return;
          timerRef.current = window.setTimeout(advance, 3200);
        };
        window.speechSynthesis.speak(utter);
        return cleanup;
      } catch {
        // fallback timer
      }
    }

    const readingMs = Math.max(2600, Math.min(6000, spokenText.length * 48));
    timerRef.current = window.setTimeout(advance, readingMs);
    return cleanup;
  }, [currentItem, isOpen, isPlaying, muted, phase, queue.length, rate, stopSpeechAndTimers, ttsSupported]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Ekran Dışı Sesli Tekrar Oynatıcısı"
      data-testid="audio-review-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="tc-glass-modal w-full max-w-lg rounded-3xl p-6 space-y-5 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700 dark:text-sky-400">
              <Headphones className="h-3.5 w-3.5" aria-hidden="true" />
              Yolculuk Modu · Ekran Dışı Tekrar
            </p>
            <h2 className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white">
              Sesli Tekrar Oynatıcısı
            </h2>
          </div>
          <GlassActionButton
            variant="secondary"
            iconOnly
            onClick={onClose}
            aria-label="Sesli tekrar oynatıcısını kapat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>

        {subjects.length > 2 && (
          <div className="flex flex-wrap gap-1.5">
            {subjects.map((subj) => (
              <button
                key={subj}
                type="button"
                onClick={() => {
                  setSubjectFilter(subj);
                  setIndex(0);
                  setPhase('prompt');
                }}
                className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors min-h-[34px] ${
                  subjectFilter === subj
                    ? 'bg-sky-600 text-white'
                    : 'border border-slate-200 bg-white/70 text-slate-700 hover:bg-slate-100 dark:border-[#1f2633] dark:bg-[#0d1422] dark:text-slate-300'
                }`}
              >
                {subj}
              </button>
            ))}
          </div>
        )}

        {currentItem ? (
          <div className="rounded-2xl border border-slate-200/80 bg-slate-50/75 p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span>
                {currentItem.dersAdi} · Kart {index + 1} / {queue.length}
              </span>
              <span className="font-semibold text-sky-700 dark:text-sky-400">
                {phase === 'prompt'
                  ? 'Soru Okunuyor'
                  : phase === 'pause'
                    ? '4 sn Düşünme Boşluğu'
                    : 'Cevap & İpucu'}
              </span>
            </div>
            <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
              {currentItem.prompt}
            </p>
            {phase === 'answer' && (
              <div className="rounded-xl border border-emerald-200 bg-emerald-50/80 p-3 text-xs leading-relaxed text-emerald-950 dark:border-emerald-500/35 dark:bg-emerald-950/35 dark:text-emerald-100">
                {currentItem.answer}
              </div>
            )}
            {phase === 'pause' && (
              <p className="text-xs italic text-slate-500 dark:text-slate-400">
                Cevabı önce zihninde kur, birazdan seslendirilecek…
              </p>
            )}
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200 p-6 text-center text-xs text-slate-500 dark:border-[#1f2633] dark:text-slate-400">
            Sesli tekrar için önce Yanlış Kutusu&apos;na en az bir kart ekle.
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <GlassActionButton
              variant="secondary"
              iconOnly
              disabled={queue.length === 0}
              aria-label="Önceki kart"
              onClick={() => {
                setPhase('prompt');
                setIndex((prev) => (prev - 1 + queue.length) % queue.length);
              }}
            >
              <SkipBack className="h-4 w-4" aria-hidden="true" />
            </GlassActionButton>
            <GlassActionButton
              variant="primary"
              size="sm"
              disabled={queue.length === 0}
              data-testid="audio-review-toggle-btn"
              onClick={() => setIsPlaying((p) => !p)}
            >
              {isPlaying ? (
                <>
                  <Pause className="h-4 w-4" aria-hidden="true" />
                  Duraklat
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" aria-hidden="true" />
                  Oynat
                </>
              )}
            </GlassActionButton>
            <GlassActionButton
              variant="secondary"
              iconOnly
              disabled={queue.length === 0}
              aria-label="Sonraki kart"
              onClick={() => {
                setPhase('prompt');
                setIndex((prev) => (prev + 1) % queue.length);
              }}
            >
              <SkipForward className="h-4 w-4" aria-hidden="true" />
            </GlassActionButton>
            <GlassActionButton
              variant="secondary"
              iconOnly
              aria-label={muted ? 'Sesi aç' : 'Sesi kapat'}
              onClick={() => setMuted((m) => !m)}
            >
              {muted ? (
                <VolumeX className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Volume2 className="h-4 w-4" aria-hidden="true" />
              )}
            </GlassActionButton>
          </div>

          <GlassSegmentedControl<'0.9' | '1' | '1.15'>
            ariaLabel="Okuma hızı"
            roleMode="group"
            size="xs"
            value={rate}
            onChange={setRate}
            options={[
              { id: '0.9', label: '0.9x' },
              { id: '1', label: '1x' },
              { id: '1.15', label: '1.15x' },
            ]}
          />
        </div>
        {!ttsSupported && (
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            Tarayıcında Türkçe ses sentezi kullanılamıyor; kartlar otomatik bekleme zamanlayıcısıyla ilerler.
          </p>
        )}
      </div>
    </div>
  );
}
