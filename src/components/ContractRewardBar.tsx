// src/components/ContractRewardBar.tsx
// Özellik 4: Sözleşmeye Bağlı "Ödül & Serbest Zaman Ekonomisi" canlı ilerleme çubuğu.

import { useMemo } from 'react';
import { Award, CheckCircle2, Gift } from 'lucide-react';
import type { ParentGoalContract } from '../types/timecoach';
import { computeContractRewardProgress } from '../utils/smartFeatures';

interface ContractRewardBarProps {
  goalContract: ParentGoalContract | null;
  totalFocusedMinutes: number;
  gunlukHedefDk?: number | null;
  compact?: boolean;
}

export function ContractRewardBar({
  goalContract,
  totalFocusedMinutes,
  gunlukHedefDk,
  compact = false,
}: ContractRewardBarProps) {
  const progress = useMemo(
    () =>
      computeContractRewardProgress({
        goalContract,
        totalFocusedMinutes,
        gunlukHedefDk,
      }),
    [goalContract, gunlukHedefDk, totalFocusedMinutes]
  );

  const deliveredDateLabel = progress.odulTeslimTarihi
    ? new Date(progress.odulTeslimTarihi).toLocaleDateString('tr-TR', {
        day: 'numeric',
        month: 'short',
      })
    : null;

  return (
    <section
      aria-label="Sözleşme ödül ilerleme çubuğu"
      className={`rounded-xl border ${
        progress.odulTeslimEdildi
          ? 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-500/40 dark:bg-emerald-950/25'
          : progress.isGoalReached
          ? 'border-amber-300 bg-amber-50/70 dark:border-amber-500/40 dark:bg-amber-950/25'
          : 'border-slate-200 bg-white dark:border-[#1f2633] dark:bg-[#0d1017]'
      } ${compact ? 'p-4 space-y-2.5' : 'p-5 space-y-3'}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          {progress.odulTeslimEdildi ? (
            <Award className="h-4 w-4 shrink-0 text-emerald-700 dark:text-emerald-400" aria-hidden="true" />
          ) : (
            <Gift className="h-4 w-4 shrink-0 text-sky-700 dark:text-sky-400" aria-hidden="true" />
          )}
          <h2 className="font-display text-sm font-bold text-slate-900 dark:text-white truncate">
            Haftalık Ödül Hedefi: {progress.odulHedefi}
          </h2>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {goalContract && (
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                goalContract.ogrenciOnayi && goalContract.veliOnayi
                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                  : 'bg-amber-100 text-amber-900 dark:bg-amber-950/60 dark:text-amber-300'
              }`}
            >
              {goalContract.ogrenciOnayi && goalContract.veliOnayi
                ? 'Ortak Onaylı'
                : goalContract.veliOnayi
                ? 'Öğrenci Onayı Bekleniyor'
                : goalContract.ogrenciOnayi
                ? 'Veli Onayı Bekleniyor'
                : 'Ortak Onay Bekleniyor'}
            </span>
          )}
          <span
            className={`font-mono-tabular text-xs font-bold shrink-0 ${
              progress.odulTeslimEdildi || progress.isGoalReached
                ? 'text-emerald-800 dark:text-emerald-300'
                : 'text-sky-800 dark:text-sky-300'
            }`}
          >
            %{progress.pct} Tamamlandı
          </span>
        </div>
      </div>

      <div
        role="progressbar"
        aria-valuenow={progress.pct}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Haftalık sözleşme ödül ilerlemesi"
        className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-[#1f2633]"
      >
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            progress.odulTeslimEdildi || progress.isGoalReached
              ? 'bg-emerald-600 dark:bg-emerald-500'
              : 'bg-sky-600 dark:bg-sky-500'
          }`}
          style={{ width: `${progress.pct}%` }}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 font-mono-tabular text-[11px] text-slate-600 dark:text-slate-300">
        <span>
          Gerçekleşen: <strong className="text-slate-900 dark:text-white">{progress.actualDk} dk</strong> · Sözleşme Hedefi:{' '}
          <strong className="text-slate-900 dark:text-white">{progress.targetDk} dk</strong>
        </span>
        <span>
          {progress.isGoalReached
            ? 'Hedef %100 tamamlandı!'
            : `Ödüle kalan: ${progress.remainingDk} dk`}
        </span>
      </div>

      {progress.odulTeslimEdildi ? (
        <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-white/80 px-3 py-2 text-xs font-semibold text-emerald-900 dark:border-emerald-500/35 dark:bg-[#07090d] dark:text-emerald-300">
          <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            Veli ödül teslimini onayladı{deliveredDateLabel ? ` (${deliveredDateLabel})` : ''}! Keyfini çıkar.
          </span>
        </div>
      ) : progress.isGoalReached ? (
        <div className="flex items-center gap-2 rounded-lg border border-amber-200 bg-white/80 px-3 py-2 text-xs font-semibold text-amber-950 dark:border-amber-500/35 dark:bg-[#07090d] dark:text-amber-200">
          <Award className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span>
            {goalContract && !(goalContract.ogrenciOnayi && goalContract.veliOnayi)
              ? 'Haftalık odak hedefini doldurdun! Ödül teslimi için sözleşmenin karşılıklı onayını tamamlayın.'
              : 'Harika iş! Haftalık hedefini doldurdun; velin kendi panelinden ödül teslimini onaylayabilir.'}
          </span>
        </div>
      ) : null}
    </section>
  );
}
