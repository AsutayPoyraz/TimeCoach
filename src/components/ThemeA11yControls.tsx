// src/components/ThemeA11yControls.tsx
// Üst çubukta Açık/Koyu/OLED popover menüsü ve sol kenar çubuğunda satır içi (inline)
// genişleyen Görünüm & Erişilebilirlik akordeon paneli.

import { useEffect, useId, useRef, useState, type CSSProperties } from 'react';
import { Check, ChevronDown, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useThemeA11y } from '../hooks/useThemeA11y';
import {
  clampBoxGlassPct,
  clampGridOpacityPct,
  DEFAULT_BOX_GLASS_PCT,
} from '../utils/visionPreview';
import {
  GLASS_SPRING,
  GlassActionButton,
  GlassInteractiveButton,
  GlassSegmentedControl,
  useReducedMotionPref,
} from './GlassMotionControls';

interface ThemeA11yControlsProps {
  menuPlacement?: 'down' | 'up';
  fullWidth?: boolean;
  buttonLabel?: string;
  variant?: 'popover' | 'sidebar-inline';
  isOpen?: boolean;
  onOpenChange?: (open: boolean) => void;
}

function SidebarGlowCheckbox({
  checked,
  onChange,
  label,
  isDark,
  isOled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  isDark: boolean;
  isOled: boolean;
}) {
  return (
    <label className="group flex items-center justify-between gap-2 rounded-lg px-1.5 py-0.5 cursor-pointer text-[12px] transition-colors hover:bg-slate-200/60 dark:hover:bg-white/[0.04]">
      <span
        className={`font-medium transition-colors ${
          checked
            ? isDark
              ? 'text-white'
              : 'text-slate-950'
            : isDark
              ? 'text-slate-300 group-hover:text-white'
              : 'text-slate-700 group-hover:text-slate-950'
        }`}
      >
        {label}
      </span>
      <span className="relative inline-flex shrink-0 items-center justify-center">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="peer sr-only"
        />
        <span
          aria-hidden="true"
          className={`inline-flex h-[18px] w-[18px] items-center justify-center rounded-[5px] border transition-all peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-sky-400 ${
            checked
              ? isOled
                ? 'border-emerald-400 bg-emerald-500 text-slate-950 shadow-[0_0_10px_rgba(16,185,129,0.5)]'
                : 'border-sky-300/90 bg-sky-500 text-white shadow-[0_0_12px_rgba(56,189,248,0.55)]'
              : isDark
                ? 'border-slate-600/80 bg-slate-900/80 text-transparent group-hover:border-sky-400/50'
                : 'border-slate-300 bg-white text-transparent group-hover:border-sky-400'
          }`}
        >
          <Check className="h-3 w-3 stroke-[3]" aria-hidden="true" />
        </span>
      </span>
    </label>
  );
}

