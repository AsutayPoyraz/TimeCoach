// src/components/RescueWeekBanner.tsx
// Özellik 2: "Haftamı Kurtar" — Suçluluk yaratmayan dinamik telafi banner'ı.
// Gecikmiş/kaçırılan blok sayısı >= 2 olduğunda otomatik görünür.

import { HeartHandshake, Loader2, Sparkles } from 'lucide-react';
import type { StudyBlock } from '../types/timecoach';
import { GlassActionButton } from './GlassMotionControls';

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
      className="tc-glass-panel rounded-2xl border-amber-300/70 p-5 dark:border-amber-500/35 print:hidden"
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
          <GlassActionButton
            type="button"
            variant="primary"
            size="md"
            disabled={isLoading}
            onClick={onOpenRescuePreview}
          >
            {isLoading ? (
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            ) : (
              <Sparkles className="h-4 w-4" aria-hidden="true" />
            )}
            Haftamı Kurtar
          </GlassActionButton>
          {onDismiss && (
            <GlassActionButton
              type="button"
              variant="secondary"
              size="md"
              onClick={onDismiss}
            >
              Şimdilik Kalsın
            </GlassActionButton>
          )}
        </div>
      </div>
    </section>
  );
}
