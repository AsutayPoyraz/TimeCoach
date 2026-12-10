// src/utils/a11yContrast.ts
// WCAG 2.1 AAA (>= 7:1) kontrast oranı hesaplayıcı ve TimeCoach AI etkileşimli düğme renk çiftleri.

function srgbChannelToLinear(channel255: number): number {
  const c = channel255 / 255;
  return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

export function parseHexRgb(hex: string): [number, number, number] {
  const clean = hex.trim().replace(/^#/, '');
  const full =
    clean.length === 3
      ? clean
          .split('')
          .map((ch) => ch + ch)
          .join('')
      : clean;
  if (!/^[0-9a-fA-F]{6}$/.test(full)) {
    throw new Error(`Geçersiz hex renk: ${hex}`);
  }
  const r = parseInt(full.slice(0, 2), 16);
  const g = parseInt(full.slice(2, 4), 16);
  const b = parseInt(full.slice(4, 6), 16);
  return [r, g, b];
}

export function relativeLuminance(hex: string): number {
  const [r, g, b] = parseHexRgb(hex);
  return (
    0.2126 * srgbChannelToLinear(r) +
    0.7152 * srgbChannelToLinear(g) +
    0.0722 * srgbChannelToLinear(b)
  );
}

export function contrastRatio(foregroundHex: string, backgroundHex: string): number {
  const l1 = relativeLuminance(foregroundHex);
  const l2 = relativeLuminance(backgroundHex);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return Number(((lighter + 0.05) / (darker + 0.05)).toFixed(2));
}

/**
 * Uygulama genelindeki etkileşimli buton renk çiftleri (varsayılan, hover, aktif, odaklanmış).
 * Tüm çiftler minimum 7.0:1 (WCAG AAA) kontrast oranını garanti eder.
 */
export const WCAG_AAA_BUTTON_PALETTES = {
  primaryCobaltLightAndDark: {
    default: { fg: '#FFFFFF', bg: '#075985' }, // sky-800 (~7.56:1)
    hover: { fg: '#FFFFFF', bg: '#0C4A6E' }, // sky-900 (~9.34:1)
    active: { fg: '#FFFFFF', bg: '#082F49' }, // sky-950 (~14.1:1)
    focus: { fg: '#FFFFFF', bg: '#075985' },
  },
  deepCobaltNavy: {
    default: { fg: '#FFFFFF', bg: '#1E3A8A' }, // kobalt (~10.36:1)
    hover: { fg: '#FFFFFF', bg: '#1E40AF' }, // blue-800 (~8.72:1)
    active: { fg: '#FFFFFF', bg: '#0F172A' }, // slate-900 (~17.85:1)
    focus: { fg: '#FFFFFF', bg: '#1E3A8A' },
  },
  formToggleOpenLight: {
    default: { fg: '#FFFFFF', bg: '#0F172A' }, // slate-900 (~17.85:1)
    hover: { fg: '#FFFFFF', bg: '#1E293B' }, // slate-800 (~14.6:1)
    active: { fg: '#FFFFFF', bg: '#020617' }, // slate-950 (~19.9:1)
    focus: { fg: '#FFFFFF', bg: '#0F172A' },
  },
  formToggleOpenDark: {
    default: { fg: '#020617', bg: '#38BDF8' }, // sky-400 on slate-950 (~9.87:1)
    hover: { fg: '#020617', bg: '#7DD3FC' }, // sky-300 (~12.4:1)
    active: { fg: '#020617', bg: '#BAE6FD' }, // sky-200 (~15.2:1)
    focus: { fg: '#020617', bg: '#38BDF8' },
  },
  emeraldAction: {
    default: { fg: '#FFFFFF', bg: '#065F46' }, // emerald-800 (~7.69:1)
    hover: { fg: '#FFFFFF', bg: '#064E3B' }, // emerald-900 (~9.81:1)
    active: { fg: '#FFFFFF', bg: '#022C22' }, // emerald-950 (~15.1:1)
    focus: { fg: '#FFFFFF', bg: '#065F46' },
  },
  dangerAction: {
    default: { fg: '#FFFFFF', bg: '#991B1B' }, // red-800 (~8.31:1)
    hover: { fg: '#FFFFFF', bg: '#7F1D1D' }, // red-900 (~10.74:1)
    active: { fg: '#FFFFFF', bg: '#450A0A' }, // red-950 (~16.4:1)
    focus: { fg: '#FFFFFF', bg: '#991B1B' },
  },
  secondaryOutlineLight: {
    default: { fg: '#0F172A', bg: '#FFFFFF' }, // slate-900 on white (~17.85:1)
    hover: { fg: '#020617', bg: '#F1F5F9' }, // slate-950 on slate-100 (~18.3:1)
    active: { fg: '#020617', bg: '#E2E8F0' }, // slate-200 (~16.2:1)
    focus: { fg: '#0F172A', bg: '#FFFFFF' },
  },
  secondaryOutlineDark: {
    default: { fg: '#F1F5F9', bg: '#11161F' }, // slate-100 on dark card (~16.0:1)
    hover: { fg: '#FFFFFF', bg: '#1A2230' }, // (~15.5:1)
    active: { fg: '#FFFFFF', bg: '#0B0F17' }, // (~19.1:1)
    focus: { fg: '#F1F5F9', bg: '#11161F' },
  },
} as const;
