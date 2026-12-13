// src/components/DailyCheckinModal.tsx
// 3 Saniyelik Günlük Enerji & Uyku Check-in penceresi.
// Gün içinde tamamlandığında veya kapatıldığında aynı gün F5 yenilemelerinde tekrar otomatik açılmaz;
// istenirse Durum Şeridi üzerinden manuel olarak açılabilir.

import { useEffect, useState, type FormEvent } from 'react';
import { BatteryCharging, Loader2, Moon, X } from 'lucide-react';
import type { DailyWellnessCheckin } from '../utils/phase4Features';
import { GlassActionButton, GlassSegmentedControl } from './GlassMotionControls';

interface DailyCheckinModalProps {
  isOpen: boolean;
  existingCheckin: DailyWellnessCheckin | null;
  onDismissToday: () => void;
  onSaveCheckin: (input: {
    sleepHours: number;
    energyScore: 1 | 2 | 3 | 4 | 5;
  }) => Promise<void> | void;
}

const ENERGY_OPTIONS: Array<{ score: 1 | 2 | 3 | 4 | 5; label: string }> = [
  { score: 1, label: '1 · Çok Yorgun' },
  { score: 2, label: '2 · Düşük' },
  { score: 3, label: '3 · Orta' },
  { score: 4, label: '4 · İyi' },
  { score: 5, label: '5 · Zinde' },
];

export function DailyCheckinModal({
  isOpen,
  existingCheckin,
  onDismissToday,
  onSaveCheckin,
}: DailyCheckinModalProps) {
  const [energyScore, setEnergyScore] = useState<1 | 2 | 3 | 4 | 5>(
    existingCheckin?.energyScore ?? 4
  );
  const [sleepHours, setSleepHours] = useState<number>(
    existingCheckin?.sleepHours ?? 7.5
  );
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setEnergyScore(existingCheckin?.energyScore ?? 4);
    setSleepHours(existingCheckin?.sleepHours ?? 7.5);
  }, [existingCheckin, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        onDismissToday();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, isSaving, onDismissToday]);

  if (!isOpen) return null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isSaving) return;
    setIsSaving(true);
    try {
      await onSaveCheckin({ sleepHours, energyScore });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-checkin-title"
      onClick={() => {
        if (!isSaving) onDismissToday();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <form
        noValidate
        onSubmit={handleSubmit}
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel w-full max-w-xl overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
          <div className="flex items-center gap-2">
            <BatteryCharging className="h-4 w-4 text-sky-700 dark:text-sky-400" aria-hidden="true" />
            <h2
              id="daily-checkin-title"
              className="font-display text-base font-bold text-slate-900 dark:text-white"
            >
              3 Saniyelik Günlük Check-in
            </h2>
          </div>
          <GlassActionButton
            type="button"
            variant="secondary"
            iconOnly
            disabled={isSaving}
            onClick={onDismissToday}
            aria-label="Günlük check-in penceresini kapat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Bugünkü enerji seviyene göre bekleyen odak bloklarının süresi ve mola tamponu baskı kurmadan dengelenir.
          </p>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Bugün Enerjin Nasıl?
            </span>
            <GlassSegmentedControl<'1' | '2' | '3' | '4' | '5'>
              ariaLabel="Bugün Enerjin Nasıl?"
              roleMode="group"
              layout="wrap"
              size="xs"
              value={String(energyScore) as '1' | '2' | '3' | '4' | '5'}
              onChange={(val) => setEnergyScore(Number(val) as 1 | 2 | 3 | 4 | 5)}
              options={ENERGY_OPTIONS.map((opt) => ({
                id: String(opt.score) as '1' | '2' | '3' | '4' | '5',
                label: opt.label,
              }))}
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="checkin-sleep-hours"
                className="inline-flex items-center gap-1.5 font-semibold text-slate-800 dark:text-slate-200"
              >
                <Moon className="h-3.5 w-3.5 text-sky-700 dark:text-sky-400" aria-hidden="true" />
                Dün Geceki Uyku Süren
              </label>
              <span className="font-mono-tabular font-bold text-sky-800 dark:text-sky-300">
                {sleepHours} saat
              </span>
            </div>
            <input
              id="checkin-sleep-hours"
              type="range"
              min={4}
              max={10}
              step={0.5}
              value={sleepHours}
              onChange={(e) => setSleepHours(Number(e.target.value))}
              className="w-full accent-sky-700 cursor-pointer"
            />
            <div className="flex justify-between font-mono-tabular text-[10px] text-slate-500 dark:text-slate-400">
              <span>4 sa</span>
              <span>7 sa</span>
              <span>10 sa</span>
            </div>
          </div>

          <div className="flex flex-wrap justify-end gap-2 pt-2">
            <GlassActionButton
              variant="secondary"
              size="md"
              disabled={isSaving}
              onClick={onDismissToday}
            >
              Bugünlük Atla
            </GlassActionButton>
            <GlassActionButton
              type="submit"
              variant="primary"
              size="md"
              disabled={isSaving}
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Kaydet ve Uyarla
            </GlassActionButton>
          </div>
        </div>
      </form>
    </div>
  );
}
