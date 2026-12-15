import { useState } from 'react';

export const VERBA_LOGO_ASSETS = {
  wordmarkLight: '/assets/aistudio/Verba_finance_app_logo_design_e0b6382f_670c8d12.jpg',
  wordmarkDark: '/assets/aistudio/Na_vers_o_com_fundo_preto_c8954f40_73076765.jpg',
  iconLight: '/assets/aistudio/Verba_finance_app_logo_design_3e25b431_5c4a6052.jpg',
  iconDark: '/assets/aistudio/N__vers_o_com_o_fundo_78adafd8_cbcc76ac.jpg',
} as const;

interface VerbaBrandProps {
  variant?: 'wordmark' | 'icon';
  /**
   * 'dark': logo sits on a dark/obsidian surface (uses black-bg white+mint asset).
   * 'light': logo sits on a light/white surface (uses white-bg obsidian+mint asset).
   * 'auto': adapts automatically via CSS to the active light or dark app theme.
   */
  surface?: 'auto' | 'light' | 'dark';
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const WORDMARK_SIZES = {
  sm: { box: 'h-7 w-[104px]', img: 'h-[138px] w-[138px]' },
  md: { box: 'h-8 w-[120px]', img: 'h-[160px] w-[160px]' },
  lg: { box: 'h-10 w-[148px]', img: 'h-[196px] w-[196px]' },
} as const;

const ICON_SIZES = {
  sm: { box: 'h-8 w-8 rounded-xl', img: 'h-[48px] w-[48px]' },
  md: { box: 'h-10 w-10 rounded-2xl', img: 'h-[60px] w-[60px]' },
  lg: { box: 'h-12 w-12 rounded-2xl', img: 'h-[72px] w-[72px]' },
} as const;

function BrandFallback({
  variant,
  surface,
}: {
  variant: 'wordmark' | 'icon';
  surface: 'auto' | 'light' | 'dark';
}) {
  const fg =
    surface === 'dark'
      ? '#ffffff'
      : surface === 'light'
        ? '#0b0f14'
        : 'var(--text-primary)';

  return (
    <span
      className="font-display inline-flex items-center gap-1.5 font-extrabold tracking-tight"
      style={{ color: fg }}
    >
      <span
        className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-sm font-black"
        style={{ backgroundColor: '#00dc82', color: '#04150c' }}
      >
        V
      </span>
      {variant === 'wordmark' && <span className="text-lg leading-none">Verba</span>}
    </span>
  );
}

export function VerbaBrand({
  variant = 'wordmark',
  surface = 'auto',
  size = 'md',
  className = '',
}: VerbaBrandProps) {
  const [failed, setFailed] = useState(false);

  if (failed) {
    return <BrandFallback variant={variant} surface={surface} />;
  }

  const dims = variant === 'wordmark' ? WORDMARK_SIZES[size] : ICON_SIZES[size];
  const lightSrc =
    variant === 'wordmark' ? VERBA_LOGO_ASSETS.wordmarkLight : VERBA_LOGO_ASSETS.iconLight;
  const darkSrc =
    variant === 'wordmark' ? VERBA_LOGO_ASSETS.wordmarkDark : VERBA_LOGO_ASSETS.iconDark;

  if (surface === 'dark') {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${dims.box} ${className}`}
        style={variant === 'icon' ? { backgroundColor: '#000000' } : undefined}
      >
        <img
          src={darkSrc}
          alt="Verba"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`max-w-none shrink-0 object-contain pointer-events-none ${dims.img} ${
            variant === 'wordmark' ? 'mix-blend-screen' : ''
          }`}
        />
      </span>
    );
  }

  if (surface === 'light') {
    return (
      <span
        className={`relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${dims.box} ${className}`}
        style={variant === 'icon' ? { backgroundColor: '#ffffff' } : undefined}
      >
        <img
          src={lightSrc}
          alt="Verba"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
          className={`max-w-none shrink-0 object-contain pointer-events-none ${dims.img} ${
            variant === 'wordmark' ? 'mix-blend-multiply' : ''
          }`}
        />
      </span>
    );
  }

  // 'auto': swaps cleanly between light and dark logo variants based on html[data-theme]
  return (
    <span
      className={`verba-logo-auto relative inline-flex shrink-0 items-center justify-center overflow-hidden select-none ${dims.box} ${className}`}
    >
      <img
        src={lightSrc}
        alt="Verba"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`verba-logo-light max-w-none shrink-0 object-contain pointer-events-none mix-blend-multiply ${dims.img}`}
      />
      <img
        src={darkSrc}
        alt="Verba"
        referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        className={`verba-logo-dark max-w-none shrink-0 object-contain pointer-events-none mix-blend-screen ${dims.img}`}
      />
    </span>
  );
}
