// src/utils/liquidGlassScrub.ts
// Saf geometri ve fizik yardımcıları: Yan yana (veya çok satırlı) tuş dizilimlerinde
// dokunarak / fareyle basılı tutup kaydırırken (scrub) Liquid Glass mercek konumunu ve
// hız bazlı elastik esneme değerlerini hesaplar.

export interface ScrubSegmentRect {
  id: string;
  left: number;
  top: number;
  width: number;
  height: number;
  disabled?: boolean;
}

export interface ScrubPoint {
  x: number;
  y: number;
}

export interface LiquidLensGeometry {
  x: number;
  y: number;
  width: number;
  height: number;
  scaleX: number;
  scaleY: number;
  glintPctX: number;
  glintPctY: number;
  hoveredId: string | null;
}

export const TOUCH_HOLD_DELAY_MS = 110;
export const SCRUB_DRAG_THRESHOLD_PX = 5;

export function clampNumber(value: number, min: number, max: number): number {
  if (!Number.isFinite(value)) return min;
  if (min > max) return min;
  return Math.min(max, Math.max(min, value));
}

export function hasExceededScrubDragThreshold(
  dx: number,
  dy: number,
  thresholdPx = SCRUB_DRAG_THRESHOLD_PX
): boolean {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
  return Math.hypot(dx, dy) >= Math.max(1, thresholdPx);
}

export function shouldCommitScrubNavigation(params: {
  didDrag: boolean;
  didHold: boolean;
  targetId: string | null;
  currentId: string;
}): boolean {
  const { didDrag, didHold, targetId, currentId } = params;
  if (!targetId) return false;
  if (!didDrag && !didHold) return false;
  return targetId !== currentId;
}

/**
 * İşaretçi konumuna (x, y) göre hangi etkin segmentin üzerinde olunduğunu çözer.
 * Önce doğrudan dikdörtgen içi isabet kontrol edilir; hızlı sürüklemede satır
 * içindeki yatay boşluklarda (gap) en yakın segmente yumuşakça kilitlenir.
 */
export function resolveSegmentAtPoint(
  point: ScrubPoint,
  segments: ReadonlyArray<ScrubSegmentRect>,
  verticalTolerancePx = 36
): ScrubSegmentRect | null {
  const enabled = segments.filter((s) => !s.disabled && s.width > 0 && s.height > 0);
  if (enabled.length === 0) return null;

  // 1. Tam dikdörtgen içi isabet
  for (const seg of enabled) {
    if (
      point.x >= seg.left &&
      point.x <= seg.left + seg.width &&
      point.y >= seg.top &&
      point.y <= seg.top + seg.height
    ) {
      return seg;
    }
  }

  // 2. Track'in çok dışına çıkıldıysa (dikeyde aşırı uzaklaşma) null dönmeden en yakın satır kontrolü
  let minTop = Infinity;
  let maxBottom = -Infinity;
  for (const seg of enabled) {
    if (seg.top < minTop) minTop = seg.top;
    if (seg.top + seg.height > maxBottom) maxBottom = seg.top + seg.height;
  }

  if (
    point.y < minTop - verticalTolerancePx ||
    point.y > maxBottom + verticalTolerancePx
  ) {
    // Yatay sürükleme devam ederken parmak hafifçe yukarı/aşağı kayarsa dikey koordinatı sıkıştır
    const clampedY = clampNumber(point.y, minTop, maxBottom);
    return findNearestSegment(point.x, clampedY, enabled);
  }

  return findNearestSegment(point.x, point.y, enabled);
}

