// src/components/ZenTodayMode.tsx
// Sakin "Tek Görev / Sadece Bugün" Modu:
// Sınav döneminde çok fazla kart ve grafik arasında bunalan öğrenciler için tek tıkla ekranı
// sadeleştirip yalnızca aktif odak bloğunu, sıradaki molayı ve tek bir mikro hedefi gösterir.

import { useMemo } from 'react';
import { Coffee, Compass, Play, Sparkles, X } from 'lucide-react';
import type { FocusSession, StudyBlock } from '../types/timecoach';
import { buildZenTodaySnapshot } from '../utils/focusCoachingSuite3';
import { formatTime24h } from '../utils/timeFormat';
import { GlassActionButton } from './GlassMotionControls';

interface ZenTodayModeProps {
  isOpen: boolean;
  onClose: () => void;
  studentName: string;
  blocks: StudyBlock[];
  sessions: FocusSession[];
  onStartFocusBlock?: (blockId: number) => void;
  onOpenFocus?: () => void;
}

export function ZenTodayMode({
  isOpen,
  onClose,
  studentName,
  blocks,
  sessions,
  onStartFocusBlock,
  onOpenFocus,
}: ZenTodayModeProps) {
  const snapshot = useMemo(
    () => buildZenTodaySnapshot({ blocks, sessions }),
    [blocks, sessions]
  );

  if (!isOpen) return null;

  const active = snapshot.activeBlock;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Sakin Tek Görev Görünümü"
      data-testid="zen-today-overlay"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-md"
      onClick={onClose}
    >
      <div
        className="tc-glass-modal relative w-full max-w-xl rounded-3xl p-6 sm:p-8 space-y-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold tracking-wide text-sky-700 dark:text-sky-400">
              Sakin Tek Görev Modu · {studentName}
            </p>
            <h2 className="mt-1 font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Yalnızca sıradaki tek adım.
            </h2>
          </div>
          <GlassActionButton
            variant="secondary"
            iconOnly
            onClick={onClose}
            aria-label="Sakin modu kapat"
            data-testid="close-zen-today-btn"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>

        <div className="rounded-2xl border border-slate-200/80 bg-slate-50/70 p-5 space-y-3 dark:border-[#1f2633] dark:bg-[#07090d]/85">
          {active ? (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-400">
                <span>Şu Anki Tek Blok</span>
                <span className="font-mono-tabular">
                  {formatTime24h(new Date(active.baslangicZamani))} · {active.sureDk} dk
                </span>
              </div>
              <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white">
                {active.dersAdi}
              </h3>
              {active.konuNotu && (
                <p className="text-sm leading-relaxed text-slate-700 dark:text-slate-300">
                  {active.konuNotu.replace(/^\[Yumuşak Mod\]\s*/i, '')}
                </p>
              )}
            </>
          ) : (
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-emerald-700 dark:text-emerald-400">
                Bugün için bekleyen blok yok
              </p>
              <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
                Zihnini rahatlatabilirsin
              </h3>
            </div>
          )}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div className="rounded-xl border border-slate-200/75 bg-white/70 p-4 dark:border-[#1f2633] dark:bg-[#0d1422]/70">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Sparkles className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400" aria-hidden="true" />
              Tek Mikro Hedef
            </p>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {snapshot.microGoalText}
            </p>
          </div>
          <div className="rounded-xl border border-slate-200/75 bg-white/70 p-4 dark:border-[#1f2633] dark:bg-[#0d1422]/70">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-700 dark:text-slate-300">
              <Coffee className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
              Sıradaki Mola &amp; Tempo
            </p>
            <p className="mt-1.5 font-mono-tabular text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {active
                ? `${snapshot.nextBreakMinutes} dk dinlenme seni bekliyor · ${snapshot.completedTodayCount} blok bitti`
                : `Bugün ${snapshot.todayFocusedMinutes} dk odak tamamlandı · ${snapshot.completedTodayCount} blok`}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <span className="inline-flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
            <Compass className="h-3.5 w-3.5" aria-hidden="true" />
            {snapshot.remainingTodayCount > 0
              ? `Bugün kalan: ${snapshot.remainingTodayCount} blok`
              : 'Diğer grafikler şimdilik gizli'}
          </span>
          <div className="flex items-center gap-2">
            <GlassActionButton variant="secondary" size="sm" onClick={onClose}>
              Normal Görünüme Dön
            </GlassActionButton>
            {active && onStartFocusBlock ? (
              <GlassActionButton
                variant="primary"
                size="sm"
                data-testid="zen-start-focus-btn"
                onClick={() => {
                  onClose();
                  onStartFocusBlock(active.blockId);
                }}
              >
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                Odağı Başlat
              </GlassActionButton>
            ) : (
              onOpenFocus && (
                <GlassActionButton
                  variant="primary"
                  size="sm"
                  onClick={() => {
                    onClose();
                    onOpenFocus();
                  }}
                >
                  <Play className="h-3.5 w-3.5" aria-hidden="true" />
                  Odak Moduna Geç
                </GlassActionButton>
              )
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
