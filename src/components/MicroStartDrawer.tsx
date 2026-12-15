// src/components/MicroStartDrawer.tsx
// Özellik 3: "2 Dakikada Başla" (Micro-Start) çekmecesi + TwoMinuteTimerRing SVG halkası.
// 120 saniye içinde masaya oturtan 3 somut adım üretir ve süre sonunda 25 dk ana odak oturumuna geçirir.

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, Flame, Loader2, Pause, Play, RefreshCw, X } from 'lucide-react';
import type { MicroStartStep, StudyBlock } from '../types/timecoach';
import { callMicroStepsAi, logMicroStartSession } from '../lib/v2Service';
import { GlassActionButton, GlassInteractiveButton } from './GlassMotionControls';

interface MicroStartDrawerProps {
  block: StudyBlock | null;
  energyScore?: number;
  preferEdge?: boolean;
  onClose: () => void;
  onLaunchFullFocus: (block: StudyBlock, customMinutes?: number) => void;
}

const TOTAL_MICRO_SECONDS = 120;

export function TwoMinuteTimerRing({
  remainingSeconds,
  totalSeconds = TOTAL_MICRO_SECONDS,
}: {
  remainingSeconds: number;
  totalSeconds?: number;
}) {
  const radius = 48;
  const circumference = 2 * Math.PI * radius;
  const pct = Math.max(0, Math.min(1, remainingSeconds / totalSeconds));
  const dashOffset = circumference * (1 - pct);
  const mins = String(Math.floor(remainingSeconds / 60)).padStart(2, '0');
  const secs = String(remainingSeconds % 60).padStart(2, '0');

  return (
    <div className="relative mx-auto flex h-32 w-32 items-center justify-center">
      <svg className="h-32 w-32 -rotate-90" viewBox="0 0 112 112" aria-hidden="true">
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          className="text-slate-200 dark:text-[#1f2633]"
        />
        <circle
          cx="56"
          cy="56"
          r={radius}
          fill="none"
          stroke="currentColor"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="text-emerald-600 transition-all duration-500 dark:text-emerald-400"
        />
      </svg>
      <div className="absolute text-center">
        <span className="font-mono-tabular text-2xl font-bold text-slate-900 dark:text-white">
          {mins}:{secs}
        </span>
        <span className="block text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
          Mikro Başlangıç
        </span>
      </div>
    </div>
  );
}

