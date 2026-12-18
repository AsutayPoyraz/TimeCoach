// src/components/WeeklyComparisonCard.tsx
// #13: Bu Hafta vs. Geçen Hafta karşılaştırmalı özet kartı.

import { ArrowDownRight, ArrowUpRight, Minus, TrendingUp } from 'lucide-react';
import type { FocusSession, StudyBlock } from '../types/timecoach';
import { computeWeeklyComparison } from '../utils/powerSuite';

export function WeeklyComparisonCard({
  blocks,
  sessions,
  title = 'Bu Hafta vs. Geçen Hafta',
}: {
  blocks: StudyBlock[];
  sessions: FocusSession[];
  title?: string;
}) {
  const cmp = computeWeeklyComparison({ blocks, sessions });

  const renderDelta = (delta: number, unit: string, invertGood = false) => {
    const isGood = invertGood ? delta <= 0 : delta >= 0;
    const Icon = delta > 0 ? ArrowUpRight : delta < 0 ? ArrowDownRight : Minus;
    const color =
      delta === 0
        ? 'text-slate-500 dark:text-slate-400'
        : isGood
        ? 'text-emerald-700 dark:text-emerald-400'
        : 'text-amber-700 dark:text-amber-300';
    return (
      <span className={`inline-flex items-center gap-0.5 font-mono-tabular text-[11px] font-semibold ${color}`}>
        <Icon className="h-3 w-3" aria-hidden="true" />
        {delta > 0 ? `+${delta}` : delta} {unit}
      </span>
    );
  };

  return (
    <section
      aria-label={title}
      className="tc-glass-panel rounded-2xl px-4 py-3.5 sm:px-5 space-y-3"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white flex items-center gap-2">
          <TrendingUp className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden="true" />
          {title}
        </h2>
        {cmp.focusDeltaPct !== null && (
          <span
            className={`font-mono-tabular text-xs font-semibold ${
              cmp.focusDeltaPct >= 0
                ? 'text-emerald-700 dark:text-emerald-400'
                : 'text-amber-700 dark:text-amber-300'
            }`}
          >
            Odak süresi: {cmp.focusDeltaPct > 0 ? `+${cmp.focusDeltaPct}` : cmp.focusDeltaPct}%
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 text-xs">
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">Odak Süresi</p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
              {cmp.thisWeekFocusMin} dk
            </span>
            {renderDelta(cmp.focusDeltaMin, 'dk')}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Geçen hafta: {cmp.lastWeekFocusMin} dk
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">Tamamlanan Blok</p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono-tabular text-lg font-bold text-sky-700 dark:text-sky-300">
              {cmp.thisWeekCompletedBlocks}
            </span>
            {renderDelta(cmp.blocksDelta, 'blok')}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Geçen hafta: {cmp.lastWeekCompletedBlocks}
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 dark:border-[#1f2633] dark:bg-[#07090d]">
          <p className="text-slate-500 dark:text-slate-400">Dikkat Uyarısı</p>
          <div className="mt-1 flex items-baseline justify-between gap-2">
            <span className="font-mono-tabular text-lg font-bold text-slate-900 dark:text-white">
              {cmp.thisWeekWarnings}
            </span>
            {renderDelta(cmp.warningsDelta, 'uyarı', true)}
          </div>
          <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400">
            Geçen hafta: {cmp.lastWeekWarnings}
          </p>
        </div>
      </div>
    </section>
  );
}
