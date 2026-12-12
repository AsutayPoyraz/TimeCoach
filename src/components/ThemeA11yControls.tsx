// src/components/ThemeA11yControls.tsx
// Üst çubukta paylaşılan Açık/Koyu Mod düğmesi ve tablet/masaüstü Aa erişilebilirlik + ızgara saydamlık açılır menüsü.

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Moon, SlidersHorizontal, Sun } from 'lucide-react';
import { useThemeA11y } from '../hooks/useThemeA11y';
import { clampGridOpacityPct } from '../utils/visionPreview';

interface ThemeA11yControlsProps {
  menuPlacement?: 'down' | 'up';
  fullWidth?: boolean;
  buttonLabel?: string;
}

export function ThemeA11yControls({
  menuPlacement = 'down',
  fullWidth = false,
  buttonLabel = 'Görünüm Ayarları',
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
  } = useThemeA11y();

  const [showViewMenu, setShowViewMenu] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showViewMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowViewMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowViewMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showViewMenu]);

  const headingText = isDark ? 'text-white' : 'text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  const popoverPositionClass =
    menuPlacement === 'up'
      ? 'fixed left-3 right-3 bottom-20 md:absolute md:left-0 md:right-auto md:bottom-full md:top-auto md:mb-2 md:w-72'
      : 'fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-76';

  return (
    <div
      ref={containerRef}
      className={`relative flex items-center ${fullWidth ? 'w-full' : 'shrink-0'}`}
    >
      <button
        type="button"
        onClick={() => setShowViewMenu((prev) => !prev)}
        aria-expanded={showViewMenu}
        aria-haspopup="dialog"
        aria-label={buttonLabel}
        className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap min-h-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
          fullWidth ? 'w-full justify-between' : 'shrink-0'
        } ${
          showViewMenu
            ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
            : isDark
            ? 'border-[#252d3d] bg-[#11161f] text-slate-200 hover:border-slate-600 hover:bg-[#161c28]'
            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
        }`}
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
      </button>

      {showViewMenu && (
        <div
          role="dialog"
          aria-label="Görünüm ve Erişilebilirlik Ayarları"
          className={`${popoverPositionClass} z-50 rounded-2xl border p-4 shadow-2xl space-y-3.5 ${
            themeMode === 'oled'
              ? 'border-[#1f2937] bg-[#0a0a0a] shadow-black'
              : isDark
              ? 'border-[#2d3748] bg-[#11161f] shadow-black/80'
              : 'border-slate-300 bg-white shadow-slate-900/20'
          }`}
        >
          <div className="flex items-center justify-between border-b pb-2.5 border-slate-200 dark:border-slate-800">
            <p className={`text-xs font-semibold ${headingText}`}>Görünüm Ayarları</p>
            <span className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">WCAG AAA</span>
          </div>

          <div className="space-y-1.5">
            <p className={`text-[11px] font-semibold ${headingText}`}>Tema Modu</p>
            <div
              role="group"
              aria-label="Tema seçimi"
              className={`grid grid-cols-3 gap-1 rounded-xl border p-1 ${
                isDark ? 'border-[#1f2633] bg-[#000000]' : 'border-slate-200 bg-slate-100'
              }`}
            >
              <button
                type="button"
                aria-pressed={themeMode === 'light'}
                onClick={() => setThemeMode('light')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold min-h-[36px] transition-colors ${
                  themeMode === 'light'
                    ? 'bg-white text-sky-900 shadow-xs'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                <Sun className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Açık
              </button>
              <button
                type="button"
                aria-pressed={themeMode === 'dark'}
                onClick={() => setThemeMode('dark')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold min-h-[36px] transition-colors ${
                  themeMode === 'dark'
                    ? 'bg-[#102538] text-sky-300 shadow-xs'
                    : isDark
                    ? 'text-slate-300 hover:text-white'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                <Moon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                Koyu
              </button>
              <button
                type="button"
                aria-pressed={themeMode === 'oled'}
                onClick={() => setThemeMode('oled')}
                className={`inline-flex items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-semibold min-h-[36px] transition-colors ${
                  themeMode === 'oled'
                    ? 'bg-[#06281e] text-emerald-400 border border-emerald-500/40'
                    : isDark
                    ? 'text-slate-300 hover:text-emerald-300'
                    : 'text-slate-700 hover:text-slate-950'
                }`}
              >
                OLED Gece
              </button>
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
              <label htmlFor="grid-opacity-slider" className={`font-semibold ${headingText}`}>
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
              id="grid-opacity-slider"
              type="range"
              min={0}
              max={100}
              step={1}
              value={gridOpacity}
              onChange={(e) => setGridOpacity(clampGridOpacityPct(Number(e.target.value)))}
              aria-valuetext={`Yüzde ${gridOpacity}`}
              className="tc-apple-slider w-full cursor-pointer"
            />

            <div className={`flex items-center justify-between text-[11px] font-medium ${mutedText}`}>
              <button
                type="button"
                onClick={() => setGridOpacity(0)}
                className="min-h-[32px] px-1.5 hover:text-sky-500 transition-colors"
              >
                %0 Gizli
              </button>
              <button
                type="button"
                onClick={() => setGridOpacity(50)}
                className="min-h-[32px] px-1.5 hover:text-sky-500 transition-colors"
              >
                %50
              </button>
              <button
                type="button"
                onClick={() => setGridOpacity(100)}
                className="min-h-[32px] px-1.5 hover:text-sky-500 transition-colors"
              >
                %100 Net
              </button>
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
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setLargeText(false)}
                className={`rounded border px-2 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                  !largeText
                    ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900'
                    : isDark
                    ? 'border-slate-600 text-slate-300'
                    : 'border-slate-400 text-slate-800'
                }`}
              >
                A
              </button>
              <button
                type="button"
                onClick={() => setLargeText(true)}
                className={`rounded border px-2 py-1 text-xs font-semibold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
                  largeText
                    ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900'
                    : isDark
                    ? 'border-slate-600 text-slate-300'
                    : 'border-slate-400 text-slate-800'
                }`}
              >
                A+
              </button>
            </div>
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
        </div>
      )}
    </div>
  );
}
