// src/components/RescueWeekBanner.tsx
// Özellik 2: "Haftamı Kurtar" — Suçluluk yaratmayan dinamik telafi banner'ı.
// Gecikmiş/kaçırılan blok sayısı >= 2 olduğunda otomatik görünür.

import { HeartHandshake, Loader2, Sparkles } from 'lucide-react';
import type { StudyBlock } from '../types/timecoach';

interface RescueWeekBannerProps {
  overdueBlocks: StudyBlock[];
  energyScore: number;
  isLoading: boolean;
  onOpenRescuePreview: () => void;
  onDismiss?: () => void;
}

export function RescueWeekBanner({
  overdueBlocks,
  energyScore,
  isLoading,
  onOpenRescuePreview,
  onDismiss,
}: RescueWeekBannerProps) {
  if (overdueBlocks.length < 2) return null;

  return (
    <section
      aria-label="Haftamı Kurtar önerisi"
      className="rounded-xl border border-amber-300 bg-amber-50/85 p-5 dark:border-amber-500/35 dark:bg-amber-950/25 print:hidden"
    >
      <div className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
        <div className="space-y-1.5 max-w-2xl">
          <div className="flex items-center gap-2 text-xs font-bold text-amber-900 dark:text-amber-300">
            <HeartHandshake className="h-4 w-4" aria-hidden="true" />
            <span>AI Koç · Suçluluk Yaratmayan Toparlanma</span>
          </div>
          <p className="text-sm leading-relaxed text-slate-800 dark:text-slate-200">
            Son günlerde <strong>{overdueBlocks.length} çalışma bloğu</strong> geride kalmış görünüyor; bu çok normal.
            Enerji skoruna ({energyScore}/5) göre blokları <strong>%70 süreye</strong> sıkıştırıp günde en fazla +60 dk yük ekleyerek haftanı kurtarabiliriz.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={isLoading}
            onClick={onOpenRescuePreview}
            className="inline-flex min-h-[42px] items-center gap-2 rounded-lg bg-amber-600 px-4 py-2 text-xs font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            Haftamı Kurtar
          </button>
          {onDismiss && (
            <button
              type="button"
              onClick={onDismiss}
              className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200"
            >
              Şimdilik Kalsın
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
