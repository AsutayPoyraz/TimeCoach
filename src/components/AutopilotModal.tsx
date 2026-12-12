// src/components/AutopilotModal.tsx
// Özellik 1: Akıllı Telafi & Net Getirisi (ROI) Otopilotu önizleme ve onay modalı.

import { useEffect } from 'react';
import { CalendarPlus, Check, Loader2, Sparkles, TrendingUp, X } from 'lucide-react';
import type { AutopilotPlanPreview, AutopilotPlanSlot } from '../types/timecoach';
import { formatTime24h } from '../utils/timeFormat';

interface AutopilotModalProps {
  isOpen: boolean;
  preview: AutopilotPlanPreview;
  isApplying: boolean;
  onClose: () => void;
  onApply: (slots: AutopilotPlanSlot[]) => Promise<void>;
}

const DAY_TIME_FMT = new Intl.DateTimeFormat('tr-TR', {
  weekday: 'long',
  day: 'numeric',
  month: 'short',
});

export function AutopilotModal({
  isOpen,
  preview,
  isApplying,
  onClose,
  onApply,
}: AutopilotModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isApplying) {
        onClose();
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [isApplying, isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="autopilot-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs"
      onClick={() => {
        if (!isApplying) onClose();
      }}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-[#252d3d] dark:bg-[#0d1017]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="h-[2px] w-full bg-sky-500" aria-hidden="true" />
        <div className="p-6 space-y-5">
          <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4 dark:border-[#1f2633]">
            <div>
              <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300">
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                Akıllı Telafi &amp; Net Getirisi (ROI) Otopilotu
              </p>
              <h2
                id="autopilot-modal-title"
                className="mt-1 font-display text-lg font-bold text-slate-900 dark:text-white"
              >
                Haftayı Yeniden Dengele · Önerilen 3 Blok
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                Kaçırılan blokların, bekleyen Yanlış Kutusu tekrarların ve deneme net açıkların analiz edilerek çakışmasız boş saatlere yerleştirildi.
              </p>
            </div>
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              aria-label="Otopilot önizlemesini kapat"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:bg-[#1a2230] disabled:opacity-50"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#11161f]">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Kaçırılan / Geciken
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-amber-700 dark:text-amber-400">
                {preview.missedBlocksCount} blok
              </p>
            </div>
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 dark:border-[#1f2633] dark:bg-[#11161f]">
              <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                Tekrarı Gelen Yanlış
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-slate-900 dark:text-white">
                {preview.dueMistakesCount} kart
              </p>
            </div>
            <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-500/35 dark:bg-emerald-950/25">
              <p className="text-[11px] font-medium text-emerald-800 dark:text-emerald-300">
                Tahmini Net Katkısı
              </p>
              <p className="mt-1 font-mono-tabular text-xl font-bold text-emerald-800 dark:text-emerald-300">
                +{preview.totalEstimatedNetGain} Net
              </p>
            </div>
          </div>

          {preview.slots.length === 0 ? (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-5 text-center text-xs text-slate-600 dark:border-[#1f2633] dark:bg-[#11161f] dark:text-slate-300">
              {preview.emptyReason || 'Şu an eklenecek yeni telafi bloğu önerisi yok.'}
            </div>
          ) : (
            <div className="space-y-3">
              {preview.slots.map((slot, index) => (
                <article
                  key={slot.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 space-y-2 dark:border-[#1f2633] dark:bg-[#11161f]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-sky-800 dark:text-sky-300">
                        #{index + 1}
                      </span>
                      <h3 className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {slot.dersAdi}
                      </h3>
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-100 px-2 py-0.5 font-mono-tabular text-[11px] font-semibold text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300">
                        <TrendingUp className="h-3 w-3" aria-hidden="true" />
                        +{slot.roiNetPerHour} net/saat ROI (+{slot.estimatedNetGain} net)
                      </span>
                    </div>
                    <span className="font-mono-tabular text-xs font-semibold text-slate-700 dark:text-slate-200">
                      {DAY_TIME_FMT.format(new Date(slot.baslangicZamani))} ·{' '}
                      {formatTime24h(slot.baslangicZamani)} ({slot.sureDk} dk)
                    </span>
                  </div>
                  <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    {slot.konuNotu}
                  </p>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    Neden seçildi: {slot.reason}
                  </p>
                </article>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-4 dark:border-[#1f2633]">
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:bg-[#1a2230] disabled:opacity-50"
            >
              Vazgeç
            </button>
            <button
              type="button"
              disabled={isApplying || preview.slots.length === 0}
              onClick={() => void onApply(preview.slots)}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg bg-sky-800 px-5 py-2 text-xs font-semibold text-white hover:bg-sky-900 active:bg-sky-950 disabled:opacity-60"
            >
              {isApplying ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : preview.slots.length > 0 ? (
                <CalendarPlus className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <Check className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {isApplying ? 'Plan Uygulanıyor...' : 'Planı Uygula'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
