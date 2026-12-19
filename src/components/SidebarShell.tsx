// src/components/SidebarShell.tsx
// Masaüstünde yuvarlatılmış yüzer cam kabuk (daraltılabilir) ve mobilde açılır çekmece,
// dikey Liquid Glass sürüklemeli navigasyon ve satır içi Görünüm & Erişilebilirlik paneli.

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  BarChart3,
  BellRing,
  BookCheck,
  Calendar,
  CalendarCheck2,
  CalendarPlus,
  Download,
  FileSignature,
  GraduationCap,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  Menu,
  MessageSquare,
  PanelLeftClose,
  PanelLeftOpen,
  Sparkles,
  Timer,
  User,
  Users,
  WifiOff,
  X,
} from 'lucide-react';
import { OfflineSyncStatusPill } from './ParentTeacherExpansionNextTools';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
} from 'motion/react';
import type { UserRole } from '../types/timecoach';
import {
  TOUCH_HOLD_DELAY_MS,
  hasExceededScrubDragThreshold,
  shouldCommitScrubNavigation,
  type ScrubSegmentRect,
} from '../utils/liquidGlassScrub';
import {
  getDefaultScreenForRole,
  getRoleLabel,
  type AppScreen,
} from '../utils/navigation';
import {
  computeVerticalNavLensGeometry,
  readSidebarCollapsed,
  writeSidebarCollapsed,
} from '../utils/sidebarUtils';
import {
  GLASS_SPRING,
  GlassInteractiveButton,
  useReducedMotionPref,
} from './GlassMotionControls';
import { BrandLogo } from './BrandLogo';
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
  onSmartPlanSuggest?: () => void;
  authMode?: 'loading' | 'unauthenticated' | 'supabase' | 'demo';
  focusRunning?: boolean;
  dueMistakesCount?: number;
  pendingApprovalsCount?: number;
  isOnline?: boolean;
  canInstallPwa?: boolean;
  isIosInstallable?: boolean;
  onInstallPwa?: () => void;
  headerRightSlot?: ReactNode;
}

const NAV_LENS_POS_SPRING = { stiffness: 520, damping: 34, mass: 0.62 };
const NAV_LENS_SCALE_SPRING = { stiffness: 420, damping: 24, mass: 0.55 };