export function MicroStartDrawer({
  block,
  energyScore = 3,
  preferEdge = false,
  onClose,
  onLaunchFullFocus,
}: MicroStartDrawerProps) {
  const [steps, setSteps] = useState<MicroStartStep[]>([]);
  const [source, setSource] = useState<'ai' | 'fallback'>('ai');
  const [loading, setLoading] = useState(false);
  const [checkedSteps, setCheckedSteps] = useState<number[]>([]);
  const [remainingSeconds, setRemainingSeconds] = useState(TOTAL_MICRO_SECONDS);
  const [isRunning, setIsRunning] = useState(true);
  const [finished, setFinished] = useState(false);
  const [stepsError, setStepsError] = useState<string | null>(null);
  const requestSeqRef = useRef(0);

  const loadSteps = useCallback(
    async (target: StudyBlock) => {
      const seq = ++requestSeqRef.current;
      setLoading(true);
      setStepsError(null);
      try {
        const res = await callMicroStepsAi({
          subject: target.dersAdi,
          topic: target.konuNotu,
          energyScore,
          preferEdge,
        });
        if (seq !== requestSeqRef.current) return;
        setSteps(res.steps);
        setSource(res.source);
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        setStepsError(
          err instanceof Error ? err.message : 'Mikro başlangıç adımları yüklenemedi.'
        );
      } finally {
        if (seq === requestSeqRef.current) {
          setLoading(false);
        }
      }
    },
    [energyScore, preferEdge]
  );

  useEffect(() => {
    if (!block) {
      requestSeqRef.current += 1;
      return;
    }
    setCheckedSteps([]);
    setRemainingSeconds(TOTAL_MICRO_SECONDS);
    setIsRunning(true);
    setFinished(false);
    setStepsError(null);
    void loadSteps(block);
    return () => {
      requestSeqRef.current += 1;
    };
  }, [block?.blockId, loadSteps]);

  useEffect(() => {
    if (!block || !isRunning || finished) return;
    const id = window.setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          window.clearInterval(id);
          setIsRunning(false);
          setFinished(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [block, isRunning, finished]);

  const handleCloseWithoutConvert = useCallback(() => {
    if (!block) return;
    logMicroStartSession({
      blockId: block.blockId,
      stepsCount: checkedSteps.length,
      convertedToFullSession: false,
    });
    onClose();
  }, [block, checkedSteps.length, onClose]);

  useEffect(() => {
    if (!block) return;
    const handleEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        handleCloseWithoutConvert();
      }
    };
    document.addEventListener('keydown', handleEsc);
    return () => document.removeEventListener('keydown', handleEsc);
  }, [block, handleCloseWithoutConvert]);

  if (!block) return null;

  const progressPct =
    steps.length > 0 ? Math.round((checkedSteps.length / steps.length) * 100) : 0;

  const toggleStep = (stepNum: number) => {
    setCheckedSteps((prev) =>
      prev.includes(stepNum) ? prev.filter((s) => s !== stepNum) : [...prev, stepNum]
    );
  };

  const handleConvertToFullSession = () => {
    logMicroStartSession({
      blockId: block.blockId,
      stepsCount: checkedSteps.length,
      convertedToFullSession: true,
    });
    onLaunchFullFocus(block, 25);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="micro-start-title"
      onClick={handleCloseWithoutConvert}
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel flex h-full w-full max-w-md flex-col overflow-y-auto border-l shadow-2xl"
      >
        <div className="h-[2px] w-full bg-emerald-500" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
              Erteleme Kırıcı · 120 Saniye
            </p>
            <h2
              id="micro-start-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white"
            >
              {block.dersAdi} · 2 Dk ile Başla
            </h2>
          </div>
          <GlassActionButton
            type="button"
            variant="secondary"
            iconOnly
            onClick={handleCloseWithoutConvert}
            aria-label="Mikro başlangıç çekmecesini kapat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>

        <div className="flex-1 p-5 space-y-5">
          <div className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-center space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]">
            <TwoMinuteTimerRing remainingSeconds={remainingSeconds} />
            <div className="flex flex-wrap items-center justify-center gap-2">
              <GlassActionButton
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setIsRunning((r) => !r)}
              >
                {isRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                    Duraklat
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" aria-hidden="true" />
                    Devam Et
                  </>
                )}
              </GlassActionButton>
              <GlassActionButton
                type="button"
                variant="emerald"
                size="sm"
                onClick={() => setFinished(true)}
              >
                <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                İvmeyi Yakaladım!
              </GlassActionButton>
            </div>
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-slate-800 dark:text-slate-200">
                Fiziksel 3 Mikro Adım
              </span>
              <span className="font-mono-tabular font-semibold text-emerald-700 dark:text-emerald-400">
                %{progressPct}
              </span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
              <div
                className="h-full bg-emerald-600 transition-all duration-300 dark:bg-emerald-400"
                style={{ width: `${progressPct}%` }}
              />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-6 text-xs text-slate-500">
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              <span>Mikro adımlar hazırlanıyor...</span>
            </div>
          ) : (
            <div className="space-y-2.5">
              {stepsError && (
                <div
                  role="alert"
                  className="flex items-center justify-between gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-[11px] text-red-800 dark:border-red-900/60 dark:bg-red-950/35 dark:text-red-200"
                >
                  <span>{stepsError}</span>
                  <GlassInteractiveButton
                    contentClassName="relative z-10 inline-flex items-center gap-1"
                    onClick={() => void loadSteps(block)}
                    className="inline-flex shrink-0 items-center gap-1 rounded px-1.5 py-0.5 font-semibold underline"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Tekrar Dene
                  </GlassInteractiveButton>
                </div>
              )}

              {source === 'fallback' && !stepsError && (
                <div className="flex items-center justify-between rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
                  <span>Yerel başlangıç adımları yüklendi.</span>
                  <GlassInteractiveButton
                    contentClassName="relative z-10 inline-flex items-center gap-1"
                    onClick={() => void loadSteps(block)}
                    className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 font-semibold underline"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Yeniden Dene
                  </GlassInteractiveButton>
                </div>
              )}

              {steps.map((step) => {
                const checked = checkedSteps.includes(step.step);
                return (
                  <GlassInteractiveButton
                    key={step.step}
                    contentClassName="relative z-10 flex w-full items-start gap-3 text-left"
                    onClick={() => toggleStep(step.step)}
                    className={`flex w-full items-start gap-3 rounded-xl border p-3.5 text-left transition-colors ${
                      checked
                        ? 'border-emerald-400 bg-emerald-50/75 dark:border-emerald-500/45 dark:bg-emerald-950/25'
                        : 'border-slate-200 bg-white hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#07090d]'
                    }`}
                  >
                    <CheckCircle2
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        checked
                          ? 'text-emerald-600 dark:text-emerald-400'
                          : 'text-slate-300 dark:text-slate-600'
                      }`}
                      aria-hidden="true"
                    />
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Adım {step.step}
                        </span>
                        <span className="font-mono-tabular text-[11px] text-slate-500 dark:text-slate-400">
                          {step.seconds} sn
                        </span>
                      </div>
                      <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-300">
                        {step.action}
                      </p>
                    </div>
                  </GlassInteractiveButton>
                );
              })}
            </div>
          )}

          {finished && (
            <div className="rounded-xl border border-emerald-300 bg-emerald-50 p-4 space-y-3 dark:border-emerald-500/45 dark:bg-emerald-950/30">
              <p className="text-xs font-semibold leading-relaxed text-emerald-950 dark:text-emerald-100">
                İvmeyi yakaladın! Ana odak oturumuna (25 dk) devam edelim mi?
              </p>
              <div className="flex flex-wrap gap-2">
                <GlassActionButton
                  type="button"
                  variant="emerald"
                  size="md"
                  onClick={handleConvertToFullSession}
                  className="flex-1"
                >
                  Evet, 25 Dk Odak Başlat
                </GlassActionButton>
                <GlassActionButton
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={handleCloseWithoutConvert}
                >
                  Şimdilik Yeterli
                </GlassActionButton>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
