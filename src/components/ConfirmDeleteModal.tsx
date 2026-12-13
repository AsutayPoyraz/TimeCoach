// src/components/ConfirmDeleteModal.tsx
// Faz 2 (2.6): Yıkıcı silme işlemleri için erişilebilir uygulama içi onay penceresi.

import { useEffect } from 'react';
import { AlertTriangle, Loader2, X } from 'lucide-react';
import { GlassActionButton } from './GlassMotionControls';

interface ConfirmDeleteModalProps {
  isOpen: boolean;
  title: string;
  description: string;
  confirmLabel?: string;
  cancelLabel?: string;
  isBusy?: boolean;
  onConfirm: () => void | Promise<void>;
  onCancel: () => void;
}

export function ConfirmDeleteModal({
  isOpen,
  title,
  description,
  confirmLabel = 'Evet, Sil',
  cancelLabel = 'Vazgeç',
  isBusy = false,
  onConfirm,
  onCancel,
}: ConfirmDeleteModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isBusy) {
        onCancel();
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [isBusy, isOpen, onCancel]);

  if (!isOpen) return null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="confirm-delete-modal-title"
      aria-describedby="confirm-delete-modal-desc"
      onClick={() => {
        if (!isBusy) onCancel();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel w-full max-w-md overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="h-[2px] w-full bg-red-600" aria-hidden="true" />
        <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 dark:border-[#1f2633]">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            </span>
            <h2
              id="confirm-delete-modal-title"
              className="font-display text-base font-semibold text-slate-900 dark:text-white"
            >
              {title}
            </h2>
          </div>
          <GlassActionButton
            type="button"
            variant="secondary"
            iconOnly
            disabled={isBusy}
            onClick={onCancel}
            aria-label="Onay penceresini kapat"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </GlassActionButton>
        </div>

        <div className="space-y-5 p-5">
          <p
            id="confirm-delete-modal-desc"
            className="text-sm leading-relaxed text-slate-700 dark:text-slate-300"
          >
            {description}
          </p>

          <div className="flex flex-wrap justify-end gap-2.5">
            <GlassActionButton
              type="button"
              variant="secondary"
              size="md"
              disabled={isBusy}
              onClick={onCancel}
            >
              {cancelLabel}
            </GlassActionButton>
            <GlassActionButton
              type="button"
              variant="danger"
              size="md"
              disabled={isBusy}
              onClick={() => void onConfirm()}
            >
              {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />}
              {isBusy ? 'Siliniyor...' : confirmLabel}
            </GlassActionButton>
          </div>
        </div>
      </div>
    </div>
  );
}
