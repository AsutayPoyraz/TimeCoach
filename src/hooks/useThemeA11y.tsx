// src/hooks/useThemeA11y.tsx
// Uygulama genelinde (giriş öncesi ve giriş sonrası tüm ekranlarda) Koyu/Açık tema,
// arka plan ızgara saydamlığı (%0-%100) ve WCAG erişilebilirlik ayarlarını senkronize eden bağlam.

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import {
  clampGridOpacityPct,
  computeGridAlpha,
  DEFAULT_GRID_OPACITY_PCT,
} from '../utils/visionPreview';

interface ThemeA11yContextValue {
  isDark: boolean;
  setIsDark: (value: boolean | ((prev: boolean) => boolean)) => void;
  highContrast: boolean;
  setHighContrast: (value: boolean) => void;
  largeText: boolean;
  setLargeText: (value: boolean) => void;
  reduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
  gridOpacity: number;
  setGridOpacity: (value: number) => void;
}

const ThemeA11yContext = createContext<ThemeA11yContextValue | null>(null);

export function ThemeA11yProvider({ children }: { children: ReactNode }) {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('timecoach_theme_dark');
      if (saved !== null) return saved === 'true';
    } catch {
      // yoksay
    }
    return true;
  });

  const [highContrast, setHighContrast] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [gridOpacity, setGridOpacity] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem('timecoach_grid_opacity');
      if (saved !== null) return clampGridOpacityPct(Number(saved));
    } catch {
      // yoksay
    }
    return DEFAULT_GRID_OPACITY_PCT;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle('dark', isDark);
    root.classList.toggle('high-contrast', highContrast);
    root.classList.toggle('font-scale-lg', largeText);
    root.classList.toggle('reduce-motion', reduceMotion);

    const { pct, darkAlpha, lightAlpha } = computeGridAlpha(gridOpacity);
    root.style.setProperty('--tc-grid-alpha-dark', String(darkAlpha));
    root.style.setProperty('--tc-grid-alpha-light', String(lightAlpha));
    root.style.setProperty('--tc-grid-pct', `${pct}%`);

    try {
      window.localStorage.setItem('timecoach_theme_dark', String(isDark));
      window.localStorage.setItem('timecoach_grid_opacity', String(pct));
    } catch {
      // yoksay
    }
  }, [isDark, highContrast, largeText, reduceMotion, gridOpacity]);

  return (
    <ThemeA11yContext.Provider
      value={{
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
      }}
    >
      {children}
    </ThemeA11yContext.Provider>
  );
}

export function useThemeA11y(): ThemeA11yContextValue {
  const ctx = useContext(ThemeA11yContext);
  if (!ctx) {
    throw new Error('useThemeA11y must be used within ThemeA11yProvider');
  }
  return ctx;
}
