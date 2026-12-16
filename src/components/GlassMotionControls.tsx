// src/components/GlassMotionControls.tsx
// Referans videodaki ve @image'deki cam kapsül (Liquid-Glass) düğme, segment seçici,
// etkileşimli basış/dalga bileşeni ve panel geçiş bileşenleri.

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
  type ReactNode,
} from 'react';
import {
  AnimatePresence,
  motion,
  useMotionTemplate,
  useMotionValue,
  useSpring,
  type Transition,
} from 'motion/react';
import { useThemeA11y } from '../hooks/useThemeA11y';
import {
  TOUCH_HOLD_DELAY_MS,
  computeLiquidLensGeometry,
  hasExceededScrubDragThreshold,
  shouldCommitScrubNavigation,
  type ScrubSegmentRect,
} from '../utils/liquidGlassScrub';

export const GLASS_SPRING: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 32,
  mass: 0.85,
};

export const GLASS_PANEL_TRANSITION: Transition = {
  duration: 0.2,
  ease: [0.22, 1, 0.36, 1],
};

interface RippleBurst {
  id: number;
  x: number;
  y: number;
  size: number;
}

export function useReducedMotionPref(): boolean {
  const { reduceMotion } = useThemeA11y();
  if (reduceMotion) return true;
  if (typeof window !== 'undefined' && typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  }
  return false;
}

export type GlassButtonVariant = 'primary' | 'secondary' | 'sky' | 'emerald' | 'danger';
export type GlassButtonSize = 'xs' | 'sm' | 'md' | 'lg';

interface GlassActionButtonProps extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'> {
  variant?: GlassButtonVariant;
  size?: GlassButtonSize;
  iconOnly?: boolean;
  fullWidth?: boolean;
  children: ReactNode;
}

const VARIANT_CLASSES: Record<GlassButtonVariant, string> = {
  primary: 'tc-glass-btn-primary',
  secondary: 'tc-glass-btn-secondary',
  sky: 'tc-glass-btn-sky',
  emerald: 'tc-glass-btn-emerald',
  danger: 'tc-glass-btn-danger',
};

const SIZE_CLASSES: Record<GlassButtonSize, string> = {
  xs: 'min-h-[34px] px-3 py-1 text-[11px]',
  sm: 'min-h-[38px] px-3.5 py-1.5 text-xs',
  md: 'min-h-[40px] px-4 py-2 text-xs',
  lg: 'min-h-[44px] px-5 py-2.5 text-sm',
};