function findNearestSegment(
  x: number,
  y: number,
  enabled: ReadonlyArray<ScrubSegmentRect>
): ScrubSegmentRect {
  let best = enabled[0];
  let bestScore = Infinity;

  for (const seg of enabled) {
    const cx = seg.left + seg.width / 2;
    const cy = seg.top + seg.height / 2;
    // Çok satırlı düzenlerde önce yakın satırı tercih et (dikey fark ağırlıklı)
    const dy = Math.abs(y - cy);
    const dx = Math.abs(x - cx);
    const score = dy * 2.5 + dx;
    if (score < bestScore) {
      bestScore = score;
      best = seg;
    }
  }

  return best;
}

/**
 * Sürükleme sırasındaki sürekli Liquid Glass mercek geometrisini hesaplar.
 * Mercek parmağı/fareyi kesintisiz takip eder, komşu segment genişliğine göre
 * pürüzsüz enterpolasyon yapar ve hızla orantılı elastik uzama üretir.
 */
export function computeLiquidLensGeometry(params: {
  pointer: ScrubPoint;
  trackWidth: number;
  trackHeight: number;
  trackPaddingPx?: number;
  segments: ReadonlyArray<ScrubSegmentRect>;
  velocityX?: number;
  fallbackSegmentId?: string;
}): LiquidLensGeometry | null {
  const {
    pointer,
    trackWidth,
    trackHeight,
    trackPaddingPx = 4,
    segments,
    velocityX = 0,
    fallbackSegmentId,
  } = params;

  const enabled = segments.filter((s) => !s.disabled && s.width > 0 && s.height > 0);
  if (enabled.length === 0 || trackWidth <= 0 || trackHeight <= 0) {
    return null;
  }

  const hit =
    resolveSegmentAtPoint(pointer, enabled) ??
    enabled.find((s) => s.id === fallbackSegmentId) ??
    enabled[0];

  // Aynı satırdaki segmentleri soldan sağa sırala (kesintisiz yatay geçiş için)
  const rowTolerance = Math.max(8, hit.height * 0.45);
  const rowSegments = enabled
    .filter((s) => Math.abs(s.top - hit.top) <= rowTolerance)
    .sort((a, b) => a.left - b.left);

  let targetWidth = hit.width;
  if (rowSegments.length >= 2) {
    // İki komşu segment arasında işaretçinin konumuna göre genişliği yumuşat
    for (let i = 0; i < rowSegments.length - 1; i++) {
      const curr = rowSegments[i];
      const next = rowSegments[i + 1];
      const currCenter = curr.left + curr.width / 2;
      const nextCenter = next.left + next.width / 2;
      if (pointer.x >= currCenter && pointer.x <= nextCenter && nextCenter > currCenter) {
        const t = clampNumber((pointer.x - currCenter) / (nextCenter - currCenter), 0, 1);
        targetWidth = curr.width + (next.width - curr.width) * t;
        break;
      }
    }
  }

  const maxLensX = Math.max(trackPaddingPx, trackWidth - targetWidth - trackPaddingPx);
  const rawX = pointer.x - targetWidth / 2;
  const clampedX = clampNumber(rawX, trackPaddingPx, maxLensX);

  // Hız bazlı sıvı cam esnemesi (yatay hız arttıkça hafif uzama + dikey hacim tepkisi)
  const absVel = Math.min(2400, Math.abs(velocityX));
  const stretchBoost = Math.min(0.11, (absVel / 2400) * 0.11);
  const scaleX = Number((1.035 + stretchBoost).toFixed(4));
  const scaleY = Number((1.085 - stretchBoost * 0.28).toFixed(4));

  const glintPctX = clampNumber(((pointer.x - clampedX) / Math.max(1, targetWidth)) * 100, 8, 92);
  const glintPctY = clampNumber(((pointer.y - hit.top) / Math.max(1, hit.height)) * 100, 12, 88);

  return {
    x: clampedX,
    y: hit.top,
    width: targetWidth,
    height: hit.height,
    scaleX,
    scaleY,
    glintPctX: Math.round(glintPctX * 10) / 10,
    glintPctY: Math.round(glintPctY * 10) / 10,
    hoveredId: hit.id,
  };
}
