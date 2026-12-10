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
    <div ref={containerRef} className="relative flex items-center gap-1.5 sm:gap-2 shrink-0">
      <button
        type="button"
        onClick={() => setIsDark((prev) => !prev)}
        aria-label={isDark ? 'Açık Moda Geç' : 'Koyu Moda Geç'}
        className={`inline-flex items-center gap-1 sm:gap-1.5 rounded-lg border px-2.5 py-2 text-[11px] sm:px-3 sm:text-xs font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] ${
          isDark
            ? 'border-[#252d3d] bg-[#11161f] text-slate-200 hover:border-slate-600'
            : 'border-slate-300 bg-white text-slate-800 hover:bg-slate-50'
        }`}
      >
        {isDark ? (
          <>
            <Sun className="h-3.5 w-3.5 text-sky-400" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline">Açık Mod</span>
            <span className="xs:hidden sm:hidden">Açık</span>
          </>
        ) : (
          <>
            <Moon className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />
            <span className="hidden xs:inline sm:inline">Koyu Mod</span>
            <span className="xs:hidden sm:hidden">Koyu</span>
          </>
        )}
      </button>

      <button
        type="button"
        onClick={() => setShowA11yMenu((prev) => !prev)}
        aria-expanded={showA11yMenu}
        aria-label="Erişilebilirlik Ayarları"
        className={`inline-flex items-center justify-center rounded-lg border px-2.5 sm:px-3 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 min-h-[40px] min-w-[40px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-700 ${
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
          className={`fixed left-3 right-3 top-16 sm:absolute sm:left-auto sm:right-0 sm:top-12 sm:w-72 z-50 rounded-2xl border p-4 shadow-2xl space-y-3.5 ${
            isDark
              ? 'border-[#2d3748] bg-[#11161f] shadow-black/80'
              : 'border-slate-300 bg-white shadow-slate-900/20'
          }`}
        >
          <div className="flex items-center justify-between border-b pb-2.5 border-slate-200 dark:border-slate-800">
            <p className={`text-xs font-semibold ${headingText}`}>Görsel Erişilebilirlik</p>
            <span className="text-[11px] font-semibold text-sky-800 dark:text-sky-300">WCAG AAA</span>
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
              aria-label="Arka Plan Kare Saydamlığı"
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
