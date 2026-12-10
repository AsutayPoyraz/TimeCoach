// src/components/ThemeA11yControls.tsx
// Üst çubukta paylaşılan Açık/Koyu Mod düğmesi ve tablet/masaüstü Aa erişilebilirlik + ızgara saydamlık açılır menüsü.

import { useEffect, useRef, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import { useThemeA11y } from '../hooks/useThemeA11y';
import { clampGridOpacityPct } from '../utils/visionPreview';

export function ThemeA11yControls() {
  const {
    isDark,
    setIsDark,
    highContrast,
    setHighContrast,
    largeText,
    setLargeText,
    reduceMotion,
    setReduceMotion,
    gridOpacity,
    setGridOpacity,
  } = useThemeA11y();

  const [showA11yMenu, setShowA11yMenu] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!showA11yMenu) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setShowA11yMenu(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setShowA11yMenu(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [showA11yMenu]);

  const headingText = isDark ? 'text-white' : 'text-slate-900';
  const mutedText = isDark ? 'text-slate-400' : 'text-slate-500';

  return (
    <div ref={containerRef} className="relative flex items-center gap-2 shrink-0">
      <button
        type="button"
        onClick={() => setIsDark((prev) => !prev)}
        aria-label={isDark ? 'Açık Moda Geç' : 'Koyu Moda Geç'}
        className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border px-2 py-1 text-[11px] sm:px-3 sm:py-2 sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[28px] sm:min-h-[38px] ${
          isDark
            ? 'border-[#252d3d] bg-[#11161f] text-slate-200 hover:border-slate-600'
            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        {isDark ? (
          <>
            <Sun className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-sky-400" aria-hidden="true" />
            Açık Mod
          </>
        ) : (
          <>
            <Moon className="h-3 w-3 sm:h-3.5 sm:w-3.5 text-slate-700" aria-hidden="true" />
            Koyu Mod
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => setShowA11yMenu((prev) => !prev)}
        aria-expanded={showA11yMenu}
        aria-label="Erişilebilirlik Ayarları"
        className={`hidden sm:inline-flex items-center justify-center rounded-lg border px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 min-h-[38px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
          showA11yMenu
            ? 'border-sky-800 bg-sky-800 text-white hover:bg-sky-900 active:bg-sky-950'
            : isDark
            ? 'border-[#252d3d] bg-[#11161f] text-slate-200 hover:border-slate-600'
            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        Aa
      </button>

      {showA11yMenu && (
        <div
          role="dialog"
          aria-label="Görsel Erişilebilirlik Ayarları"
          className={`hidden sm:block absolute right-0 top-12 z-40 w-72 rounded-2xl border p-4 shadow-2xl backdrop-blur-xl space-y-3.5 ${
            isDark
              ? 'border-[#252d3d] bg-[#11161f]/95'
              : 'border-slate-200/90 bg-white/95'
          }`}
        >
          <div className="flex items-center justify-between border-b pb-2.5 border-slate-200 dark:border-slate-800">
            <p className={`text-xs font-semibold ${headingText}`}>Görsel Erişilebilirlik</p>
            <span className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">WCAG AAA</span>
          </div>

          <div
            className={`rounded-xl border p-3 space-y-2 ${
              isDark
                ? 'border-[#1f2633] bg-[#0a0d12]/80'
                : 'border-slate-200 bg-slate-50/90'
            }`}
          >
            <div className="flex items-center justify-between gap-2 text-xs">
              <label htmlFor="grid-opacity-slider" className={`font-semibold ${headingText}`}>
                Arka Plan Kareleri
              </label>
              <span
                data-testid="grid-opacity-value"
                className={`font-mono-tabular rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${
                  isDark ? 'bg-sky-950/70 text-sky-200' : 'bg-sky-50 text-sky-900'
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
              aria-label="Arka Plan Kare Saydamlığı"
              aria-valuetext={`Yüzde ${gridOpacity}`}
              className="tc-apple-slider w-full cursor-pointer"
            />

            <div className={`flex items-center justify-between text-[10px] font-medium ${mutedText}`}>
              <button
                type="button"
                onClick={() => setGridOpacity(0)}
                className="hover:text-sky-400 transition-colors"
              >
                %0 Gizli
              </button>
              <button
                type="button"
                onClick={() => setGridOpacity(50)}
                className="hover:text-sky-400 transition-colors"
              >
                %50
              </button>
              <button
                type="button"
                onClick={() => setGridOpacity(100)}
                className="hover:text-sky-400 transition-colors"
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
