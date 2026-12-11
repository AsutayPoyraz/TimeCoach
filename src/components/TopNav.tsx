// src/components/TopNav.tsx
// 2030 Eğitim Vizyonu üst gezinme çubuğu: Marka ikonu, kapsül sekme navigasyonu,
// paylaşılan Açık/Koyu Mod & Aa erişilebilirlik kontrolleri ve birincil eylem düğmesi.

import { Calendar, Download, SlidersHorizontal, Sparkles, Timer, User, Users, WifiOff } from 'lucide-react';
import type { UserRole } from '../types/timecoach';
import { ThemeA11yControls } from './ThemeA11yControls';

export type ActiveTab = 'planner' | 'focus' | 'coach' | 'community' | 'profile';

interface TopNavProps {
  role: UserRole;
  activeTab: ActiveTab;
  onChangeTab: (tab: ActiveTab) => void;
  onQuickAction: () => void;
  focusRunning: boolean;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
  isOnline?: boolean;
}

const STUDENT_NAV_ITEMS: Array<{
  id: ActiveTab;
  label: string;
  compactSuffix?: string;
  mobileLabel: string;
  Icon: typeof Calendar;
}> = [
  { id: 'planner', label: 'Programım', mobileLabel: 'Programım', Icon: Calendar },
  { id: 'focus', label: 'Odak', compactSuffix: ' Modu', mobileLabel: 'Odak', Icon: Timer },
  { id: 'coach', label: 'AI Koç', mobileLabel: 'AI Koç', Icon: Sparkles },
  { id: 'community', label: 'Odalar', compactSuffix: ' & Sınıf', mobileLabel: 'Odalar', Icon: Users },
  { id: 'profile', label: 'Profilim', mobileLabel: 'Profilim', Icon: User },
];

export function TopNav({
  role,
  activeTab,
  onChangeTab,
  onQuickAction,
  focusRunning,
  canInstallPwa = false,
  onInstallPwa,
  isOnline = true,
}: TopNavProps) {
  const navItems: Array<{ id: ActiveTab; label: string; compactSuffix?: string }> =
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
    <>
      <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 backdrop-blur-md dark:border-[#1a202c] dark:bg-[#0a0d12]/95">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-1.5 sm:gap-3 px-3 py-2.5 sm:px-6 sm:py-3.5 lg:gap-6">
          {/* Bölge 1: Marka */}
          <button
            type="button"
            onClick={() => onChangeTab('planner')}
            className="flex items-center gap-1.5 sm:gap-2 whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-sky-500"
          >
            <span
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300"
              aria-hidden="true"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <span className="font-display text-sm sm:text-base lg:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
              TimeCoach AI
            </span>
          </button>

          {/* Bölge 2: Tablet & Masaüstü kapsül navigasyonu (>= 768px) */}
          <nav
            aria-label="Ana menü"
            className="hidden md:flex items-center gap-0.5 lg:gap-1 rounded-full border border-slate-200 bg-slate-100 p-1 dark:border-[#1f2633] dark:bg-[#0d1017]"
          >
            {navItems.map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onChangeTab(item.id)}
                  aria-current={active ? 'page' : undefined}
                  className={`rounded-full px-2.5 lg:px-3.5 py-1.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                    active
                      ? 'bg-white text-sky-900 shadow-xs dark:bg-[#102538] dark:text-sky-300'
                      : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                  }`}
                >
                  {item.label}
                  {item.compactSuffix && (
                    <span className="hidden xl:inline">{item.compactSuffix}</span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* Bölge 3: Tema/Erişilebilirlik + PWA Yükle + Birincil Eylem */}
          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <ThemeA11yControls />

            {canInstallPwa && onInstallPwa && (
              <button
                type="button"
                onClick={onInstallPwa}
                aria-label="Uygulamayı cihazına yükle"
                className="inline-flex items-center gap-1 rounded-lg border border-sky-700 bg-sky-50 px-2.5 py-2 text-[11px] sm:text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/40 dark:bg-[#102538] dark:text-sky-300 whitespace-nowrap shrink-0 min-h-[40px]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">Uygulamayı </span>Yükle
              </button>
            )}

            <button
              type="button"
              onClick={onQuickAction}
              aria-label={ctaLabel}
              className={`rounded-lg px-2.5 py-2 text-[11px] sm:px-3.5 sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                role !== 'ogrenci'
                  ? 'border border-slate-300 bg-white text-slate-900 hover:bg-slate-100 active:bg-slate-200 dark:border-[#252d3d] dark:bg-[#11161f] dark:text-slate-100 dark:hover:border-slate-500'
                  : focusRunning
                  ? 'bg-emerald-800 text-white hover:bg-emerald-900 active:bg-emerald-950'
                  : 'bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
              }`}
            >
              {role === 'ogrenci' && !focusRunning ? (
                <>
                  <span className="hidden lg:inline">Haftalık </span>Plan Üret
                </>
              ) : (
                ctaLabel
              )}
            </button>
          </div>
        </div>
        {!isOnline && (
          <div
            role="status"
            className="border-t border-amber-200 bg-amber-50 px-4 py-1.5 text-center text-[11px] font-semibold text-amber-950 dark:border-amber-500/30 dark:bg-amber-950/35 dark:text-amber-200"
          >
            <span className="inline-flex items-center gap-1.5">
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              Çevrimdışı mod: Kayıtlı programın ve çalışma kartların yerelde kullanılabilir.
            </span>
          </div>
        )}
      </header>

      {/* Mobil sabit alt sekme çubuğu (< 768px, başparmak dostu 5 sekme) */}
      {role === 'ogrenci' && (
        <nav
          aria-label="Mobil alt menü"
          className="fixed bottom-0 inset-x-0 z-40 grid grid-cols-5 border-t border-slate-200 bg-white/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)] dark:border-[#1a202c] dark:bg-[#0a0d12]/95 md:hidden"
        >
          {STUDENT_NAV_ITEMS.map((item) => {
            const active = activeTab === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeTab(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex flex-col items-center justify-center gap-0.5 px-1 py-2 text-[11px] font-semibold transition-colors min-h-[56px] focus-visible:outline-2 focus-visible:outline-inset focus-visible:outline-sky-500 ${
                  active
                    ? 'bg-sky-50 text-sky-900 dark:bg-[#102538] dark:text-sky-300'
                    : 'text-slate-700 hover:text-slate-950 dark:text-slate-300 dark:hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="truncate max-w-full">{item.mobileLabel}</span>
              </button>
            );
          })}
        </nav>
      )}
    </>
  );
}
