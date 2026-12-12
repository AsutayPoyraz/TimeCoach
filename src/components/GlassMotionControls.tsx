// src/components/GlassMotionControls.tsx
// Referans videodaki ve @image'deki cam kapsül (Liquid-Glass) düğme, segment seçici ve panel geçiş bileşenleri.

import {
  useCallback,
  useId,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type MouseEvent as ReactMouseEvent,
  type ReactNode,
} from 'react';
import { AnimatePresence, motion, type Transition } from 'motion/react';
import { useThemeA11y } from '../hooks/useThemeA11y';

export const GLASS_SPRING: Transition = {
  type: 'spring',
  stiffness: 440,
  damping: 32,
  mass: 0.85,
};

export const GLASS_PANEL_TRANSITION: Transition = {
  duration: 0.28,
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

  const spawnRipple = useCallback(
    (e: ReactMouseEvent<HTMLButtonElement>) => {
      if (reduceMotion || disabled) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const sizePx = Math.max(rect.width, rect.height) * 1.45;
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const id = nextIdRef.current++;
      setRipples((prev) => [...prev.slice(-3), { id, x, y, size: sizePx }]);
      window.setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, 520);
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
  const [ripple, setRipple] = useState<{ id: number; optionId: T; x: number; y: number; size: number } | null>(
    null
  );
  const rippleCounterRef = useRef(1);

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

  const handleSelect = (opt: SegmentedOption<T>, e: ReactMouseEvent<HTMLButtonElement>) => {
    if (opt.disabled) return;
    if (!reduceMotion) {
      const rect = e.currentTarget.getBoundingClientRect();
      const sizePx = Math.max(rect.width, rect.height) * 1.6;
      const x = e.clientX ? e.clientX - rect.left : rect.width / 2;
      const y = e.clientY ? e.clientY - rect.top : rect.height / 2;
      const id = rippleCounterRef.current++;
      setRipple({ id, optionId: opt.id, x, y, size: sizePx });
      window.setTimeout(() => {
        setRipple((curr) => (curr?.id === id ? null : curr));
      }, 480);
    }
    onChange(opt.id);
  };

  return (
    <div
      role={roleMode}
      aria-label={ariaLabel}
      className={`tc-glass-track relative gap-1 rounded-full p-1 ${containerLayoutClass} ${className}`}
    >
      {options.map((opt) => {
        const isActive = value === opt.id;
        return (
          <motion.button
            key={opt.id}
            type="button"
            disabled={opt.disabled}
            role={roleMode === 'tablist' ? 'tab' : undefined}
            aria-selected={roleMode === 'tablist' ? isActive : undefined}
            aria-pressed={roleMode === 'group' ? isActive : undefined}
            aria-label={opt.ariaLabel}
            onClick={(e) => handleSelect(opt, e)}
            whileTap={reduceMotion || opt.disabled ? undefined : { scale: 0.955 }}
            transition={reduceMotion ? { duration: 0.01 } : GLASS_SPRING}
            className={`relative overflow-hidden rounded-full font-semibold whitespace-nowrap shrink-0 inline-flex items-center justify-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-400 disabled:opacity-50 ${buttonPaddingClass} ${
              isActive
                ? 'text-white'
                : 'text-slate-700 hover:text-slate-950 dark:text-slate-300/90 dark:hover:text-white'
            }`}
          >
            {isActive && (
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
      initial={{ opacity: 0, y: 10, scale: 0.994 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: -6, scale: 0.996 }}
      transition={GLASS_PANEL_TRANSITION}
      className={className}
    >
      {children}
    </motion.div>
  );
}
