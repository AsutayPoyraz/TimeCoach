// src/components/CollapsibleToolCard.tsx
// İkincil araçları tek satırlık canlı özet şeridi halinde daraltıp istendiğinde açan akordeon bileşeni.

import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface CollapsibleToolCardProps {
  title: string;
  summary: string;
  badge?: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  testId?: string;
  children: ReactNode;
}

export function CollapsibleToolCard({
  title,
  summary,
  badge,
  icon,
  defaultOpen = false,
  testId,
  children,
}: CollapsibleToolCardProps) {
  const [isOpen, setIsOpen] = useState(defaultOpen);

  return (
    <div
      data-testid={testId}
      className="rounded-3xl border border-slate-200/80 bg-white/95 shadow-xs transition-colors dark:border-slate-800 dark:bg-slate-900/80"
    >
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-3 rounded-3xl px-5 py-3.5 text-left transition-colors hover:bg-slate-50/90 focus-visible:outline-2 focus-visible:outline-sky-500 dark:hover:bg-slate-800/60"
      >
        <div className="flex min-w-0 items-center gap-3">
          {icon && (
            <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200">
              {icon}
            </span>
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold text-slate-900 dark:text-white">{title}</span>
              {badge && (
                <span className="rounded-lg bg-sky-100 px-2 py-0.5 text-[11px] font-semibold text-sky-800 dark:bg-sky-950/60 dark:text-sky-300">
                  {badge}
                </span>
              )}
            </div>
            <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">{summary}</p>
          </div>
        </div>

        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
          {isOpen ? 'Gizle' : 'Aç'}
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-200 ${
              isOpen ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-slate-200/70 p-4 sm:p-5 dark:border-slate-800/80">
          {children}
        </div>
      )}
    </div>
  );
}
