// src/components/DailyCheckinModal.tsx
// 3 Saniyelik Günlük Enerji & Uyku Check-in penceresi.
// Gün içinde tamamlandığında veya kapatıldığında aynı gün F5 yenilemelerinde tekrar otomatik açılmaz;
// istenirse Durum Şeridi üzerinden manuel olarak açılabilir.

import { useEffect, useState, type FormEvent } from 'react';
import { BatteryCharging, Loader2, Moon, X } from 'lucide-react';
import type { DailyWellnessCheckin } from '../utils/phase4Features';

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
        className="w-full max-w-md overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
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
          <button
            type="button"
            disabled={isSaving}
            onClick={onDismissToday}
            aria-label="Günlük check-in penceresini kapat"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 hover:text-slate-900 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-400 dark:hover:bg-[#1a2230] dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
            Bugünkü enerji seviyene göre bekleyen odak bloklarının süresi ve mola tamponu baskı kurmadan dengelenir.
          </p>

          <div className="space-y-2">
            <span className="block text-xs font-semibold text-slate-800 dark:text-slate-200">
              Bugün Enerjin Nasıl?
            </span>
            <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
              {ENERGY_OPTIONS.map((opt) => {
                const selected = energyScore === opt.score;
                return (
                  <button
                    key={opt.score}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => setEnergyScore(opt.score)}
                    className={`min-h-[40px] rounded-lg border px-2 py-1.5 text-[11px] font-semibold transition-colors ${
                      selected
                        ? 'border-sky-800 bg-sky-800 text-white dark:border-sky-400 dark:bg-[#102538] dark:text-sky-200'
                        : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 dark:hover:bg-[#161c28]'
                    }`}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>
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
            <button
              type="button"
              disabled={isSaving}
              onClick={onDismissToday}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200 dark:hover:bg-[#1a2230]"
            >
              Bugünlük Atla
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-900 disabled:opacity-60"
            >
              {isSaving && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              Kaydet ve Uyarla
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
