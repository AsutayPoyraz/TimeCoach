// src/components/TopNav.tsx
// 2030 Eğitim Vizyonu üst gezinme çubuğu: Marka ikonu, kapsül sekme navigasyonu,
// paylaşılan Açık/Koyu Mod & Aa erişilebilirlik kontrolleri ve birincil eylem düğmesi.

import { SlidersHorizontal } from 'lucide-react';
import type { UserRole } from '../types/timecoach';
import { ThemeA11yControls } from './ThemeA11yControls';

export type ActiveTab = 'planner' | 'focus' | 'coach' | 'community' | 'profile';

interface TopNavProps {
  role: UserRole;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  onQuickAction: () => void;
  focusRunning: boolean;
}

const STUDENT_NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'planner', label: 'Programım' },
  { id: 'focus', label: 'Odak Modu' },
  { id: 'coach', label: 'AI Koç' },
  { id: 'community', label: 'Odalar & Sınıf' },
  { id: 'profile', label: 'Profilim' },
];

export function TopNav({
  role,
  activeTab,
  onChangeTab,
  onQuickAction,
  focusRunning,
}: TopNavProps) {
  const navItems =
    role === 'ogrenci'
      ? STUDENT_NAV_ITEMS
      : [
          {
            id: 'planner' as ActiveTab,
            label: role === 'veli' ? 'Veli Takip' : 'Sınıf & Pilot Paneli',
          },
        ];

  const ctaLabel =
    role !== 'ogrenci'
      ? 'Çıkış Yap'
      : focusRunning
      ? 'Odak Oturumuna Dön'
      : 'Haftalık Plan Üret';

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-[#1a202c] dark:bg-[#0a0d12]/95">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:gap-6 sm:px-6">
        {/* Bölge 1: Marka */}
        <button
          type="button"
          onClick={() => onChangeTab('planner')}
          className="flex items-center gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-500"
        >
          <span
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-400"
            aria-hidden="true"
          >
            <SlidersHorizontal className="h-4 w-4" />
          </span>
          <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
            TimeCoach AI
          </span>
        </button>

        {/* Bölge 2: PC kapsül navigasyonu (>= 1024px) */}
        <nav
          aria-label="Ana menü"
          className="hidden lg:flex items-center gap-1 rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-[#1f2633] dark:bg-[#0d1017]"
        >
          {navItems.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[34px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                  active
                    ? 'bg-white text-sky-700 shadow-xs dark:bg-[#102538] dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>

        {/* Bölge 3: Tema/Erişilebilirlik + Birincil Eylem */}
        <div className="flex items-center gap-2 shrink-0">
          <ThemeA11yControls />

          <button
            type="button"
            onClick={onQuickAction}
            className={`rounded-lg px-2.5 py-1 text-[11px] sm:px-3.5 sm:py-2 sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[28px] sm:min-h-[38px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
              role !== 'ogrenci'
                ? 'border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-200 dark:hover:border-slate-600'
                : focusRunning
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-sky-600 text-white hover:bg-sky-500'
            }`}
          >
            {ctaLabel}
          </button>
        </div>
      </div>

      {/* Mobil & Tablet alt gezinme satırı (< 1024px, öğrenci sekmeleri) */}
      {role === 'ogrenci' && (
        <nav
          aria-label="Mobil menü"
          className="flex lg:hidden items-center justify-between gap-1 overflow-x-auto border-t border-slate-200/80 px-2 py-1.5 dark:border-[#1a202c]"
        >
          {STUDENT_NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`rounded-lg px-2.5 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0 min-h-[36px] transition-colors ${
                  active
                    ? 'bg-sky-50 text-sky-700 dark:bg-[#102538] dark:text-sky-400'
                    : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
                }`}
              >
                {item.label}
              </button>
            );
          })}
        </nav>
      )}
    </header>
  );
}