export function ThemeA11yControls({
  menuPlacement = 'down',
  fullWidth = false,
  buttonLabel = 'Görünüm Ayarları',
  variant = 'popover',
  isOpen,
  onOpenChange,
}: ThemeA11yControlsProps = {}) {
  const {
    themeMode,
    setThemeMode,
    isDark,
    highContrast,
    setHighContrast,
    largeText,
    setLargeText,
    reduceMotion,
    setReduceMotion,
    gridOpacity,
    setGridOpacity,
    boxGlassOpacity,
    setBoxGlassOpacity,
    dyslexiaFont,
    setDyslexiaFont,
    wideReading,
    setWideReading,
    colorblindSafe,
    setColorblindSafe,
    uiDensity,
    setUiDensity,
  } = useThemeA11y();

  const reduceMotionPref = useReducedMotionPref();
  const [internalOpen, setInternalOpen] = useState(false);
  const showViewMenu = isOpen !== undefined ? isOpen : internalOpen;
  const setShowViewMenu = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(showViewMenu) : next;
    if (isOpen === undefined) {
      setInternalOpen(resolved);
    }
    onOpenChange?.(resolved);
  };
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sliderId = useId();
  const boxSliderId = useId();
  const inlinePanelId = useId();
  const isOled = themeMode === 'oled';

  useEffect(() => {
    if (!showViewMenu || variant === 'sidebar-inline') return;
    const handlePointerDown = (e: PointerEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowViewMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowViewMenu(false);
      }
    };
    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showViewMenu, variant]);

  const headingText = isDark ? 'text-white' : 'text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  if (variant === 'sidebar-inline') {
    return (
      <div ref={containerRef} className="w-full">
        <GlassInteractiveButton
          onClick={() => setShowViewMenu((prev) => !prev)}
          aria-expanded={showViewMenu}
          aria-controls={inlinePanelId}
          aria-label={buttonLabel}
          contentClassName="relative z-20 flex w-full items-center justify-between gap-2"
          className={`flex w-full items-center rounded-xl px-3 py-2 text-left text-xs font-semibold min-h-[40px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-500 ${
            showViewMenu
              ? isOled
                ? 'border border-emerald-500/40 bg-emerald-950/35 text-emerald-200'
                : 'border border-sky-300/80 bg-sky-50 text-sky-900 dark:border-sky-400/35 dark:bg-[#0d243b]/80 dark:text-sky-100'
              : 'text-slate-700 hover:bg-slate-100/85 hover:text-slate-950 dark:text-slate-200 dark:hover:bg-white/[0.06] dark:hover:text-white'
          }`}
        >
          <span className="inline-flex items-center gap-2.5 min-w-0">
            <SlidersHorizontal
              className={`h-4 w-4 shrink-0 ${
                showViewMenu
                  ? isOled
                    ? 'text-emerald-400'
                    : 'text-sky-600 dark:text-sky-300'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
              aria-hidden="true"
            />
            <span className="truncate">{buttonLabel}</span>
          </span>
          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 transition-transform duration-200 ${
              showViewMenu ? 'rotate-180' : ''
            }`}
            aria-hidden="true"
          />
        </GlassInteractiveButton>

        <AnimatePresence initial={false}>
          {showViewMenu && (
            <motion.div
              id={inlinePanelId}
              role="region"
              aria-label="Görünüm ve Erişilebilirlik Ayarları"
              initial={reduceMotionPref ? false : { height: 0, opacity: 0 }}
              animate={{ height: 'auto', opacity: 1 }}
              exit={reduceMotionPref ? undefined : { height: 0, opacity: 0 }}
              transition={reduceMotionPref ? { duration: 0.01 } : GLASS_SPRING}
              className="overflow-hidden"
            >
              <div className="tc-sidebar-a11y-inset mt-1 rounded-xl p-1.5 space-y-1">
                {/* Tema Seçimi: Açık / Koyu / OLED */}
                <GlassSegmentedControl<'light' | 'dark' | 'oled'>
                  ariaLabel="Tema seçimi"
                  roleMode="group"
                  size="xs"
                  layout="inline"
                  value={themeMode}
                  onChange={setThemeMode}
                  className="!grid !grid-cols-3 !w-full"
                  options={[
                    {
                      id: 'light',
                      ariaLabel: 'Açık Mod',
                      label: (
                        <>
                          <Sun className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Açık</span>
                        </>
                      ),
                    },
                    {
                      id: 'dark',
                      ariaLabel: 'Koyu Mod',
                      label: (
                        <>
                          <Moon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>Koyu</span>
                        </>
                      ),
                    },
                    {
                      id: 'oled',
                      ariaLabel: 'OLED Gece Modu',
                      label: 'OLED',
                    },
                  ]}
                />

                {/* Arka Plan Kareleri: Aç/Kapa + İnce Slider */}
                <div className="space-y-1 pt-0.5">
                  <SidebarGlowCheckbox
                    label="Arka Plan Kareleri"
                    checked={gridOpacity > 0}
                    onChange={(checked) => setGridOpacity(checked ? (gridOpacity > 0 ? gridOpacity : 25) : 0)}
                    isDark={isDark}
                    isOled={isOled}
                  />
                  <div className="px-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <label htmlFor={sliderId} className={mutedText}>
                        Izgara yoğunluğu
                      </label>
                      <span
                        data-testid="grid-opacity-value"
                        className={`font-mono-tabular rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          isDark ? 'bg-sky-950/90 text-sky-200' : 'bg-sky-50 text-sky-900'
                        }`}
                      >
                        %{gridOpacity}
                      </span>
                    </div>
                    <input
                      id={sliderId}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={gridOpacity}
                      onChange={(e) => setGridOpacity(clampGridOpacityPct(Number(e.target.value)))}
                      aria-valuetext={`Yüzde ${gridOpacity}`}
                      style={{ '--tc-slider-pct': `${gridOpacity}%` } as CSSProperties}
                      className="tc-apple-slider w-full cursor-pointer !h-3"
                    />
                    <div className={`flex items-center justify-between text-[11px] font-medium ${mutedText}`}>
                      <GlassInteractiveButton
                        onClick={() => setGridOpacity(0)}
                        contentClassName="relative z-10 inline-flex items-center"
                        className="rounded-md min-h-[22px] px-1.5 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        %0
                      </GlassInteractiveButton>
                      <GlassInteractiveButton
                        onClick={() => setGridOpacity(50)}
                        contentClassName="relative z-10 inline-flex items-center"
                        className="rounded-md min-h-[22px] px-1.5 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        %50
                      </GlassInteractiveButton>
                      <GlassInteractiveButton
                        onClick={() => setGridOpacity(100)}
                        contentClassName="relative z-10 inline-flex items-center"
                        className="rounded-md min-h-[22px] px-1.5 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        %100
                      </GlassInteractiveButton>
                    </div>
                  </div>
                </div>

                {/* Kutu Saydamlığı (Cam -> Buğulu Cam): Aç/Kapa + İnce Slider */}
                <div className="space-y-1 border-t border-slate-200/70 pt-1 dark:border-sky-400/10">
                  <SidebarGlowCheckbox
                    label="Kutu Saydamlığı"
                    checked={boxGlassOpacity > 0}
                    onChange={(checked) =>
                      setBoxGlassOpacity(
                        checked ? (boxGlassOpacity > 0 ? boxGlassOpacity : DEFAULT_BOX_GLASS_PCT) : 0
                      )
                    }
                    isDark={isDark}
                    isOled={isOled}
                  />
                  <div className="px-1.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <label htmlFor={boxSliderId} className={mutedText}>
                        Buğulu cam düzeyi
                      </label>
                      <span
                        data-testid="box-glass-opacity-value"
                        className={`font-mono-tabular rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                          isDark ? 'bg-sky-950/90 text-sky-200' : 'bg-sky-50 text-sky-900'
                        }`}
                      >
                        %{boxGlassOpacity}
                      </span>
                    </div>
                    <input
                      id={boxSliderId}
                      type="range"
                      min={0}
                      max={100}
                      step={1}
                      value={boxGlassOpacity}
                      onChange={(e) => setBoxGlassOpacity(clampBoxGlassPct(Number(e.target.value)))}
                      aria-valuetext={`Yüzde ${boxGlassOpacity}`}
                      style={{ '--tc-slider-pct': `${boxGlassOpacity}%` } as CSSProperties}
                      className="tc-apple-slider w-full cursor-pointer !h-3"
                    />
                    <div className={`flex items-center justify-between text-[11px] font-medium ${mutedText}`}>
                      <GlassInteractiveButton
                        onClick={() => setBoxGlassOpacity(0)}
                        contentClassName="relative z-10 inline-flex items-center"
                        className="rounded-md min-h-[22px] px-1.5 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        %0
                      </GlassInteractiveButton>
                      <GlassInteractiveButton
                        onClick={() => setBoxGlassOpacity(50)}
                        contentClassName="relative z-10 inline-flex items-center"
                        className="rounded-md min-h-[22px] px-1.5 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        %50
                      </GlassInteractiveButton>
                      <GlassInteractiveButton
                        onClick={() => setBoxGlassOpacity(100)}
                        contentClassName="relative z-10 inline-flex items-center"
                        className="rounded-md min-h-[22px] px-1.5 hover:bg-sky-500/15 hover:text-sky-600 dark:hover:text-sky-300"
                      >
                        %100
                      </GlassInteractiveButton>
                    </div>
                  </div>
                </div>

                {/* Yüksek Kontrast, Hareketi Azalt & Metin Boyutu */}
                <div className="border-t border-slate-200/70 pt-1 space-y-0.5 dark:border-sky-400/10">
                  <SidebarGlowCheckbox
                    label="Yüksek Kontrast"
                    checked={highContrast}
                    onChange={setHighContrast}
                    isDark={isDark}
                    isOled={isOled}
                  />
                  <SidebarGlowCheckbox
                    label="Hareketi Azalt"
                    checked={reduceMotion}
                    onChange={setReduceMotion}
                    isDark={isDark}
                    isOled={isOled}
                  />
                  <SidebarGlowCheckbox
                    label="Disleksi Dostu Yazı"
                    checked={dyslexiaFont}
                    onChange={setDyslexiaFont}
                    isDark={isDark}
                    isOled={isOled}
                  />
                  <SidebarGlowCheckbox
                    label="Geniş Satır Aralığı"
                    checked={wideReading}
                    onChange={setWideReading}
                    isDark={isDark}
                    isOled={isOled}
                  />
                  <SidebarGlowCheckbox
                    label="Renk Körü Paleti"
                    checked={colorblindSafe}
                    onChange={setColorblindSafe}
                    isDark={isDark}
                    isOled={isOled}
                  />
                  <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5 text-[12px]">
                    <span className={`font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Metin Boyutu
                    </span>
                    <GlassSegmentedControl<'normal' | 'lg'>
                      ariaLabel="Metin boyutu"
                      roleMode="group"
                      size="xs"
                      value={largeText ? 'lg' : 'normal'}
                      onChange={(mode) => setLargeText(mode === 'lg')}
                      options={[
                        { id: 'normal', label: 'A' },
                        { id: 'lg', label: 'A+' },
                      ]}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2 px-1.5 pt-0.5 text-[12px]">
                    <span className={`font-medium ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                      Görünüm Profili
                    </span>
                    <GlassSegmentedControl<'sade' | 'detayli'>
                      ariaLabel="Görünüm profili"
                      roleMode="group"
                      size="xs"
                      value={uiDensity}
                      onChange={setUiDensity}
                      options={[
                        { id: 'sade', label: 'Sade' },
                        { id: 'detayli', label: 'Detaylı' },
                      ]}
                    />
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    );
  }

  const popoverPositionClass =
    menuPlacement === 'up'
      ? 'fixed left-3 right-3 bottom-20 md:absolute md:left-0 md:right-auto md:bottom-full md:top-auto md:mb-2 md:w-72'
      : 'fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-76';

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center ${fullWidth ? 'w-full' : 'shrink-0'}`}
    >
      <GlassActionButton
        variant={showViewMenu ? 'primary' : 'secondary'}
        size="md"
        fullWidth={fullWidth}
        onClick={() => setShowViewMenu((prev) => !prev)}
        aria-expanded={showViewMenu}
        aria-haspopup="dialog"
        aria-label={buttonLabel}
        className={fullWidth ? '!justify-between' : ''}
      >
        <span className="inline-flex items-center gap-2 min-w-0">
          <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className={fullWidth ? 'truncate' : 'hidden sm:inline'}>{buttonLabel}</span>
          {!fullWidth && <span className="sm:hidden">Görünüm</span>}
        </span>
        <ChevronDown
          className={`h-3.5 w-3.5 shrink-0 transition-transform ${
            showViewMenu ? 'rotate-180' : ''
          }`}
          aria-hidden="true"
        />
      </GlassActionButton>

      <AnimatePresence>
        {showViewMenu && (
          <motion.div
            role="dialog"
            aria-label="Görünüm ve Erişilebilirlik Ayarları"
            initial={reduceMotionPref ? false : { opacity: 0, y: menuPlacement === 'up' ? 8 : -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotionPref ? undefined : { opacity: 0, y: menuPlacement === 'up' ? 6 : -6, scale: 0.97 }}
            transition={GLASS_SPRING}
            className={`${popoverPositionClass} tc-glass-panel tc-opaque-popover !bg-white dark:!bg-[#0b111c] z-50 rounded-2xl p-4 shadow-2xl space-y-3.5`}
          >
            <div className="flex items-center justify-between border-b pb-2.5 border-slate-200 dark:border-slate-800">
              <p className={`text-xs font-semibold ${headingText}`}>Görünüm Ayarları</p>
              <span className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">WCAG AAA</span>
            </div>

            <div className="space-y-1.5">
              <p className={`text-[11px] font-semibold ${headingText}`}>Tema Modu</p>
              <GlassSegmentedControl<'light' | 'dark' | 'oled'>
                ariaLabel="Tema seçimi"
                roleMode="group"
                size="xs"
                layout="grid-3"
                value={themeMode}
                onChange={setThemeMode}
                options={[
                  {
                    id: 'light',
                    label: (
                      <>
                        <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Açık
                      </>
                    ),
                  },
                  {
                    id: 'dark',
                    label: (
                      <>
                        <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        Koyu
                      </>
                    ),
                  },
                  {
                    id: 'oled',
                    label: 'OLED Gece',
                  },
                ]}
              />
            </div>

            <div
              className={`rounded-xl border p-3 space-y-2 ${
                isDark
                  ? 'border-[#1f2633] bg-[#0a0d12]'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor={sliderId} className={`font-semibold ${headingText}`}>
                  Arka Plan Kareleri
                </label>
                <span
                  data-testid="grid-opacity-value"
                  className={`font-mono-tabular rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    isDark ? 'bg-sky-950 text-sky-200' : 'bg-sky-50 text-sky-900'
                  }`}
                >
                  %{gridOpacity}
                </span>
              </div>

              <input
                id={sliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={gridOpacity}
                onChange={(e) => setGridOpacity(clampGridOpacityPct(Number(e.target.value)))}
                aria-valuetext={`Yüzde ${gridOpacity}`}
                style={{ '--tc-slider-pct': `${gridOpacity}%` } as CSSProperties}
                className="tc-apple-slider w-full cursor-pointer"
              />

              <div className={`flex items-center justify-between text-[11px] font-medium ${mutedText}`}>
                <GlassInteractiveButton
                  onClick={() => setGridOpacity(0)}
                  contentClassName="relative z-10 inline-flex items-center"
                  className="rounded-lg min-h-[32px] px-2 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                >
                  %0 Gizli
                </GlassInteractiveButton>
                <GlassInteractiveButton
                  onClick={() => setGridOpacity(50)}
                  contentClassName="relative z-10 inline-flex items-center"
                  className="rounded-lg min-h-[32px] px-2 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                >
                  %50
                </GlassInteractiveButton>
                <GlassInteractiveButton
                  onClick={() => setGridOpacity(100)}
                  contentClassName="relative z-10 inline-flex items-center"
                  className="rounded-lg min-h-[32px] px-2 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                >
                  %100 Net
                </GlassInteractiveButton>
              </div>
            </div>

            <div
              className={`rounded-xl border p-3 space-y-2 ${
                isDark
                  ? 'border-[#1f2633] bg-[#0a0d12]'
                  : 'border-slate-200 bg-slate-50'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs">
                <label htmlFor={boxSliderId} className={`font-semibold ${headingText}`}>
                  Kutu Saydamlığı
                </label>
                <span
                  data-testid="box-glass-opacity-value"
                  className={`font-mono-tabular rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                    isDark ? 'bg-sky-950 text-sky-200' : 'bg-sky-50 text-sky-900'
                  }`}
                >
                  %{boxGlassOpacity}
                </span>
              </div>

              <input
                id={boxSliderId}
                type="range"
                min={0}
                max={100}
                step={1}
                value={boxGlassOpacity}
                onChange={(e) => setBoxGlassOpacity(clampBoxGlassPct(Number(e.target.value)))}
                aria-valuetext={`Yüzde ${boxGlassOpacity}`}
                style={{ '--tc-slider-pct': `${boxGlassOpacity}%` } as CSSProperties}
                className="tc-apple-slider w-full cursor-pointer"
              />

              <div className={`flex items-center justify-between text-[11px] font-medium ${mutedText}`}>
                <GlassInteractiveButton
                  onClick={() => setBoxGlassOpacity(0)}
                  contentClassName="relative z-10 inline-flex items-center"
                  className="rounded-lg min-h-[32px] px-2 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                >
                  %0 Opak
                </GlassInteractiveButton>
                <GlassInteractiveButton
                  onClick={() => setBoxGlassOpacity(50)}
                  contentClassName="relative z-10 inline-flex items-center"
                  className="rounded-lg min-h-[32px] px-2 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                >
                  %50 Buğulu
                </GlassInteractiveButton>
                <GlassInteractiveButton
                  onClick={() => setBoxGlassOpacity(100)}
                  contentClassName="relative z-10 inline-flex items-center"
                  className="rounded-lg min-h-[32px] px-2 hover:bg-sky-50 hover:text-sky-600 dark:hover:bg-sky-950/50 dark:hover:text-sky-300"
                >
                  %100 Cam
                </GlassInteractiveButton>
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
              <div>
                <p className={`font-semibold ${headingText}`}>Yüksek Kontrast</p>
                <p className={mutedText}>Keskin kenarlık ve netlik</p>
              </div>
              <input
                type="checkbox"
                checked={highContrast}
                onChange={(e) => setHighContrast(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <div className="flex items-center justify-between gap-3 text-xs">
              <div>
                <p className={`font-semibold ${headingText}`}>Metin Boyutu</p>
                <p className={mutedText}>Okuma ölçeğini büyüt</p>
              </div>
              <GlassSegmentedControl<'normal' | 'lg'>
                ariaLabel="Metin boyutu"
                roleMode="group"
                size="xs"
                value={largeText ? 'lg' : 'normal'}
                onChange={(mode) => setLargeText(mode === 'lg')}
                options={[
                  { id: 'normal', label: 'A' },
                  { id: 'lg', label: 'A+' },
                ]}
              />
            </div>

            <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
              <div>
                <p className={`font-semibold ${headingText}`}>Hareketi Azalt</p>
                <p className={mutedText}>Geçiş animasyonlarını kısalt</p>
              </div>
              <input
                type="checkbox"
                checked={reduceMotion}
                onChange={(e) => setReduceMotion(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
              <div>
                <p className={`font-semibold ${headingText}`}>Disleksi Dostu Yazı</p>
                <p className={mutedText}>Harf ve kelime aralığını açar</p>
              </div>
              <input
                type="checkbox"
                checked={dyslexiaFont}
                onChange={(e) => setDyslexiaFont(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
              <div>
                <p className={`font-semibold ${headingText}`}>Geniş Satır Aralığı</p>
                <p className={mutedText}>Uzun metinlerde satır takibini kolaylaştırır</p>
              </div>
              <input
                type="checkbox"
                checked={wideReading}
                onChange={(e) => setWideReading(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <label className="flex items-center justify-between gap-3 cursor-pointer text-xs">
              <div>
                <p className={`font-semibold ${headingText}`}>Renk Körü Güvenli Palet</p>
                <p className={mutedText}>Isı haritasında turuncu-mavi kontrast kullanır</p>
              </div>
              <input
                type="checkbox"
                checked={colorblindSafe}
                onChange={(e) => setColorblindSafe(e.target.checked)}
                className="h-4 w-4 accent-sky-500"
              />
            </label>

            <div className="flex items-center justify-between gap-3 text-xs">
              <div>
                <p className={`font-semibold ${headingText}`}>Görünüm Profili</p>
                <p className={mutedText}>Sade mod ikincil araç kartlarını gizler</p>
              </div>
              <GlassSegmentedControl<'sade' | 'detayli'>
                ariaLabel="Görünüm profili"
                roleMode="group"
                size="xs"
                value={uiDensity}
                onChange={setUiDensity}
                options={[
                  { id: 'sade', label: 'Sade' },
                  { id: 'detayli', label: 'Detaylı' },
                ]}
              />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
