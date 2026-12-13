// src/utils/sidebarUtils.ts
// Sol kenar çubuğu daraltma/genişletme kalıcılığı ve dikey Liquid Glass
// gezinme sürükleme (scrub) geometrisi için saf yardımcı işlevler.

import {
  clampNumber,
  resolveSegmentAtPoint,
  type LiquidLensGeometry,
  type ScrubPoint,
  type ScrubSegmentRect,
} from './liquidGlassScrub';

export const SIDEBAR_COLLAPSED_STORAGE_KEY = 'tc_sidebar_collapsed_v1';

export function readSidebarCollapsed(
  storage?: Pick<Storage, 'getItem'> | null
): boolean {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return false;
  try {
    return target.getItem(SIDEBAR_COLLAPSED_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

export function writeSidebarCollapsed(
  collapsed: boolean,
  storage?: Pick<Storage, 'setItem'> | null
): void {
  const target =
    storage !== undefined
      ? storage
      : typeof window !== 'undefined'
        ? window.localStorage
        : null;
  if (!target) return;
  try {
    target.setItem(SIDEBAR_COLLAPSED_STORAGE_KEY, collapsed ? '1' : '0');
  } catch {
    // Depolama dolu veya kısıtlı ise sessizce yoksay
  }
}

/**
 * Dikey kenar çubuğu navigasyon öğeleri üzerinde fareyle basılı tutup kaydırırken
 * (vertical scrub) Liquid Glass merceğinin konumunu, yüksekliğini ve hız bazlı
 * elastik uzamasını hesaplar.
 */
export function computeVerticalNavLensGeometry(params: {
  pointer: ScrubPoint;
  trackWidth: number;
  trackHeight: number;
  trackPaddingY?: number;
  segments: ReadonlyArray<ScrubSegmentRect>;
  velocityY?: number;
  fallbackSegmentId?: string;
}): LiquidLensGeometry | null {
  const {
    pointer,
    trackWidth,
    trackHeight,
    trackPaddingY = 4,
    segments,
    velocityY = 0,
    fallbackSegmentId,
  } = params;

  const enabled = segments.filter(
    (s) => !s.disabled && s.width > 0 && s.height > 0
  );
  if (enabled.length === 0 || trackWidth <= 0 || trackHeight <= 0) {
    return null;
  }

  const ordered = [...enabled].sort((a, b) => a.top - b.top);
  const clampedPointer: ScrubPoint = {
    x: clampNumber(pointer.x, ordered[0].left, ordered[0].left + ordered[0].width),
    y: clampNumber(
      pointer.y,
      ordered[0].top,
      ordered[ordered.length - 1].top + ordered[ordered.length - 1].height
    ),
  };

  const hit =
    resolveSegmentAtPoint(clampedPointer, ordered, 28) ??
    ordered.find((s) => s.id === fallbackSegmentId) ??
    ordered[0];

  let targetHeight = hit.height;
  if (ordered.length >= 2) {
    for (let i = 0; i < ordered.length - 1; i++) {
      const curr = ordered[i];
      const next = ordered[i + 1];
      const currCenter = curr.top + curr.height / 2;
      const nextCenter = next.top + next.height / 2;
      if (
        clampedPointer.y >= currCenter &&
        clampedPointer.y <= nextCenter &&
        nextCenter > currCenter
      ) {
        const t = clampNumber(
          (clampedPointer.y - currCenter) / (nextCenter - currCenter),
          0,
          1
        );
        targetHeight = curr.height + (next.height - curr.height) * t;
        break;
      }
    }
  }

  const minTop = Math.max(trackPaddingY, ordered[0].top);
  const lastSeg = ordered[ordered.length - 1];
  const maxBottomTop = Math.max(
    minTop,
    lastSeg.top + lastSeg.height - targetHeight
  );
  const rawY = pointer.y - targetHeight / 2;
  const clampedY = clampNumber(rawY, minTop, maxBottomTop);

  const absVel = Math.min(2400, Math.abs(velocityY));
  const stretchBoost = Math.min(0.12, (absVel / 2400) * 0.12);
  const scaleY = Number((1.04 + stretchBoost).toFixed(4));
  const scaleX = Number((1.015 - stretchBoost * 0.16).toFixed(4));

  const glintPctX = clampNumber(
    ((pointer.x - hit.left) / Math.max(1, hit.width)) * 100,
    12,
    88
  );
  const glintPctY = clampNumber(
    ((pointer.y - clampedY) / Math.max(1, targetHeight)) * 100,
    10,
    90
  );

  return {
    x: hit.left,
    y: clampedY,
    width: hit.width,
    height: targetHeight,
    scaleX,
    scaleY,
    glintPctX: Math.round(glintPctX * 10) / 10,
    glintPctY: Math.round(glintPctY * 10) / 10,
    hoveredId: hit.id,
  };
}