export function GlassActionButton({
  variant = 'secondary',
  size = 'md',
  iconOnly = false,
  fullWidth = false,
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  children,
  ...rest
}: GlassActionButtonProps) {
  const reduceMotion = useReducedMotionPref();
  const [ripples, setRipples] = useState<RippleBurst[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const spawnRipple = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      if (reduceMotion || disabled) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const sizePx = Math.max(rect.width, rect.height, 44) * 1.45;
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const id = nextIdRef.current++;
      setRipples((prev) => [...prev.slice(-3), { id, x, y, size: sizePx }]);
      const timerId = window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
        timersRef.current = timersRef.current.filter((t) => t !== timerId);
      }, 520);
      timersRef.current.push(timerId);
    },
    [disabled, reduceMotion]
  );

  const handleClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    spawnRipple(e);
    onClick?.(e);
  };

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      whileHover={reduceMotion || disabled ? undefined : { y: -1 }}
      whileTap={reduceMotion || disabled ? undefined : { scale: 0.962 }}
      transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
      className={`tc-glass-btn ${reduceMotion ? '' : 'tc-glass-sheen'} inline-flex items-center justify-center gap-1.5 rounded-full font-semibold whitespace-nowrap select-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-55 disabled:cursor-not-allowed ${
        iconOnly ? 'h-10 w-10 p-0 shrink-0' : `${SIZE_CLASSES[size]} ${fullWidth ? 'w-full' : 'shrink-0'}`
      } ${VARIANT_CLASSES[variant]} ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            aria-hidden="true"
            initial={{ opacity: 0.72, scale: 0.15 }}
            animate={{ opacity: 0, scale: 1.5 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.48, ease: [0.22, 1, 0.36, 1] }}
            style={{
              left: r.x - r.size / 2,
              top: r.y - r.size / 2,
              width: r.size,
              height: r.size,
            }}
            className="pointer-events-none absolute rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.75)_0%,rgba(125,211,252,0.45)_42%,transparent_72%)] z-0"
          />
        ))}
      </AnimatePresence>
      <span className="relative z-10 inline-flex items-center justify-center gap-1.5">
        {children}
      </span>
    </motion.button>
  );
}

interface GlassInteractiveButtonProps
  extends Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'color'> {
  isActive?: boolean;
  activeLayoutId?: string;
  activePillClassName?: string;
  contentClassName?: string;
  tapScale?: number;
  hoverY?: number;
  sheen?: boolean;
  children: ReactNode;
}

/**
 * Her türlü özel kart, menü, navigasyon, çip, quiz şıkkı ve metin düğmesine
 * ortak yay fiziği (spring), dokunmatik sıkışma ve tıklama ışık dalgası ekler.
 */
export function GlassInteractiveButton({
  isActive = false,
  activeLayoutId,
  activePillClassName = 'bg-sky-50 border border-sky-200/80 dark:bg-[#102538] dark:border-sky-500/35',
  contentClassName = 'relative z-10 flex w-full items-center justify-between gap-2',
  tapScale = 0.968,
  hoverY = -0.5,
  sheen = false,
  className = '',
  disabled = false,
  type = 'button',
  onClick,
  children,
  ...rest
}: GlassInteractiveButtonProps) {
  const reduceMotion = useReducedMotionPref();
  const [ripples, setRipples] = useState<RippleBurst[]>([]);
  const nextIdRef = useRef(1);
  const timersRef = useRef<number[]>([]);

  useEffect(() => {
    return () => {
      timersRef.current.forEach((t) => window.clearTimeout(t));
      timersRef.current = [];
    };
  }, []);

  const spawnRipple = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      if (reduceMotion || disabled) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const sizePx = Math.max(rect.width, rect.height, 40) * 1.45;
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const id = nextIdRef.current++;
      setRipples((prev) => [...prev.slice(-2), { id, x, y, size: sizePx }]);
      const timerId = window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
        timersRef.current = timersRef.current.filter((t) => t !== timerId);
      }, 480);
      timersRef.current.push(timerId);
    },
    [disabled, reduceMotion]
  );

  const handleClick = (e: ReactMouseEvent<HTMLButtonElement>) => {
    spawnRipple(e);
    onClick?.(e);
  };

  return (
    <motion.button
      type={type}
      disabled={disabled}
      onClick={handleClick}
      whileHover={reduceMotion || disabled || hoverY === 0 ? undefined : { y: hoverY }}
      whileTap={reduceMotion || disabled || tapScale === 1 ? undefined : { scale: tapScale }}
      transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
      className={`tc-glass-interactive relative overflow-hidden isolate select-none ${
        sheen && !reduceMotion ? 'tc-glass-sheen' : ''
      } disabled:opacity-55 disabled:cursor-not-allowed ${className}`}
      {...(rest as Record<string, unknown>)}
    >
      {isActive && activeLayoutId && (
        <motion.span
          layoutId={reduceMotion ? undefined : activeLayoutId}
          aria-hidden="true"
          transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
          className={`pointer-events-none absolute inset-0 rounded-[inherit] z-0 ${activePillClassName}`}
        />
      )}

      <AnimatePresence>
        {ripples.map((r) => (
          <motion.span
            key={r.id}
            aria-hidden="true"
            initial={{ opacity: 0.65, scale: 0.14 }}
            animate={{ opacity: 0, scale: 1.5 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            style={{
              left: r.x - r.size / 2,
              top: r.y - r.size / 2,
              width: r.size,
              height: r.size,
            }}
            className="pointer-events-none absolute rounded-full bg-[radial-gradient(circle,rgba(125,211,252,0.52)_0%,rgba(56,189,248,0.22)_46%,transparent_72%)] z-0"
          />
        ))}
      </AnimatePresence>

      <span className={contentClassName}>{children}</span>
    </motion.button>
  );
}

export interface SegmentedOption<T extends string> {
  id: T;
  label: ReactNode;
  ariaLabel?: string;
  disabled?: boolean;
}

interface GlassSegmentedControlProps<T extends string> {
  options: ReadonlyArray<SegmentedOption<T>>;
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  roleMode?: 'tablist' | 'group';
  size?: 'xs' | 'sm' | 'md';
  layout?: 'inline' | 'wrap' | 'grid-2' | 'grid-3';
  className?: string;
}

const LIQUID_POS_SPRING = { stiffness: 520, damping: 34, mass: 0.62 };
const LIQUID_SCALE_SPRING = { stiffness: 420, damping: 24, mass: 0.55 };

export function GlassSegmentedControl<T extends string>({
  options,
  value,
  onChange,
  ariaLabel,
  roleMode = 'tablist',
  size = 'md',
  layout = 'inline',
  className = '',
}: GlassSegmentedControlProps<T>) {
  const layoutId = useId();
  const reduceMotion = useReducedMotionPref();
  const trackRef = useRef<HTMLDivElement | null>(null);
  const optionRefs = useRef<Map<T, HTMLButtonElement>>(new Map());

  const [ripple, setRipple] = useState<{
    id: number;
    optionId: T;
    x: number;
    y: number;
    size: number;
  } | null>(null);
  const [isScrubbing, setIsScrubbing] = useState(false);
  const [scrubHoverId, setScrubHoverId] = useState<T | null>(null);
  const [isSettling, setIsSettling] = useState(false);

  const rippleCounterRef = useRef(1);
  const timerRef = useRef<number | null>(null);
  const settleTimerRef = useRef<number | null>(null);
  const holdTimerRef = useRef<number | null>(null);
  const suppressClearTimerRef = useRef<number | null>(null);
  const suppressClickRef = useRef(false);

  const valueRef = useRef(value);
  valueRef.current = value;
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const reduceMotionRef = useRef(reduceMotion);
  reduceMotionRef.current = reduceMotion;

  const gestureRef = useRef<{
    active: boolean;
    pointerId: number;
    startX: number;
    startY: number;
    didDrag: boolean;
    didHold: boolean;
    lastX: number;
    lastTime: number;
    trackLeft: number;
    trackTop: number;
    trackWidth: number;
    trackHeight: number;
    segments: ScrubSegmentRect[];
    currentHoverId: T | null;
  } | null>(null);

  // 60/120fps kesintisiz Liquid Glass mercek hareketi için MotionValue + Spring değerleri
  const lensX = useSpring(0, LIQUID_POS_SPRING);
  const lensY = useSpring(0, LIQUID_POS_SPRING);
  const lensW = useSpring(100, LIQUID_POS_SPRING);
  const lensH = useSpring(36, LIQUID_POS_SPRING);
  const lensScaleX = useSpring(1, LIQUID_SCALE_SPRING);
  const lensScaleY = useSpring(1, LIQUID_SCALE_SPRING);
  const glintX = useMotionValue(50);
  const glintY = useMotionValue(32);
  const causticGradient = useMotionTemplate`radial-gradient(110px circle at ${glintX}% ${glintY}%, rgba(255,255,255,0.72) 0%, rgba(186,230,253,0.34) 36%, rgba(56,189,248,0.08) 65%, transparent 82%)`;

  useEffect(() => {
    return () => {
      if (timerRef.current !== null) {
        window.clearTimeout(timerRef.current);
      }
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

  const containerLayoutClass =
    layout === 'grid-3'
      ? 'grid grid-cols-1 sm:grid-cols-3 w-full'
      : layout === 'grid-2'
      ? 'grid grid-cols-2 w-full'
      : layout === 'wrap'
      ? 'inline-flex flex-wrap items-center'
      : 'inline-flex items-center';

  const buttonPaddingClass =
    size === 'xs'
      ? 'min-h-[32px] px-2.5 py-1 text-[11px]'
      : size === 'sm'
      ? 'min-h-[36px] px-3.5 py-1.5 text-xs'
      : 'min-h-[38px] px-4 py-1.5 text-xs';

  const triggerRipple = useCallback((optionId: T, clientX: number, clientY: number) => {
    if (reduceMotionRef.current) return;
    const btnEl = optionRefs.current.get(optionId);
    const rect = btnEl?.getBoundingClientRect();
    const width = rect?.width ?? 72;
    const height = rect?.height ?? 36;
    const sizePx = Math.max(width, height, 44) * 1.55;
    const x = rect && clientX ? clientX - rect.left : width / 2;
    const y = rect && clientY ? clientY - rect.top : height / 2;
    const id = rippleCounterRef.current++;
    setRipple({ id, optionId, x, y, size: sizePx });
    if (timerRef.current !== null) {
      window.clearTimeout(timerRef.current);
    }
    timerRef.current = window.setTimeout(() => {
      setRipple((curr) => (curr?.id === id ? null : curr));
      timerRef.current = null;
    }, 480);
  }, []);

  const measureTrackSegments = useCallback(() => {
    const trackEl = trackRef.current;
    if (!trackEl) return null;
    const trackRect = trackEl.getBoundingClientRect();
    const segments: ScrubSegmentRect[] = [];
    for (const opt of options) {
      const btn = optionRefs.current.get(opt.id);
      if (!btn) continue;
      const r = btn.getBoundingClientRect();
      segments.push({
        id: opt.id,
        left: r.left - trackRect.left,
        top: r.top - trackRect.top,
        width: r.width,
        height: r.height,
        disabled: opt.disabled,
      });
    }
    return { trackRect, segments };
  }, [options]);

  const handleTrackPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (options.length < 2) return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;

    const measured = measureTrackSegments();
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
    suppressClickRef.current = false;

    const { trackRect, segments } = measured;
    const activeSeg =
      segments.find((s) => s.id === valueRef.current && !s.disabled) ??
      segments.find((s) => !s.disabled) ??
      segments[0];

    // Merceği sıfır sıçrama ile mevcut aktif tuşun tam konumundan başlat
    lensX.jump(activeSeg.left);
    lensY.jump(activeSeg.top);
    lensW.jump(activeSeg.width);
    lensH.jump(activeSeg.height);
    lensScaleX.jump(1);
    lensScaleY.jump(1);
    glintX.set(50);
    glintY.set(32);

    gestureRef.current = {
      active: true,
      pointerId: e.pointerId,
      startX: e.clientX,
      startY: e.clientY,
      didDrag: false,
      didHold: false,
      lastX: e.clientX,
      lastTime: performance.now(),
      trackLeft: trackRect.left,
      trackTop: trackRect.top,
      trackWidth: trackRect.width,
      trackHeight: trackRect.height,
      segments,
      currentHoverId: valueRef.current,
    };

    const activateLensAtPoint = (clientX: number, clientY: number, velocityX: number) => {
      const g = gestureRef.current;
      if (!g) return;
      const geo = computeLiquidLensGeometry({
        pointer: {
          x: clientX - g.trackLeft,
          y: clientY - g.trackTop,
        },
        trackWidth: g.trackWidth,
        trackHeight: g.trackHeight,
        segments: g.segments,
        velocityX: reduceMotionRef.current ? 0 : velocityX,
        fallbackSegmentId: valueRef.current,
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
        const nextId = geo.hoveredId as T;
        g.currentHoverId = nextId;
        setScrubHoverId(nextId);
        triggerRipple(nextId, clientX, clientY);
        if (nextId !== valueRef.current) {
          onChangeRef.current(nextId);
        }
      }
    };

    holdTimerRef.current = window.setTimeout(() => {
      holdTimerRef.current = null;
      const g = gestureRef.current;
      if (!g || !g.active || g.didDrag) return;
      g.didHold = true;
      setIsSettling(false);
      setIsScrubbing(true);
      setScrubHoverId(g.currentHoverId ?? valueRef.current);
      try {
        trackRef.current?.setPointerCapture(g.pointerId);
      } catch {
        // Sentetik olaylarda yoksay
      }
      activateLensAtPoint(g.startX, g.startY, 0);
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
        setIsSettling(false);
        setIsScrubbing(true);
        setScrubHoverId(g.currentHoverId ?? valueRef.current);
        try {
          trackRef.current?.setPointerCapture(ev.pointerId);
        } catch {
          // Sentetik olaylarda yoksay
        }
      }

      const now = performance.now();
      const dt = Math.max(8, now - g.lastTime);
      const velocityX = ((ev.clientX - g.lastX) / dt) * 1000;
      g.lastX = ev.clientX;
      g.lastTime = now;

      activateLensAtPoint(ev.clientX, ev.clientY, velocityX);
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
        if (trackRef.current?.hasPointerCapture(ev.pointerId)) {
          trackRef.current.releasePointerCapture(ev.pointerId);
        }
      } catch {
        // yoksay
      }

      const wasHeldOrDragged = g.didDrag || g.didHold;
      const targetId = g.currentHoverId ?? valueRef.current;
      const finalSeg =
        g.segments.find((s) => s.id === targetId && !s.disabled) ??
        g.segments.find((s) => !s.disabled) ??
        g.segments[0];

      gestureRef.current = null;

      if (wasHeldOrDragged) {
        suppressClickRef.current = true;
        suppressClearTimerRef.current = window.setTimeout(() => {
          suppressClickRef.current = false;
          suppressClearTimerRef.current = null;
        }, 140);

        if (
          shouldCommitScrubNavigation({
            didDrag: g.didDrag,
            didHold: g.didHold,
            targetId,
            currentId: valueRef.current,
          })
        ) {
          onChangeRef.current(targetId);
        }

        setIsSettling(true);
        if (reduceMotionRef.current) {
          lensX.jump(finalSeg.left);
          lensY.jump(finalSeg.top);
          lensW.jump(finalSeg.width);
          lensH.jump(finalSeg.height);
          lensScaleX.jump(1);
          lensScaleY.jump(1);
          setIsScrubbing(false);
          setIsSettling(false);
          setScrubHoverId(null);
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
            setIsScrubbing(false);
            setIsSettling(false);
            setScrubHoverId(null);
            settleTimerRef.current = null;
          }, 190);
        }
      } else {
        setIsScrubbing(false);
        setIsSettling(false);
        setScrubHoverId(null);
      }
    };

    window.addEventListener('pointermove', handleWindowMove, { passive: true });
    window.addEventListener('pointerup', handleWindowEnd);
    window.addEventListener('pointercancel', handleWindowEnd);
  };

  const handleSelect = (opt: SegmentedOption<T>, e: ReactMouseEvent<HTMLButtonElement>) => {
    if (suppressClickRef.current) {
      e.preventDefault();
      e.stopPropagation();
      suppressClickRef.current = false;
      return;
    }
    if (opt.disabled) return;
    triggerRipple(opt.id, e.clientX, e.clientY);
    onChange(opt.id);
  };

  const highlightedId = isScrubbing ? (scrubHoverId ?? value) : value;

  const trackRadiusClass =
    layout === 'grid-3'
      ? 'rounded-2xl sm:rounded-full'
      : layout === 'wrap'
      ? 'rounded-[22px]'
      : 'rounded-full';

  return (
    <div
      ref={trackRef}
      role={roleMode}
      aria-label={ariaLabel}
      onPointerDown={handleTrackPointerDown}
      onContextMenu={(e) => e.preventDefault()}
      data-scrubbing={isScrubbing ? 'true' : 'false'}
      className={`tc-glass-track relative gap-1 ${trackRadiusClass} p-1 touch-none select-none [-webkit-touch-callout:none] ${containerLayoutClass} ${className}`}
    >
      {/* Sürükleme / Kaydırma sırasında parmağı/fareyi takip eden Liquid Glass Mercek */}
      {isScrubbing && (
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
          className={`tc-glass-liquid-lens pointer-events-none absolute overflow-hidden rounded-full z-10 ${
            isSettling ? 'opacity-95' : 'opacity-100'
          }`}
        >
          {!reduceMotion && (
            <motion.span
              style={{ background: causticGradient }}
              className="pointer-events-none absolute inset-0 rounded-full"
            />
          )}
          <span className="pointer-events-none absolute inset-x-2 top-[1px] h-[44%] rounded-full bg-gradient-to-b from-white/55 via-white/10 to-transparent" />
        </motion.span>
      )}

      {options.map((opt) => {
        const isActive = value === opt.id;
        const isHighlighted = highlightedId === opt.id;
        return (
          <motion.button
            key={opt.id}
            ref={(el) => {
              if (el) {
                optionRefs.current.set(opt.id, el);
              } else {
                optionRefs.current.delete(opt.id);
              }
            }}
            type="button"
            disabled={opt.disabled}
            role={roleMode === 'tablist' ? 'tab' : undefined}
            aria-selected={roleMode === 'tablist' ? isActive : undefined}
            aria-pressed={roleMode === 'group' ? isActive : undefined}
            aria-label={opt.ariaLabel}
            onClick={(e) => handleSelect(opt, e)}
            whileTap={reduceMotion || opt.disabled || isScrubbing ? undefined : { scale: 0.955 }}
            transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
            className={`relative z-20 overflow-hidden rounded-full font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-50 ${buttonPaddingClass} ${
              isHighlighted
                ? 'text-white'
                : 'text-slate-700 hover:text-slate-950 dark:text-slate-300/90 dark:hover:text-white'
            }`}
          >
            {!isScrubbing && isActive && (
              <motion.span
                layoutId={reduceMotion ? undefined : `tc-glass-seg-${layoutId}`}
                aria-hidden="true"
                transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
                className="tc-glass-active-pill absolute inset-0 rounded-full z-0"
              />
            )}

            <AnimatePresence>
              {ripple && ripple.optionId === opt.id && (
                <motion.span
                  key={ripple.id}
                  aria-hidden="true"
                  initial={{ opacity: 0.85, scale: 0.12 }}
                  animate={{ opacity: 0, scale: 1.55 }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
                  style={{
                    left: ripple.x - ripple.size / 2,
                    top: ripple.y - ripple.size / 2,
                    width: ripple.size,
                    height: ripple.size,
                  }}
                  className="pointer-events-none absolute rounded-full bg-[radial-gradient(circle,rgba(255,255,255,0.92)_0%,rgba(125,211,252,0.58)_42%,transparent_72%)] z-10"
                />
              )}
            </AnimatePresence>

            <span className="relative z-20 inline-flex items-center justify-center gap-1.5">
              {opt.label}
            </span>
          </motion.button>
        );
      })}
    </div>
  );
}

interface GlassPanelTransitionProps {
  children: ReactNode;
  className?: string;
}

export function GlassPanelTransition({ children, className = '' }: GlassPanelTransitionProps) {
  const reduceMotion = useReducedMotionPref();

  if (reduceMotion) {
    return <div className={className}>{children}</div>;
  }

  return (
    <motion.div
      initial={{ opacity: 0, y: 6, scale: 0.995 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={GLASS_PANEL_TRANSITION}
      className={className}
    >
      {children}
    </motion.div>
  );
}
