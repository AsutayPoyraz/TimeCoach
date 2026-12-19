// src/hooks/useThemeA11y.tsx
// Uygulama genelinde (giriş öncesi ve giriş sonrası tüm ekranlarda) Koyu/Açık tema,
// arka plan ızgara saydamlığı (%0-%100) ve WCAG erişilebilirlik ayarlarını senkronize eden bağlam.

import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { ThemeMode } from '../types/timecoach';
import {
  clampBoxGlassPct,
  clampGridOpacityPct,
  computeBoxGlassStyle,
  computeGridAlpha,
  DEFAULT_BOX_GLASS_PCT,
  DEFAULT_GRID_OPACITY_PCT,
} from '../utils/visionPreview';

interface ThemeA11yContextValue {
  themeMode: ThemeMode;
  setThemeMode: (mode: ThemeMode) => void;
  isDark: boolean;
  isOled: boolean;
  setIsDark: (value: boolean | ((prev: boolean) => boolean)) => void;
  highContrast: boolean;
  setHighContrast: (value: boolean) => void;
  largeText: boolean;
  setLargeText: (value: boolean) => void;
  reduceMotion: boolean;
  setReduceMotion: (value: boolean) => void;
  gridOpacity: number;
  setGridOpacity: (value: number) => void;
  boxGlassOpacity: number;
  setBoxGlassOpacity: (value: number) => void;
  dyslexiaFont: boolean;
  setDyslexiaFont: (value: boolean) => void;
  wideReading: boolean;
  setWideReading: (value: boolean) => void;
  colorblindSafe: boolean;
  setColorblindSafe: (value: boolean) => void;
  uiDensity: 'sade' | 'detayli';
  setUiDensity: (mode: 'sade' | 'detayli') => void;
  hydrateUiDensity: (mode: 'sade' | 'detayli') => void;
  uiDensityChangeSeq: number;
}

const ThemeA11yContext = createContext<ThemeA11yContextValue | null>(null);

