// src/components/SidebarShell.tsx
// Masaüstünde sabit, mobilde açılır/kapanır (hamburger) sade sol kenar çubuğu kabuğu.

import { useEffect, useState } from 'react';
import {
  BarChart3,
  BellRing,
  BookCheck,
  Calendar,
  Cloud,
  Download,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  SlidersHorizontal,
  Sparkles,
  Timer,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import type { UserRole } from '../types/timecoach';
import {
  getDefaultScreenForRole,
  getRoleLabel,
  type AppScreen,
} from '../utils/navigation';
import { ThemeA11yControls } from './ThemeA11yControls';

interface NavItemConfig {
  id: AppScreen;
  label: string;
  badgeText?: string;
  Icon: typeof Calendar;
}

interface SidebarShellProps {
  role: UserRole;
  userName: string;
  currentScreen: AppScreen;
  onNavigate: (screen: AppScreen) => void;
  onLogout: () => void;
  authMode?: 'loading' | 'unauthenticated' | 'supabase' | 'demo';
  focusRunning?: boolean;
  dueMistakesCount?: number;
  pendingApprovalsCount?: number;
  isOnline?: boolean;
  canInstallPwa?: boolean;
  onInstallPwa?: () => void;
}

export function SidebarShell({
  role,
  userName,
  currentScreen,
  onNavigate,
  onLogout,
  authMode = 'demo',
  focusRunning = false,
  dueMistakesCount = 0,
  pendingApprovalsCount = 0,
  isOnline = true,
  canInstallPwa = false,
  onInstallPwa,
}: SidebarShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen]);

  const roleLabel = getRoleLabel(role);
  const defaultScreen = getDefaultScreenForRole(role);

  const navItems: NavItemConfig[] =
    role === 'veli'
      ? [
          { id: 'parent_overview', label: 'Genel Bakış', Icon: LayoutDashboard },
          {
            id: 'parent_approvals',
            label: 'Onaylar & Sözleşme',
            badgeText: pendingApprovalsCount > 0 ? String(pendingApprovalsCount) : undefined,
            Icon: BellRing,
          },
          { id: 'parent_announcements', label: 'Sınıf Duyuruları', Icon: Megaphone },
        ]
      : role === 'ogretmen'
      ? [
          { id: 'teacher_classes', label: 'Sınıflar & Öğrenciler', Icon: Users },
          { id: 'teacher_assignments', label: 'Ödev & Duyurular', Icon: BookCheck },
          { id: 'teacher_analytics', label: 'Analiz & Raporlar', Icon: BarChart3 },
        ]
      : [
          { id: 'planner', label: 'Programım', Icon: Calendar },
          { id: 'exams', label: 'Deneme & Net', Icon: BarChart3 },
          {
            id: 'review',
            label: 'Yanlış Kutusu & Müfredat',
            badgeText: dueMistakesCount > 0 ? String(dueMistakesCount) : undefined,
            Icon: Layers,
          },
          {
            id: 'focus',
            label: 'Odak Modu',
            badgeText: focusRunning ? 'Aktif' : undefined,
            Icon: Timer,
          },
          { id: 'coach', label: 'AI Koç', Icon: Sparkles },
          { id: 'community', label: 'Odalar & Sınıf', Icon: Users },
        ];

  const handleSelectScreen = (screen: AppScreen) => {
    setMobileOpen(false);
    onNavigate(screen);
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between bg-white dark:bg-[#0a0d12]">
      {/* Üst Kısım: Marka, Aktif Rol ve Yerel Mod Göstergesi */}
      <div>
        <div className="flex items-center justify-between gap-2 border-b border-slate-200/90 px-4 py-4 dark:border-[#1a202c]">
          <button
            type="button"
            onClick={() => handleSelectScreen(defaultScreen)}
            className="flex items-center gap-2.5 text-left min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
          >
            <span
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-sky-200 bg-sky-50 text-sky-800 dark:border-sky-500/40 dark:bg-sky-950/60 dark:text-sky-300"
              aria-hidden="true"
            >
              <SlidersHorizontal className="h-4 w-4" />
            </span>
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
              TimeCoach AI
            </span>
          </button>

          {isMobileDrawer && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Menüyü kapat"
              className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:border-[#252d3d] dark:text-slate-300 dark:hover:bg-[#1a2230]"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="border-b border-slate-100 px-4 py-2.5 dark:border-[#141a24]">
          <div className="flex items-center justify-between gap-2 text-xs">
            <span className="truncate font-semibold text-slate-800 dark:text-slate-200">
              {userName}
            </span>
            <span className="shrink-0 font-semibold text-sky-800 dark:text-sky-300">
              {roleLabel}
            </span>
          </div>
          {authMode === 'supabase' && isOnline ? (
            <div
              role="status"
              aria-label="Bulut Senkronize"
              className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <Cloud className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Bulut Senkronize</span>
            </div>
          ) : (
            <div
              role="status"
              aria-label="Yerel Mod"
              className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-amber-800 dark:text-amber-300"
            >
              <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span>Yerel Mod</span>
            </div>
          )}
        </div>

        {/* Orta Kısım: Aktif Role Özel Sade Navigasyon */}
        <nav aria-label="Ana gezinme" className="space-y-1 px-3 py-4">
          {navItems.map((item) => {
            const active = currentScreen === item.id;
            const Icon = item.Icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => handleSelectScreen(item.id)}
                aria-current={active ? 'page' : undefined}
                className={`flex w-full items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-left text-sm transition-colors min-h-[42px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                  active
                    ? 'bg-sky-50 font-semibold text-sky-900 dark:bg-[#102538] dark:text-sky-200'
                    : 'font-medium text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#141a24] dark:hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 min-w-0">
                  <Icon
                    className={`h-4 w-4 shrink-0 ${
                      active
                        ? 'text-sky-800 dark:text-sky-300'
                        : 'text-slate-500 dark:text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                  <span className="truncate whitespace-nowrap">{item.label}</span>
                </span>
                {item.badgeText && (
                  <span className="font-mono-tabular shrink-0 text-xs font-semibold text-sky-800 dark:text-sky-300">
                    {item.badgeText}
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Alt Kısım: Görünüm & Erişilebilirlik, Profilim, Çıkış Yap */}
      <div className="space-y-1.5 border-t border-slate-200/90 p-3 dark:border-[#1a202c]">
        <ThemeA11yControls
          menuPlacement="up"
          fullWidth
          buttonLabel="Görünüm & Erişilebilirlik"
        />

        <button
          type="button"
          onClick={() => handleSelectScreen('profile')}
          aria-current={currentScreen === 'profile' ? 'page' : undefined}
          className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold transition-colors min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
            currentScreen === 'profile'
              ? 'bg-sky-50 text-sky-900 dark:bg-[#102538] dark:text-sky-200'
              : 'text-slate-700 hover:bg-slate-100 hover:text-slate-950 dark:text-slate-300 dark:hover:bg-[#141a24] dark:hover:text-white'
          }`}
        >
          <User className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Profilim</span>
        </button>

        {canInstallPwa && onInstallPwa && (
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onInstallPwa();
            }}
            className="flex w-full items-center gap-2.5 rounded-lg border border-sky-200 bg-sky-50 px-3 py-2 text-left text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-200 min-h-[40px]"
          >
            <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">Uygulamayı Yükle</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => {
            setMobileOpen(false);
            onLogout();
          }}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-700 hover:bg-red-50 dark:text-red-300 dark:hover:bg-red-950/35 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-500"
        >
          <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
          <span className="whitespace-nowrap">Çıkış Yap</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      {/* Masaüstü Sabit Sol Kenar Çubuğu */}
      <aside
        aria-label="Yan gezinme çubuğu"
        className="hidden md:flex md:w-64 md:shrink-0 md:flex-col md:sticky md:top-0 md:h-screen border-r border-slate-200/90 dark:border-[#1a202c] print:hidden"
      >
        {renderSidebarBody(false)}
      </aside>

      {/* Mobil Üst Şerit (< 768px) */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200/90 bg-white/95 px-4 backdrop-blur-md dark:border-[#1a202c] dark:bg-[#0a0d12]/95 md:hidden print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            aria-label="Gezinme menüsünü aç"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-lg border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-[#252d3d] dark:text-slate-200 dark:hover:bg-[#1a2230]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => handleSelectScreen(defaultScreen)}
            className="flex items-center gap-2 whitespace-nowrap min-w-0 min-h-[40px]"
          >
            <span className="font-display text-base font-bold tracking-tight text-slate-900 dark:text-white truncate">
              TimeCoach AI
            </span>
          </button>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          {authMode === 'supabase' && isOnline ? (
            <span
              role="status"
              aria-label="Bulut Senkronize"
              className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-300"
            >
              <Cloud className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">Bulut Senkronize</span>
            </span>
          ) : (
            <span
              role="status"
              aria-label="Yerel Mod"
              className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300"
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Yerel Mod</span>
            </span>
          )}
          <span className="font-semibold text-sky-800 dark:text-sky-300 whitespace-nowrap">
            {roleLabel}
          </span>
        </div>
      </header>

      {/* Mobil Açılır Kenar Çekmecesi */}
      {mobileOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Mobil gezinme menüsü"
          onClick={() => setMobileOpen(false)}
          className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-xs md:hidden"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="h-full w-72 max-w-[85vw] border-r border-slate-200 bg-white shadow-2xl dark:border-[#1a202c] dark:bg-[#0a0d12]"
          >
            {renderSidebarBody(true)}
          </div>
        </div>
      )}
    </>
  );
}