export function SidebarShell({
  role,
  userName,
  currentScreen,
  onNavigate,
  onLogout,
  onSmartPlanSuggest,
  focusRunning = false,
  dueMistakesCount = 0,
  pendingApprovalsCount = 0,
  isOnline = true,
  canInstallPwa = false,
  isIosInstallable = false,
  onInstallPwa,
  headerRightSlot,
}: SidebarShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState<boolean>(() =>
    readSidebarCollapsed()
  );
  const [a11yExpanded, setA11yExpanded] = useState(false);
  const [isNavScrubbing, setIsNavScrubbing] = useState(false);
  const [scrubTarget, setScrubTarget] = useState<'desktop' | 'mobile' | null>(null);
  const [scrubHoverId, setScrubHoverId] = useState<AppScreen | null>(null);

  const reduceMotion = useReducedMotionPref();
  const desktopNavLayoutId = useId();
  const mobileNavLayoutId = useId();

  const desktopNavRef = useRef<HTMLElement | null>(null);
  const mobileNavRef = useRef<HTMLElement | null>(null);
  const backdropPointerDownTargetRef = useRef<EventTarget | null>(null);
  const suppressNavClickRef = useRef(false);
  const settleTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const suppressClearTimerRef = useRef<number | null>(null);
  const currentScreenRef = useRef(currentScreen);
  currentScreenRef.current = currentScreen;
  const onNavigateRef = useRef(onNavigate);
  onNavigateRef.current = onNavigate;
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  const gestureRef = useRef<{
    active: boolean;
    pointerId: number;
    isMobileDrawer: boolean;
    startX: number;
    startY: number;
    didDrag: boolean;
    didHold: boolean;
    lastY: number;
    lastTime: number;
    trackLeft: number;
    trackTop: number;
    trackWidth: number;
    trackHeight: number;
    segments: ScrubSegmentRect[];
    currentHoverId: AppScreen | null;
  } | null>(null);

  const lensX = useSpring(12, NAV_LENS_POS_SPRING);
  const lensY = useSpring(12, NAV_LENS_POS_SPRING);
  const lensW = useSpring(212, NAV_LENS_POS_SPRING);
  const lensH = useSpring(42, NAV_LENS_POS_SPRING);
  const lensScaleX = useSpring(1, NAV_LENS_SCALE_SPRING);
  const lensScaleY = useSpring(1, NAV_LENS_SCALE_SPRING);
  const glintX = useMotionValue(50);
  const glintY = useMotionValue(35);
  const causticGradient = useMotionTemplate`radial-gradient(120px circle at ${glintX}% ${glintY}%, rgba(255,255,255,0.62) 0%, rgba(186,230,253,0.28) 38%, rgba(56,189,248,0.06) 66%, transparent 84%)`;

  useEffect(() => {
    return () => {
      if (settleTimerRef.current !== null) {
        window.clearTimeout(settleTimerRef.current);
      }
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
      }
      if (suppressClearTimerRef.current !== null) {
        window.clearTimeout(suppressClearTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!mobileOpen) {
      if (gestureRef.current?.isMobileDrawer) {
        gestureRef.current = null;
      }
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      setIsNavScrubbing((prev) => (scrubTarget === 'mobile' ? false : prev));
      setScrubTarget((prev) => (prev === 'mobile' ? null : prev));
      setScrubHoverId((prev) => (scrubTarget === 'mobile' ? null : prev));
      return;
    }
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [mobileOpen, scrubTarget]);

  const toggleDesktopCollapsed = useCallback((nextCollapsed: boolean) => {
    setDesktopCollapsed(nextCollapsed);
    writeSidebarCollapsed(nextCollapsed);
  }, []);

  useEffect(() => {
    const handleShortcut = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== 'b') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      setDesktopCollapsed((prev) => {
        const next = !prev;
        writeSidebarCollapsed(next);
        return next;
      });
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  const roleLabel = getRoleLabel(role);
  const defaultScreen = getDefaultScreenForRole(role);

  const navItems: NavItemConfig[] =
    role === 'veli'
      ? [
          { id: 'parent_overview', label: 'Genel Bakış', Icon: LayoutDashboard },
          { id: 'parent_schedule', label: 'Program & Telafi', Icon: CalendarCheck2 },
          { id: 'parent_academic', label: 'Deneme & Müfredat', Icon: GraduationCap },
          {
            id: 'parent_approvals',
            label: 'Odak Onayları',
            badgeText: pendingApprovalsCount > 0 ? String(pendingApprovalsCount) : undefined,
            Icon: BellRing,
          },
          { id: 'parent_contract', label: 'Sözleşme & Ödül', Icon: FileSignature },
          { id: 'parent_announcements', label: 'Duyuru & Mesajlar', Icon: Megaphone },
        ]
      : role === 'ogretmen'
        ? [
            { id: 'teacher_classes', label: 'Sınıflar & Öğrenciler', Icon: Users },
            { id: 'teacher_assignments', label: 'Ödevler', Icon: BookCheck },
            { id: 'teacher_announcements', label: 'Duyuru & Blok Ata', Icon: CalendarPlus },
            { id: 'teacher_analytics', label: 'Analiz & Raporlar', Icon: BarChart3 },
            { id: 'teacher_intervention', label: 'Müdahale & Harita', Icon: Sparkles },
            { id: 'teacher_messages', label: 'Veli Mesajları', Icon: MessageSquare },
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

  const handleSelectScreen = (screen: AppScreen, e?: ReactMouseEvent<HTMLButtonElement>) => {
    if (suppressNavClickRef.current) {
      e?.preventDefault();
      e?.stopPropagation();
      suppressNavClickRef.current = false;
      return;
    }
    setMobileOpen(false);
    onNavigate(screen);
  };

  const measureNavSegments = useCallback((isMobileDrawer: boolean) => {
    const navEl = isMobileDrawer ? mobileNavRef.current : desktopNavRef.current;
    if (!navEl) return null;
    const trackRect = navEl.getBoundingClientRect();
    const buttons = navEl.querySelectorAll<HTMLElement>('[data-nav-id]');
    const segments: ScrubSegmentRect[] = [];
    buttons.forEach((btn) => {
      const id = btn.getAttribute('data-nav-id');
      if (!id) return;
      const r = btn.getBoundingClientRect();
      segments.push({
        id,
        left: r.left - trackRect.left,
        top: r.top - trackRect.top,
        width: r.width,
        height: r.height,
      });
    });
    return { navEl, trackRect, segments };
  }, []);

  const handleNavPointerDown = (
    e: ReactPointerEvent<HTMLElement>,
    isMobileDrawer: boolean
  ) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const measured = measureNavSegments(isMobileDrawer);
    if (!measured || measured.segments.length < 2) return;

    if (settleTimerRef.current !== null) {
      window.clearTimeout(settleTimerRef.current);
      settleTimerRef.current = null;
    }
    if (holdTimerRef.current !== null) {
      window.clearTimeout(holdTimerRef.current);
      holdTimerRef.current = null;
    }
    if (suppressClearTimerRef.current !== null) {
      window.clearTimeout(suppressClearTimerRef.current);
      suppressClearTimerRef.current = null;
    }
    suppressNavClickRef.current = false;

    const { navEl, trackRect, segments } = measured;
    const activeSeg =
      segments.find((s) => s.id === currentScreenRef.current) ?? segments[0];

    lensX.jump(activeSeg.left);
    lensY.jump(activeSeg.top);
    lensW.jump(activeSeg.width);
    lensH.jump(activeSeg.height);
    lensScaleX.jump(1);
    lensScaleY.jump(1);
    glintX.set(50);
    glintY.set(35);

    const targetSide: 'desktop' | 'mobile' = isMobileDrawer ? 'mobile' : 'desktop';

    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      isMobileDrawer,
      startX: e.clientX,
      startY: e.clientY,
      didDrag: false,
      didHold: false,
      lastY: e.clientY,
      lastTime: performance.now(),
      trackLeft: trackRect.left,
      trackTop: trackRect.top,
      trackWidth: trackRect.width,
      trackHeight: trackRect.height,
      segments,
      currentHoverId: (activeSeg.id as AppScreen) ?? currentScreenRef.current,
    };

    const updateLensForPointer = (clientX: number, clientY: number, velocityY: number) => {
      const g = gestureRef.current;
      if (!g) return;
      const geo = computeVerticalNavLensGeometry({
        pointer: {
          x: clientX - g.trackLeft,
          y: clientY - g.trackTop,
        },
        trackWidth: g.trackWidth,
        trackHeight: g.trackHeight,
        segments: g.segments,
        velocityY: reduceMotionRef.current ? 0 : velocityY,
        fallbackSegmentId: currentScreenRef.current,
      });

      if (!geo) return;

      if (reduceMotionRef.current) {
        lensX.jump(geo.x);
        lensY.jump(geo.y);
        lensW.jump(geo.width);
        lensH.jump(geo.height);
        lensScaleX.jump(1);
        lensScaleY.jump(1);
      } else {
        lensX.set(geo.x);
        lensY.set(geo.y);
        lensW.set(geo.width);
        lensH.set(geo.height);
        lensScaleX.set(geo.scaleX);
        lensScaleY.set(geo.scaleY);
        glintX.set(geo.glintPctX);
        glintY.set(geo.glintPctY);
      }

      if (geo.hoveredId && geo.hoveredId !== g.currentHoverId) {
        const nextScreen = geo.hoveredId as AppScreen;
        g.currentHoverId = nextScreen;
        setScrubHoverId(nextScreen);
      }
    };

    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      const g = gestureRef.current;
      if (!g || !g.active || g.didDrag) return;
      g.didHold = true;
      setScrubTarget(targetSide);
      setIsNavScrubbing(true);
      setScrubHoverId(g.currentHoverId);
      try {
        navEl.setPointerCapture(g.pointerId);
      } catch {
        // Sentetik olaylarda yoksay
      }
      updateLensForPointer(g.startX, g.startY, 0);
    }, TOUCH_HOLD_DELAY_MS);

    const handleWindowMove = (ev: PointerEvent) => {
      const g = gestureRef.current;
      if (!g || !g.active || ev.pointerId !== g.pointerId) return;

      if (!g.didDrag) {
        if (!hasExceededScrubDragThreshold(ev.clientX - g.startX, ev.clientY - g.startY)) return;
        if (holdTimerRef.current !== null) {
          window.clearTimeout(holdTimerRef.current);
          holdTimerRef.current = null;
        }
        g.didDrag = true;
        setScrubTarget(targetSide);
        setIsNavScrubbing(true);
        setScrubHoverId(g.currentHoverId);
        try {
          navEl.setPointerCapture(ev.pointerId);
        } catch {
          // Sentetik olaylarda yoksay
        }
      }

      const now = performance.now();
      const dt = Math.max(8, now - g.lastTime);
      const velocityY = ((ev.clientY - g.lastY) / dt) * 1000;
      g.lastY = ev.clientY;
      g.lastTime = now;

      updateLensForPointer(ev.clientX, ev.clientY, velocityY);
    };

    const cleanupListeners = () => {
      if (holdTimerRef.current !== null) {
        window.clearTimeout(holdTimerRef.current);
        holdTimerRef.current = null;
      }
      window.removeEventListener('pointermove', handleWindowMove);
      window.removeEventListener('pointerup', handleWindowEnd);
      window.removeEventListener('pointercancel', handleWindowEnd);
    };

    const handleWindowEnd = (ev: PointerEvent) => {
      const g = gestureRef.current;
      if (!g || ev.pointerId !== g.pointerId) return;
      cleanupListeners();

      try {
        if (navEl.hasPointerCapture(ev.pointerId)) {
          navEl.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // yoksay
      }

      const wasHeldOrDragged = g.didDrag || g.didHold;
      const wasMobile = g.isMobileDrawer;
      const targetId = g.currentHoverId ?? currentScreenRef.current;
      const finalSeg =
        g.segments.find((s) => s.id === targetId) ?? g.segments[0];
      const willNavigate = shouldCommitScrubNavigation({
        didDrag: g.didDrag,
        didHold: g.didHold,
        targetId,
        currentId: currentScreenRef.current,
      });
      gestureRef.current = null;

      if (wasHeldOrDragged) {
        suppressNavClickRef.current = true;
        suppressClearTimerRef.current = window.setTimeout(() => {
          suppressNavClickRef.current = false;
          suppressClearTimerRef.current = null;
        }, 140);

        if (willNavigate) {
          onNavigateRef.current(targetId);
        }

        if (reduceMotionRef.current) {
          lensX.jump(finalSeg.left);
          lensY.jump(finalSeg.top);
          lensW.jump(finalSeg.width);
          lensH.jump(finalSeg.height);
          lensScaleX.jump(1);
          lensScaleY.jump(1);
          setIsNavScrubbing(false);
          setScrubTarget(null);
          setScrubHoverId(null);
          if (wasMobile && willNavigate) {
            setMobileOpen(false);
          }
        } else {
          lensX.set(finalSeg.left);
          lensY.set(finalSeg.top);
          lensW.set(finalSeg.width);
          lensH.set(finalSeg.height);
          lensScaleX.set(1);
          lensScaleY.set(1);
          glintX.set(50);
          glintY.set(22);

          settleTimerRef.current = window.setTimeout(() => {
            setIsNavScrubbing(false);
            setScrubTarget(null);
            setScrubHoverId(null);
            settleTimerRef.current = null;
            if (wasMobile && willNavigate) {
              setMobileOpen(false);
            }
          }, 180);
        }
      } else {
        setIsNavScrubbing(false);
        setScrubTarget(null);
        setScrubHoverId(null);
      }
    };

    window.addEventListener('pointermove', handleWindowMove, { passive: true });
    window.addEventListener('pointerup', handleWindowEnd);
    window.addEventListener('pointercancel', handleWindowEnd);
  };

  const renderSidebarBody = (isMobileDrawer: boolean) => {
    const navLayoutId = `tc-sidebar-pill-${isMobileDrawer ? mobileNavLayoutId : desktopNavLayoutId}`;
    const scrubActiveHere =
      isNavScrubbing && scrubTarget === (isMobileDrawer ? 'mobile' : 'desktop');

    return (
      <div className="tc-sidebar-shell flex h-full w-full flex-col rounded-2xl overflow-hidden">
        {/* Üst Kısım: Marka + Daraltma Düğmesi, Kullanıcı/Rol & Durum */}
        <div className="shrink-0">
          <div className="flex items-center justify-between gap-2 border-b border-slate-200/80 px-3.5 py-3 dark:border-sky-400/12">
            <GlassInteractiveButton
              onClick={() => handleSelectScreen(defaultScreen)}
              contentClassName="relative z-10 flex items-center"
              className="rounded-xl px-1 py-1 text-left min-w-0 min-h-[38px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
            >
              <BrandLogo variant="full" size="md" />
            </GlassInteractiveButton>

            {isMobileDrawer ? (
              <GlassInteractiveButton
                onClick={() => setMobileOpen(false)}
                aria-label="Menüyü kapat"
                contentClassName="relative z-10 inline-flex items-center justify-center"
                className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-slate-200/90 text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:border-sky-400/15 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-sky-500/15 dark:hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </GlassInteractiveButton>
            ) : (
              <GlassInteractiveButton
                onClick={() => toggleDesktopCollapsed(true)}
                aria-label="Kenar çubuğunu gizle"
                aria-expanded={!desktopCollapsed}
                title="Kenar çubuğunu gizle (Ctrl+B)"
                contentClassName="relative z-10 inline-flex items-center justify-center"
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-slate-200/90 text-slate-600 hover:bg-slate-100 hover:text-slate-950 dark:border-sky-400/15 dark:bg-white/[0.03] dark:text-slate-300 dark:hover:bg-sky-500/15 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                <PanelLeftClose className="h-4 w-4" aria-hidden="true" />
              </GlassInteractiveButton>
            )}
          </div>

          <div className="flex items-center justify-between gap-2 border-b border-slate-200/70 px-4 py-2.5 dark:border-sky-400/10">
            <div className="min-w-0">
              <p className="truncate text-xs font-semibold text-slate-900 dark:text-white">
                {userName}
              </p>
              <p className="text-[11px] font-semibold text-sky-700 dark:text-sky-300">
                {roleLabel}
              </p>
            </div>
            {!isOnline ? (
              <div
                role="status"
                aria-label="Çevrimdışı"
                className="inline-flex shrink-0 items-center gap-1 rounded-md border border-amber-300/70 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-900 dark:border-amber-500/35 dark:bg-amber-950/40 dark:text-amber-200"
              >
                <WifiOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Çevrimdışı</span>
              </div>
            ) : null}
          </div>
        </div>

        {/* Orta & Alt Kaydırılabilir Gövde (kısa ekranlarda taşma/kesilme olmaz) */}
        <div className="flex flex-1 min-h-0 flex-col justify-between overflow-y-auto">
          <nav
            ref={isMobileDrawer ? mobileNavRef : desktopNavRef}
            onPointerDown={(e) => handleNavPointerDown(e, isMobileDrawer)}
            onContextMenu={(e) => e.preventDefault()}
            data-nav-scrubbing={scrubActiveHere ? 'true' : 'false'}
            aria-label="Ana gezinme"
            className="relative space-y-0.5 px-3 py-2 touch-none select-none [-webkit-touch-callout:none]"
          >
            {scrubActiveHere && (
              <motion.span
                aria-hidden="true"
                style={{
                  left: 0,
                  top: 0,
                  x: lensX,
                  y: lensY,
                  width: lensW,
                  height: lensH,
                  scaleX: lensScaleX,
                  scaleY: lensScaleY,
                  transformOrigin: 'center center',
                }}
                className="tc-glass-liquid-lens pointer-events-none absolute overflow-hidden rounded-xl z-10"
              >
                {!reduceMotion && (
                  <motion.span
                    style={{ background: causticGradient }}
                    className="pointer-events-none absolute inset-0 rounded-xl"
                  />
                )}
                <span className="pointer-events-none absolute inset-x-2 top-[1px] h-[42%] rounded-full bg-gradient-to-b from-white/50 via-white/10 to-transparent" />
              </motion.span>
            )}

            {navItems.map((item) => {
              const active = currentScreen === item.id;
              const highlighted = scrubActiveHere ? scrubHoverId === item.id : active;
              const Icon = item.Icon;
              return (
                <GlassInteractiveButton
                  key={item.id}
                  data-nav-id={item.id}
                  isActive={!scrubActiveHere && active}
                  activeLayoutId={navLayoutId}
                  activePillClassName="tc-glass-active-pill"
                  tapScale={scrubActiveHere ? 1 : 0.968}
                  hoverY={scrubActiveHere ? 0 : -0.5}
                  onClick={(e) => handleSelectScreen(item.id, e)}
                  aria-current={active ? 'page' : undefined}
                  contentClassName="relative z-20 flex w-full items-center justify-between gap-2"
                  className={`z-20 flex w-full items-center rounded-xl px-2.5 py-1.5 text-left text-[12.5px] min-h-[36px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                    highlighted
                      ? 'font-semibold text-white'
                      : 'font-medium text-slate-700 hover:bg-slate-100/85 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/[0.05] dark:hover:text-white'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`h-4 w-4 shrink-0 transition-colors ${
                        highlighted
                          ? 'text-white dark:text-sky-200'
                          : 'text-slate-500 dark:text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                    <span className="truncate whitespace-nowrap">{item.label}</span>
                  </span>
                  {item.badgeText && (
                    <span
                      className={`font-mono-tabular shrink-0 rounded-full px-1.5 py-0.5 text-[11px] font-semibold ${
                        highlighted
                          ? 'bg-white/20 text-white'
                          : 'bg-sky-50 text-sky-800 dark:bg-sky-500/15 dark:text-sky-300'
                      }`}
                    >
                      {item.badgeText}
                    </span>
                  )}
                </GlassInteractiveButton>
              );
            })}
          </nav>

          {/* Alt Kısım: AI Akıllı Plan Öner, Satır İçi Görünüm & Erişilebilirlik, Profilim, Çıkış Yap */}
          <div className="mt-auto space-y-1 px-3 pb-2.5 pt-1.5">
            {role === 'ogrenci' && onSmartPlanSuggest && (
              <div className="pb-1">
                <GlassInteractiveButton
                  sheen
                  onClick={() => {
                    setMobileOpen(false);
                    onSmartPlanSuggest();
                  }}
                  contentClassName="relative z-20 flex w-full items-center gap-2.5"
                  className="tc-sidebar-ai-cta flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold min-h-[38px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400"
                >
                  <Sparkles className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate whitespace-nowrap">AI Akıllı Plan Öner</span>
                </GlassInteractiveButton>
              </div>
            )}

            <div className="space-y-1 border-t border-slate-200/80 pt-2 dark:border-sky-400/12">
              <ThemeA11yControls
                variant="sidebar-inline"
                fullWidth
                buttonLabel="Görünüm & Erişilebilirlik"
                isOpen={a11yExpanded}
                onOpenChange={setA11yExpanded}
              />

              <GlassInteractiveButton
                isActive={!scrubActiveHere && currentScreen === 'profile'}
                activeLayoutId={navLayoutId}
                activePillClassName="tc-glass-active-pill"
                onClick={(e) => handleSelectScreen('profile', e)}
                aria-current={currentScreen === 'profile' ? 'page' : undefined}
                contentClassName="relative z-20 flex w-full items-center gap-2.5"
                className={`z-20 flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
                  currentScreen === 'profile'
                    ? 'text-white'
                    : 'text-slate-700 hover:bg-slate-100/85 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/[0.06] dark:hover:text-white'
                }`}
              >
                <User
                  className={`h-4 w-4 shrink-0 ${
                    currentScreen === 'profile'
                      ? 'text-white dark:text-sky-200'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                  aria-hidden="true"
                />
                <span className="whitespace-nowrap">Profilim</span>
              </GlassInteractiveButton>

              {canInstallPwa && onInstallPwa ? (
                <GlassInteractiveButton
                  sheen
                  data-testid="pwa-install-btn"
                  onClick={() => {
                    setMobileOpen(false);
                    onInstallPwa();
                  }}
                  contentClassName="relative z-20 flex w-full items-center gap-2.5"
                  className="flex w-full items-center rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-left text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-200 min-h-[40px]"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">Uygulamayı Yükle</span>
                </GlassInteractiveButton>
              ) : isIosInstallable ? (
                <GlassInteractiveButton
                  data-testid="pwa-ios-install-btn"
                  onClick={() => {
                    setMobileOpen(false);
                    setIosGuideOpen(true);
                  }}
                  contentClassName="relative z-20 flex w-full items-center gap-2.5"
                  className="flex w-full items-center rounded-xl border border-sky-200 bg-sky-50 px-3 py-2 text-left text-xs font-semibold text-sky-900 hover:bg-sky-100 dark:border-sky-500/35 dark:bg-[#102538] dark:text-sky-200 min-h-[40px]"
                >
                  <Download className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="whitespace-nowrap">Ana Ekrana Ekle (iOS)</span>
                </GlassInteractiveButton>
              ) : null}

              <GlassInteractiveButton
                onClick={() => {
                  setMobileOpen(false);
                  onLogout();
                }}
                contentClassName="relative z-20 flex w-full items-center gap-2.5"
                className="flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/35 min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                <LogOut className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="whitespace-nowrap">Çıkış Yap</span>
              </GlassInteractiveButton>
            </div>
          </div>
        </div>
      </div>
    );
  };

  return (
    <>
      {/* Masaüstü Yüzer Cam Sol Kenar Çubuğu (Daraltılabilir) */}
      <div className="hidden md:flex md:sticky md:top-0 md:h-screen md:shrink-0 print:hidden">
        <AnimatePresence initial={false} mode="popLayout">
          {desktopCollapsed ? (
            <motion.div
              key="desktop-sidebar-collapsed"
              initial={reduceMotion ? false : { opacity: 0, width: 0, scale: 0.92 }}
              animate={{ opacity: 1, width: 58, scale: 1 }}
              exit={reduceMotion ? undefined : { opacity: 0, width: 0, scale: 0.92 }}
              transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
              className="flex h-screen items-start pt-3 pl-3 overflow-hidden"
            >
              <GlassInteractiveButton
                onClick={() => toggleDesktopCollapsed(false)}
                aria-label="Kenar çubuğunu aç"
                aria-expanded={!desktopCollapsed}
                title="Kenar çubuğunu aç (Ctrl+B)"
                contentClassName="relative z-10 inline-flex items-center justify-center"
                className="tc-sidebar-shell inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-sky-700 hover:text-sky-900 dark:text-sky-300 dark:hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500"
              >
                <PanelLeftOpen className="h-4 w-4" aria-hidden="true" />
              </GlassInteractiveButton>
            </motion.div>
          ) : (
            <motion.aside
              key="desktop-sidebar-expanded"
              aria-label="Yan gezinme çubuğu"
              initial={reduceMotion ? false : { opacity: 0, width: 0, x: -16 }}
              animate={{ opacity: 1, width: 294, x: 0 }}
              exit={reduceMotion ? undefined : { opacity: 0, width: 0, x: -16 }}
              transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
              className="flex h-screen shrink-0 p-3 overflow-hidden"
            >
              {renderSidebarBody(false)}
            </motion.aside>
          )}
        </AnimatePresence>
      </div>

      {/* Mobil Üst Şerit (< 768px) */}
      <header className="tc-glass-header sticky top-0 z-30 flex h-14 items-center justify-between gap-3 px-4 md:hidden print:hidden">
        <div className="flex items-center gap-2.5 min-w-0">
          <GlassInteractiveButton
            aria-label="Gezinme menüsünü aç"
            aria-expanded={mobileOpen}
            onClick={() => setMobileOpen(true)}
            contentClassName="relative z-10 inline-flex items-center justify-center"
            className="inline-flex min-h-[40px] min-w-[40px] items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-100 dark:border-[#252d3d] dark:text-slate-200 dark:hover:bg-[#1a2230]"
          >
            <Menu className="h-5 w-5" aria-hidden="true" />
          </GlassInteractiveButton>
          <GlassInteractiveButton
            onClick={() => handleSelectScreen(defaultScreen)}
            contentClassName="relative z-10 flex items-center min-w-0"
            className="rounded-xl px-1 py-1 whitespace-nowrap min-w-0 min-h-[40px]"
          >
            <BrandLogo variant="responsive" size="sm" />
          </GlassInteractiveButton>
        </div>

        <div className="flex items-center gap-2 shrink-0 text-xs">
          {!isOnline ? (
            <span
              role="status"
              aria-label="Çevrimdışı"
              className="inline-flex items-center gap-1 font-semibold text-amber-800 dark:text-amber-300"
            >
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Çevrimdışı</span>
            </span>
          ) : null}
          {headerRightSlot}
          <span className="font-semibold text-sky-800 dark:text-sky-300 whitespace-nowrap">
            {roleLabel}
          </span>
        </div>
      </header>

      {/* Mobil Açılır Kenar Çekmecesi */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Mobil gezinme menüsü"
            initial={reduceMotion ? false : { opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={reduceMotion ? undefined : { opacity: 0 }}
            transition={{ duration: 0.2 }}
            onPointerDown={(e) => {
              backdropPointerDownTargetRef.current = e.target;
            }}
            onClick={(e) => {
              if (
                e.target === e.currentTarget &&
                backdropPointerDownTargetRef.current === e.currentTarget &&
                !suppressNavClickRef.current
              ) {
                setMobileOpen(false);
              }
              backdropPointerDownTargetRef.current = null;
            }}
            className="fixed inset-0 z-50 flex bg-black/60 p-2.5 backdrop-blur-xs md:hidden"
          >
            <motion.div
              initial={reduceMotion ? false : { x: '-100%' }}
              animate={{ x: 0 }}
              exit={reduceMotion ? undefined : { x: '-100%' }}
              transition={GLASS_SPRING}
              onClick={(e) => e.stopPropagation()}
              className="h-full w-72 max-w-[85vw]"
            >
              {renderSidebarBody(true)}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
      <OfflineSyncStatusPill />

      {iosGuideOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="ios-pwa-install-title"
          onClick={() => setIosGuideOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-sm rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl dark:border-slate-700 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 id="ios-pwa-install-title" className="font-display text-base font-bold text-slate-900 dark:text-white">
                iPhone / iPad Ana Ekrana Ekle
              </h3>
              <button
                type="button"
                aria-label="Kapat"
                onClick={() => setIosGuideOpen(false)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ol className="mt-3 space-y-2 text-xs text-slate-600 dark:text-slate-300 list-decimal list-inside">
              <li>Safari alt çubuğundaki <strong>Paylaş</strong> simgesine dokunun.</li>
              <li>Aşağı kaydırıp <strong>Ana Ekrana Ekle</strong> seçeneğini seçin.</li>
              <li>Sağ üstteki <strong>Ekle</strong> butonuna dokunun; TimeCoach artık çevrimdışı da uygulama gibi açılır.</li>
            </ol>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="mt-4 w-full rounded-xl bg-sky-600 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              Anladım
            </button>
          </div>
        </div>
      )}
    </>
  );
}
