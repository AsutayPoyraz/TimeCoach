// src/components/RescheduleDiffPreviewModal.tsx
// Özellik 2: Eski vs Yeni blok önizleme tablosu + sürükle-bırak gün/saat dilimi ayarı + "Kurtarmayı Uygula".

import { useState, type DragEvent } from 'react';
import { ArrowRight, CalendarClock, GripVertical, Loader2, RefreshCw, X } from 'lucide-react';
import type { RescuedBlockSuggestion } from '../types/timecoach';
import { formatDateTime24h } from '../utils/timeFormat';

interface RescheduleDiffPreviewModalProps {
  isOpen: boolean;
  summary: string;
  aiSource: 'ai' | 'fallback';
  suggestions: RescuedBlockSuggestion[];
  isApplying: boolean;
  onRetryAi: () => void;
  onApply: (edited: RescuedBlockSuggestion[]) => Promise<void>;
  onClose: () => void;
}

const TARGET_SLOTS = [
  { id: 'd0-18', dayOffset: 0, hour: 18, label: 'Bugün 18:00' },
  { id: 'd0-20', dayOffset: 0, hour: 20, label: 'Bugün 20:00' },
  { id: 'd1-17', dayOffset: 1, hour: 17, label: 'Yarın 17:00' },
  { id: 'd1-19', dayOffset: 1, hour: 19, label: 'Yarın 19:00' },
  { id: 'd2-17', dayOffset: 2, hour: 17, label: '2 Gün Sonra 17:00' },
  { id: 'd2-19', dayOffset: 2, hour: 19, label: '2 Gün Sonra 19:00' },
  { id: 'd3-18', dayOffset: 3, hour: 18, label: '3 Gün Sonra 18:00' },
];

function slotIso(dayOffset: number, hour: number): string {
  const d = new Date();
  d.setDate(d.getDate() + dayOffset);
  d.setHours(hour, 0, 0, 0);
  return d.toISOString();
}

export function RescheduleDiffPreviewModal({
  isOpen,
  summary,
  aiSource,
  suggestions,
  isApplying,
  onRetryAi,
  onApply,
  onClose,
}: RescheduleDiffPreviewModalProps) {
  const [edited, setEdited] = useState<RescuedBlockSuggestion[]>(suggestions);
  const [draggedId, setDraggedId] = useState<number | null>(null);

  if (!isOpen) return null;

  // Prop değişiminde senkron tut
  const activeItems =
    edited.length === suggestions.length &&
    edited.every((e, idx) => e.originalBlockId === suggestions[idx]?.originalBlockId)
      ? edited
      : suggestions;

  const moveBlockToIso = (originalBlockId: number, nextIso: string) => {
    setEdited(
      activeItems.map((item) =>
        item.originalBlockId === originalBlockId ? { ...item, newStartIso: nextIso } : item
      )
    );
  };

  const handleDropOnSlot = (e: DragEvent<HTMLDivElement>, dayOffset: number, hour: number) => {
    e.preventDefault();
    if (draggedId === null) return;
    moveBlockToIso(draggedId, slotIso(dayOffset, hour));
    setDraggedId(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="rescue-diff-title"
      onClick={() => !isApplying && onClose()}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-[#1f2633] dark:bg-[#11161f]"
      >
        <div className="h-[2px] w-full bg-amber-500" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
          <div className="flex items-center gap-2">
            <CalendarClock className="h-5 w-5 text-amber-600 dark:text-amber-400" aria-hidden="true" />
            <div>
              <h2
                id="rescue-diff-title"
                className="font-display text-base font-bold text-slate-900 dark:text-white"
              >
                Haftamı Kurtar · Eski / Yeni Program Önizlemesi
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-400">{summary}</p>
            </div>
          </div>
          <button
            type="button"
            disabled={isApplying}
            onClick={onClose}
            aria-label="Önizlemeyi kapat"
            className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 dark:border-[#252d3d] dark:text-slate-300"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="p-5 space-y-5">
          {aiSource === 'fallback' && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950 dark:border-amber-500/40 dark:bg-amber-950/30 dark:text-amber-200">
              <span>AI bağlantısı yerine kural tabanlı bilişsel yük dengeleyici kullanıldı.</span>
              <button
                type="button"
                onClick={onRetryAi}
                className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-semibold text-amber-900 dark:bg-[#07090d] dark:text-amber-200"
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                AI ile Yeniden Dene
              </button>
            </div>
          )}

          {/* Eski vs Yeni Diff Listesi (Sürüklenebilir Kartlar) */}
          <div className="space-y-2.5">
            {activeItems.map((item) => (
              <div
                key={item.originalBlockId}
                draggable
                onDragStart={() => setDraggedId(item.originalBlockId)}
                className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 sm:flex-row sm:items-center sm:justify-between dark:border-[#252d3d] dark:bg-[#07090d]"
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <GripVertical
                    className="mt-0.5 h-4 w-4 shrink-0 cursor-grab text-slate-400"
                    aria-hidden="true"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-display text-sm font-bold text-slate-900 dark:text-white">
                        {item.dersAdi}
                      </span>
                      <span className="rounded-md bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                        {item.strategy} · {item.durationMin} dk
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-400">{item.reason}</p>
                    <div className="flex flex-wrap items-center gap-2 text-[11px] font-mono-tabular">
                      <span className="line-through text-slate-500">
                        {formatDateTime24h(item.originalStartIso)}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                      <span className="font-semibold text-emerald-700 dark:text-emerald-300">
                        {formatDateTime24h(item.newStartIso)}
                      </span>
                    </div>
                  </div>
                </div>

                <select
                  aria-label={`${item.dersAdi} yeni zaman dilimi`}
                  value=""
                  onChange={(e) => {
                    const slot = TARGET_SLOTS.find((s) => s.id === e.target.value);
                    if (slot) moveBlockToIso(item.originalBlockId, slotIso(slot.dayOffset, slot.hour));
                  }}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-800 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100"
                >
                  <option value="">Saat Dilimi Değiştir...</option>
                  {TARGET_SLOTS.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          {/* Sürükle-Bırak Hedef Zaman Dilimleri */}
          <div className="space-y-2">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500 dark:text-slate-400">
              Sürükle-Bırak Zaman Dilimleri (Kartı tutup aşağıdaki bir slota bırakabilirsin)
            </p>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TARGET_SLOTS.map((slot) => (
                <div
                  key={slot.id}
                  onDragOver={(e) => e.preventDefault()}
                  onDrop={(e) => handleDropOnSlot(e, slot.dayOffset, slot.hour)}
                  className="rounded-lg border border-dashed border-sky-300 bg-sky-50/50 px-3 py-2 text-center text-xs font-medium text-sky-900 transition-colors hover:border-sky-500 dark:border-sky-500/35 dark:bg-[#102538]/40 dark:text-sky-200"
                >
                  {slot.label}
                </div>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2.5 border-t border-slate-200 pt-4 dark:border-[#1f2633]">
            <button
              type="button"
              disabled={isApplying}
              onClick={onClose}
              className="min-h-[40px] rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 hover:bg-slate-100 dark:border-[#252d3d] dark:bg-[#07090d] dark:text-slate-200"
            >
              İptal
            </button>
            <button
              type="button"
              disabled={isApplying || activeItems.length === 0}
              onClick={() => void onApply(activeItems)}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-lg bg-emerald-700 px-5 py-2 text-xs font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {isApplying && <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />}
              Kurtarmayı Uygula ({activeItems.length} Blok)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
