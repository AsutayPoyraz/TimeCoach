// src/components/CommandPaletteModal.tsx
// #12: Rol bazlı global Ctrl+K / Cmd+K Akıllı Komut Paleti.

import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowRight, Command, Search, X } from 'lucide-react';

export interface CommandPaletteAction {
  id: string;
  label: string;
  category: string;
  keywords?: string;
  onRun: () => void;
}

export function CommandPaletteModal({
  isOpen,
  actions,
  onClose,
}: {
  isOpen: boolean;
  actions: CommandPaletteAction[];
  onClose: () => void;
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setQuery('');
    setSelectedIndex(0);
    const t = window.setTimeout(() => inputRef.current?.focus(), 20);
    return () => window.clearTimeout(t);
  }, [isOpen]);

  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase('tr-TR');
    if (!q) return actions;
    return actions.filter((a) =>
      `${a.label} ${a.category} ${a.keywords ?? ''}`.toLocaleLowerCase('tr-TR').includes(q)
    );
  }, [actions, query]);

  const activeIndex = filtered.length > 0 ? Math.min(selectedIndex, filtered.length - 1) : 0;

  useEffect(() => {
    setSelectedIndex(0);
  }, [query]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((i) => Math.min(Math.max(0, filtered.length - 1), i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((i) => Math.max(0, i - 1));
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].onRun();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, filtered, activeIndex, onClose]);

  if (!isOpen) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Hızlı Komut Paleti"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/65 p-4 pt-20 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="tc-glass-panel w-full max-w-lg overflow-hidden rounded-2xl shadow-2xl"
      >
        <div className="flex items-center gap-2.5 border-b border-slate-200 px-4 py-3 dark:border-[#1f2633]">
          <Search className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ekran, öğrenci, rapor veya hızlı işlem ara..."
            className="w-full bg-transparent text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none dark:text-white"
          />
          <span className="hidden sm:inline-flex items-center gap-0.5 rounded border border-slate-200 px-1.5 py-0.5 font-mono-tabular text-[11px] text-slate-500 dark:border-[#252d3d] dark:text-slate-400">
            <Command className="h-2.5 w-2.5" aria-hidden="true" />K
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Komut paletini kapat"
            className="rounded-lg p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-0.5">
          {filtered.length === 0 ? (
            <p className="px-3 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
              “{query}” için eşleşen komut bulunamadı.
            </p>
          ) : (
            filtered.map((item, idx) => {
              const active = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setSelectedIndex(idx)}
                  onClick={() => {
                    item.onRun();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2.5 text-left text-xs transition ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-white/[0.06]'
                  }`}
                >
                  <span className="min-w-0">
                    <span className="block font-semibold truncate">{item.label}</span>
                    <span
                      className={`block text-[10.5px] ${
                        active ? 'text-sky-100' : 'text-slate-500 dark:text-slate-400'
                      }`}
                    >
                      {item.category}
                    </span>
                  </span>
                  <ArrowRight className="h-3.5 w-3.5 shrink-0 opacity-75" aria-hidden="true" />
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
