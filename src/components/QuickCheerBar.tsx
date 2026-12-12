// src/components/QuickCheerBar.tsx
// Özellik 12: Veli Tek Tıkla Tebrik & Destek Kartı (parent_cheers).

import { useState } from 'react';
import { Coffee, HeartHandshake, Sparkles, Trophy } from 'lucide-react';
import type { ParentCheerBadge } from '../types/timecoach';
import { listParentCheers, sendParentCheer } from '../lib/v2Service';

interface QuickCheerBarProps {
  parentId: string | number;
  studentId: string | number;
  studentName: string;
}

const CHEER_PRESETS: Array<{
  badgeType: ParentCheerBadge['badgeType'];
  label: string;
  message: string;
  icon: typeof Sparkles;
}> = [
  {
    badgeType: 'harika_gidiyorsun',
    label: 'Harika Gidiyorsun',
    message: 'Harika gidiyorsun! Odak disiplininle gurur duyuyorum, böyle devam!',
    icon: Sparkles,
  },
  {
    badgeType: 'mola_zamani',
    label: 'Mola Zamanı',
    message: 'Güzel çalıştın, şimdi gözlerini ve zihnini dinlendirmek için kısa bir mola ver.',
    icon: Coffee,
  },
  {
    badgeType: 'gurur_duydum',
    label: 'Gurur Duydum',
    message: 'Bugünkü emeğin çok değerli, elinden geleni yaptığın için seninle gurur duyuyorum!',
    icon: Trophy,
  },
];

export function QuickCheerBar({
  parentId,
  studentId,
  studentName,
}: QuickCheerBarProps) {
  const [cheers, setCheers] = useState<ParentCheerBadge[]>(() => listParentCheers());
  const [notice, setNotice] = useState<string | null>(null);

  const handleSend = (preset: (typeof CHEER_PRESETS)[number]) => {
    const next = sendParentCheer({
      parentId,
      studentId,
      badgeType: preset.badgeType,
      message: preset.message,
    });
    setCheers(next);
    setNotice(`"${preset.label}" tebrik rozeti ${studentName} öğrencisinin mola ekranına gönderildi.`);
  };

  return (
    <section
      aria-label="Hızlı Veli Desteği ve Tebrik Rozetleri"
      className="rounded-xl border border-slate-200 bg-white p-6 space-y-4 dark:border-[#1f2633] dark:bg-[#0d1017]"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HeartHandshake className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden="true" />
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            Tek Tıkla Tebrik &amp; Destek Rozeti Gönder
          </h2>
        </div>
        <span className="font-mono-tabular text-xs text-slate-500 dark:text-slate-400">
          Toplam {cheers.length} rozet gönderildi
        </span>
      </div>

      <p className="text-xs text-slate-600 dark:text-slate-300">
        Seçtiğin mesaj öğrencinin bir sonraki Akıllı Mola ekranında sıcak bir bildirim olarak görünür.
      </p>

      <div className="flex flex-wrap gap-2.5">
        {CHEER_PRESETS.map((preset) => {
          const Icon = preset.icon;
          return (
            <button
              key={preset.badgeType}
              type="button"
              onClick={() => handleSend(preset)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-amber-300 bg-amber-50/80 px-4 py-2 text-xs font-semibold text-amber-950 hover:bg-amber-100 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200 dark:hover:bg-amber-950/50"
            >
              <Icon className="h-4 w-4 text-amber-600 dark:text-amber-400" aria-hidden="true" />
              {preset.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <p
          role="status"
          className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs font-medium text-emerald-900 dark:border-emerald-500/35 dark:bg-emerald-950/30 dark:text-emerald-200"
        >
          {notice}
        </p>
      )}
    </section>
  );
}
