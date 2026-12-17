// src/components/NotificationCenterBell.tsx
// Tüm roller (Öğrenci, Veli, Öğretmen) için birleşik bildirim zili ve okundu yönetimi açılır menüsü.

import { useEffect, useRef, useState } from 'react';
import { Bell, CheckCheck, ChevronRight } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import type { UnifiedNotificationItem } from '../utils/notifications';
import { formatDateTime24h } from '../utils/timeFormat';
import { GLASS_SPRING, GlassActionButton, useReducedMotionPref } from './GlassMotionControls';

interface NotificationCenterBellProps {
  items: UnifiedNotificationItem[];
  onSelectItem: (item: UnifiedNotificationItem) => void;
  onMarkAllRead: () => void;
  compact?: boolean;
}

export function NotificationCenterBell({
  items,
  onSelectItem,
  onMarkAllRead,
  compact = false,
}: NotificationCenterBellProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const reduceMotion = useReducedMotionPref();

  const unreadCount = items.filter((item) => !item.isRead).length;

  useEffect(() => {
    if (!open) return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  return (
    <div ref={containerRef} className="relative print:hidden">
      <GlassActionButton
        type="button"
        variant={unreadCount > 0 ? 'sky' : 'secondary'}
        size={compact ? 'xs' : 'sm'}
        data-testid="unified-notification-bell"
        aria-expanded={open}
        aria-haspopup="dialog"
        aria-label={`Bildirim merkezi (${unreadCount} okunmamış bildirim)`}
        onClick={() => setOpen((v) => !v)}
        className="relative"
      >
        <Bell className="h-4 w-4 shrink-0" aria-hidden="true" />
        {!compact && <span className="hidden sm:inline">Bildirimler</span>}
        {unreadCount > 0 && (
          <span
            data-testid="unified-notification-badge"
            className="font-mono-tabular inline-flex min-w-[18px] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white"
          >
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </GlassActionButton>

      <AnimatePresence>
        {open && (
          <motion.div
            role="dialog"
            aria-label="Birleşik Bildirim Merkezi"
            initial={reduceMotion ? false : { opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0, y: -4, scale: 0.97 }}
            transition={GLASS_SPRING}
            className="tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-11 sm:w-96 z-50 rounded-2xl p-4 shadow-2xl space-y-3"
          >
            <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-2.5 dark:border-[#1f2633]">
              <div>
                <p className="text-xs font-bold text-slate-900 dark:text-white">
                  Bildirim Merkezi
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {unreadCount > 0
                    ? `${unreadCount} okunmamış bildirim`
                    : 'Tüm bildirimler okundu'}
                </p>
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={onMarkAllRead}
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-sky-800 hover:bg-sky-50 dark:text-sky-300 dark:hover:bg-sky-950/50"
                >
                  <CheckCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  Tümünü Okundu İşaretle
                </button>
              )}
            </div>

            {items.length === 0 ? (
              <p className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-4 text-center text-xs text-slate-500 dark:border-[#1f2633] dark:bg-[#07090d] dark:text-slate-400">
                Şu anda yeni bir bildirim veya yaklaşan blok bulunmuyor.
              </p>
            ) : (
              <ul className="max-h-[58vh] space-y-2 overflow-y-auto pr-0.5">
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setOpen(false);
                        onSelectItem(item);
                      }}
                      className={`w-full rounded-xl border p-3 text-left transition-colors ${
                        item.isRead
                          ? 'border-slate-200 bg-slate-50/70 hover:bg-slate-100/90 dark:border-[#1f2633] dark:bg-[#07090d] dark:hover:bg-[#111827]'
                          : item.urgent
                          ? 'border-amber-300 bg-amber-50/90 hover:bg-amber-100/80 dark:border-amber-500/40 dark:bg-amber-950/30 dark:hover:bg-amber-950/45'
                          : 'border-sky-200 bg-sky-50/85 hover:bg-sky-100/80 dark:border-sky-500/35 dark:bg-sky-950/25 dark:hover:bg-sky-950/40'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[10.5px] font-bold uppercase tracking-wide text-sky-800 dark:text-sky-300">
                          {!item.isRead && (
                            <span
                              aria-label="Okunmamış"
                              className="h-2 w-2 rounded-full bg-rose-600"
                            />
                          )}
                          {item.categoryLabel}
                        </span>
                        <span className="font-mono-tabular text-[10.5px] text-slate-500 dark:text-slate-400">
                          {formatDateTime24h(item.timestamp)}
                        </span>
                      </div>
                      <div className="mt-1 flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-semibold text-slate-900 dark:text-white">
                            {item.title}
                          </p>
                          <p className="mt-0.5 line-clamp-2 text-[11px] leading-relaxed text-slate-600 dark:text-slate-300">
                            {item.body}
                          </p>
                        </div>
                        <ChevronRight
                          className="mt-0.5 h-4 w-4 shrink-0 text-slate-400"
                          aria-hidden="true"
                        />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
