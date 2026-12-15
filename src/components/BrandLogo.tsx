// src/components/BrandLogo.tsx
// Açık temada siyah, koyu/OLED temada beyaz görünen ve mobilde dar alanlarda yalnızca ikon gösteren marka logosu.

export const BRAND_ICON_LOGO_SRC =
  '/assets/aistudio/timecoach-logo-karanlik-tema-seffaf_4b4b6ee4.png';
export const BRAND_WORDMARK_LOGO_SRC =
  '/assets/aistudio/timecoach-yazili-logo-karanlik-tema-seffaf_0db2fdd9.png';

interface BrandLogoProps {
  variant?: 'icon' | 'full' | 'responsive';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  className?: string;
}

const ICON_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-5 w-5',
  sm: 'h-8 w-8',
  md: 'h-9 w-9',
  lg: 'h-12 w-12',
};

const WORDMARK_SIZE_CLASSES: Record<NonNullable<BrandLogoProps['size']>, string> = {
  xs: 'h-5',
  sm: 'h-7',
  md: 'h-8 sm:h-9',
  lg: 'h-11 sm:h-12',
};

export function BrandLogo({
  variant = 'full',
  size = 'md',
  className = '',
}: BrandLogoProps) {
  const iconNode = (extraClass = '') => (
    <span
      className={`inline-flex shrink-0 items-center justify-center overflow-hidden ${ICON_SIZE_CLASSES[size]} ${extraClass}`}
    >
      <img
        src={BRAND_ICON_LOGO_SRC}
        alt="TimeCoach AI"
        draggable={false}
        className="tc-brand-logo h-full w-full object-contain scale-[1.45] select-none"
      />
    </span>
  );

  const fullNode = (extraClass = '') => (
    <img
      src={BRAND_WORDMARK_LOGO_SRC}
      alt="TimeCoach AI"
      draggable={false}
      className={`tc-brand-logo block w-auto max-w-full object-contain select-none ${WORDMARK_SIZE_CLASSES[size]} ${extraClass}`}
    />
  );

  if (variant === 'icon') {
    return iconNode(className);
  }

  if (variant === 'full') {
    return fullNode(className);
  }

  return (
    <span className={`inline-flex items-center shrink-0 ${className}`}>
      {iconNode('sm:hidden')}
      {fullNode('hidden sm:block')}
    </span>
  );
}