export function ThemeA11yProvider({ children }: { children: ReactNode }) {
  const [themeMode, setThemeModeState] = useState<ThemeMode>(() => {
    try {
      const savedMode = window.localStorage.getItem('timecoach_theme_mode');
      if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'oled') {
        return savedMode;
      }
      const savedDark = window.localStorage.getItem('timecoach_theme_dark');
      if (savedDark !== null) return savedDark === 'true' ? 'dark' : 'light';
    } catch {
      // yoksay
    }
    return 'dark';
  });

  const isDark = themeMode === 'dark' || themeMode === 'oled';
  const isOled = themeMode === 'oled';

  const setThemeMode = (mode: ThemeMode) => {
    setThemeModeState(mode);
  };

  const setIsDark = (value: boolean | ((prev: boolean) => boolean)) => {
    setThemeModeState((prev) => {
      const prevDark = prev === 'dark' || prev === 'oled';
      const nextDark = typeof value === 'function' ? value(prevDark) : value;
      if (!nextDark) return 'light';
      return prev === 'oled' ? 'oled' : 'dark';
    });
  };

  const [highContrast, setHighContrast] = useState(false);
  const [largeText, setLargeText] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const [dyslexiaFont, setDyslexiaFont] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('timecoach_a11y_dyslexia') === 'true';
    } catch {
      return false;
    }
  });
  const [wideReading, setWideReading] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('timecoach_a11y_wide_reading') === 'true';
    } catch {
      return false;
    }
  });
  const [colorblindSafe, setColorblindSafe] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('timecoach_a11y_colorblind') === 'true';
    } catch {
      return false;
    }
  });
  const [uiDensity, setUiDensityState] = useState<'sade' | 'detayli'>(() => {
    try {
      const saved = window.localStorage.getItem('timecoach_ui_density_v1');
      if (saved === 'sade' || saved === 'detayli') return saved;
    } catch {
      // yoksay
    }
    return 'detayli';
  });
  const [uiDensityChangeSeq, setUiDensityChangeSeq] = useState(0);

  const setUiDensity = (mode: 'sade' | 'detayli') => {
    setUiDensityChangeSeq((n) => n + 1);
    setUiDensityState(mode);
    try {
      window.localStorage.setItem('timecoach_ui_density_v1', mode);
    } catch {
      // yoksay
    }
  };

  const hydrateUiDensity = (mode: 'sade' | 'detayli') => {
    setUiDensityState(mode);
  };
  const [gridOpacity, setGridOpacity] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem('timecoach_grid_opacity');
      if (saved !== null) return clampGridOpacityPct(Number(saved));
    } catch {
      // yoksay
    }
    return DEFAULT_GRID_OPACITY_PCT;
  });
  const [boxGlassOpacity, setBoxGlassOpacity] = useState<number>(() => {
    try {
      const saved = window.localStorage.getItem('timecoach_box_glass_opacity');
      if (saved !== null) return clampBoxGlassPct(Number(saved));
    } catch {
      // yoksay
    }
    return DEFAULT_BOX_GLASS_PCT;
  });

  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = themeMode;
    root.classList.toggle('dark', isDark);
    root.classList.toggle('oled', isOled);
    root.classList.toggle('high-contrast', highContrast);
    root.classList.toggle('font-scale-lg', largeText);
    root.classList.toggle('reduce-motion', reduceMotion);
    root.classList.toggle('dyslexia-font', dyslexiaFont);
    root.classList.toggle('wide-reading', wideReading);
    root.classList.toggle('colorblind-safe', colorblindSafe);
    root.classList.toggle('ui-density-simple', uiDensity === 'sade');

    const { pct, darkAlpha, lightAlpha } = computeGridAlpha(gridOpacity);
    root.style.setProperty('--tc-grid-alpha-dark', String(isOled ? Math.min(0.02, darkAlpha) : darkAlpha));
    root.style.setProperty('--tc-grid-alpha-light', String(lightAlpha));
    root.style.setProperty('--tc-grid-pct', `${pct}%`);

    const boxGlass = computeBoxGlassStyle(boxGlassOpacity);
    root.style.setProperty('--tc-box-glass-pct', `${boxGlass.pct}%`);
    root.style.setProperty('--tc-box-alpha-dark', String(boxGlass.darkAlpha));
    root.style.setProperty('--tc-box-alpha-dark-inner', String(boxGlass.darkInnerAlpha));
    root.style.setProperty('--tc-box-alpha-dark-modal', String(boxGlass.darkModalAlpha));
    root.style.setProperty('--tc-box-alpha-light', String(boxGlass.lightAlpha));
    root.style.setProperty('--tc-box-alpha-light-inner', String(boxGlass.lightInnerAlpha));
    root.style.setProperty('--tc-box-alpha-light-modal', String(boxGlass.lightModalAlpha));
    root.style.setProperty('--tc-box-alpha-oled', String(boxGlass.oledAlpha));
    root.style.setProperty('--tc-box-alpha-oled-modal', String(boxGlass.oledModalAlpha));
    root.style.setProperty('--tc-box-blur', `${boxGlass.blurPx}px`);

    try {
      window.localStorage.setItem('timecoach_theme_mode', themeMode);
      window.localStorage.setItem('timecoach_theme_dark', String(isDark));
      window.localStorage.setItem('timecoach_grid_opacity', String(pct));
      window.localStorage.setItem('timecoach_box_glass_opacity', String(boxGlass.pct));
      window.localStorage.setItem('timecoach_a11y_dyslexia', String(dyslexiaFont));
      window.localStorage.setItem('timecoach_a11y_wide_reading', String(wideReading));
      window.localStorage.setItem('timecoach_a11y_colorblind', String(colorblindSafe));
      window.localStorage.setItem('timecoach_ui_density_v1', uiDensity);
    } catch {
      // yoksay
    }
  }, [
    themeMode,
    isDark,
    isOled,
    highContrast,
    largeText,
    reduceMotion,
    dyslexiaFont,
    wideReading,
    colorblindSafe,
    uiDensity,
    gridOpacity,
    boxGlassOpacity,
  ]);

  return (
    <ThemeA11yContext.Provider
      value={{
        themeMode,
        setThemeMode,
        isDark,
        isOled,
        setIsDark,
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
        hydrateUiDensity,
        uiDensityChangeSeq,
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
