// src/components/FocusXrayCard.tsx
// Özellik 3: Kişisel "Dikkat Röntgeni" (Ritim & Yorgunluk Haritası) kartı.

import { useMemo } from 'react';
import { Activity, Clock, Sparkles } from 'lucide-react';
import type { FocusSession, StudyBlock } from '../types/timecoach';
import { analyzeFocusRhythm } from '../utils/smartFeatures';

interface FocusXrayCardProps {
  sessions: FocusSession[];
  blocks: StudyBlock[];
  compact?: boolean;
}

const INTENSITY_STYLES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'border-slate-200 bg-slate-100 text-slate-500 dark:border-[#1f2633] dark:bg-[#0b0e14] dark:text-slate-500',
  1: 'border-sky-200 bg-sky-100/80 text-sky-900 dark:border-sky-800/50 dark:bg-sky-950/50 dark:text-sky-200',
  2: 'border-sky-300 bg-sky-200/80 text-sky-950 dark:border-sky-700/60 dark:bg-sky-900/60 dark:text-sky-100',
  3: 'border-emerald-300 bg-emerald-100 text-emerald-950 dark:border-emerald-600/50 dark:bg-emerald-950/60 dark:text-emerald-200',
  4: 'border-emerald-500 bg-emerald-600 text-white dark:border-emerald-400 dark:bg-emerald-600 dark:text-white',
};

export function FocusXrayCard({ sessions, blocks, compact = false }: FocusXrayCardProps) {
  const report = useMemo(
    () => analyzeFocusRhythm({ sessions, blocks }),
    [blocks, sessions]
  );

  const visibleInsights = compact
    ? report.subjectInsights.slice(0, 2)
    : report.subjectInsights.slice(0, 4);

  return (
    <section
      aria-label="Kişisel Dikkat Röntgeni"
      className="rounded-xl border border-slate-200 bg-white p-5 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Activity className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white">
            Kişisel Dikkat Röntgeni · Ritim &amp; Yorgunluk Haritası
          </h2>
        </div>

        {report.unlocked ? (
          <span className="inline-flex items-center gap-1.5 rounded-md border border-emerald-200 bg-emerald-50 px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/40 dark:text-emerald-200">
            <Clock className="h-3 w-3" aria-hidden="true" />
            En Verimli: {report.peakWindowLabel} (%{report.peakEfficiencyScore})
          </span>
        ) : (
          <span className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 font-mono-tabular text-[11px] font-semibold text-slate-700 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-300">
            {report.sessionsCount} / {report.minSessionsRequired} Oturum
          </span>
        )}
      </div>

      {!report.unlocked ? (
        <div className="rounded-xl border border-slate-200 bg-slate-50 p-4 space-y-3 dark:border-[#1f2633] dark:bg-[#11161f]">
          <p className="text-xs leading-relaxed text-slate-700 dark:text-slate-200">
            {report.overallSummary}
          </p>
          <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]">
            <div
              className="h-full rounded-full bg-sky-600 transition-all duration-300 dark:bg-sky-500"
              style={{
                width: `${Math.min(
                  100,
                  Math.round((report.sessionsCount / Math.max(1, report.minSessionsRequired)) * 100)
                )}%`,
              }}
            />
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            3 odak oturumuna ulaştığında ders bazlı yorgunluk düşüş dakikan, saatlik verim ısı haritan ve sana özel çalışma/mola süresi otomatik açılır.
          </p>
        </div>
      ) : (
        <>
          <p className="rounded-lg border border-sky-200/80 bg-sky-50/70 px-3.5 py-2.5 text-xs font-medium leading-relaxed text-sky-950 dark:border-sky-500/30 dark:bg-[#102538] dark:text-sky-100">
            {report.overallSummary}
          </p>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
              <span>Saatlik Verim &amp; Odak Isı Haritası</span>
              <span className="font-mono-tabular">08:00 – 24:00</span>
            </div>
            <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-8">
              {report.hourBuckets.map((bucket) => (
                <div
                  key={bucket.slotLabel}
                  title={`${bucket.slotLabel}: ${bucket.focusedMinutes} dk odak, ${bucket.warningCount} uyarı`}
                  className={`rounded-lg border px-2 py-2 text-center transition-colors ${INTENSITY_STYLES[bucket.intensity]}`}
                >
                  <p className="font-mono-tabular text-[11px] font-bold leading-none">
                    {bucket.slotLabel.slice(0, 5)}
                  </p>
                  <p className="mt-1 font-mono-tabular text-[11px] font-semibold leading-none">
                    {bucket.focusedMinutes > 0 ? `${bucket.focusedMinutes}d` : '—'}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {visibleInsights.length > 0 && (
            <div className="grid gap-2.5 sm:grid-cols-2">
              {visibleInsights.map((item) => (
                <div
                  key={item.dersAdi}
                  className="rounded-lg border border-slate-200 bg-slate-50/80 p-3 space-y-1 text-xs dark:border-[#1f2633] dark:bg-[#11161f]"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {item.dersAdi}
                    </span>
                    <span className="inline-flex items-center gap-1 font-mono-tabular text-[11px] font-semibold text-sky-800 dark:text-sky-300">
                      <Sparkles className="h-3 w-3" aria-hidden="true" />
                      {item.recommendedBlockDk} + {item.recommendedBreakDk} dk
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                    {item.insightText}
                  </p>
                </div>
              ))}
            </div>
          )}
        </>
      )}
    </section>
  );
}
