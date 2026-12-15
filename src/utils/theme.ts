import type { ResolvedThemeId, ThemeId } from '../types/app';

declare global {
  interface Window {
    __GIRO_ANDROID_DARK__?: boolean;
  }
}

export const SYSTEM_THEME_EVENT = 'giro-system-theme-change';

export const THEME_META_COLORS: Record<ResolvedThemeId, string> = {
  'high-contrast-dark': '#000000',
  'clean-light': '#080b0e',
  'asphalt-amber': '#0b0a09',
};

export function getSystemPrefersDark(): boolean {
  if (typeof window === 'undefined') return false;
  if (typeof window.__GIRO_ANDROID_DARK__ === 'boolean') {
    return window.__GIRO_ANDROID_DARK__;
  }
  if (typeof window.matchMedia === 'function') {
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }
  return false;
}

export function resolveTheme(
  theme: ThemeId,
  systemPrefersDark: boolean = getSystemPrefersDark()
): ResolvedThemeId {
  if (theme === 'system') {
    return systemPrefersDark ? 'high-contrast-dark' : 'clean-light';
  }
  return theme;
}

export function applyThemeToDocument(resolvedTheme: ResolvedThemeId): void {
  if (typeof document === 'undefined') return;
  document.documentElement.setAttribute('data-theme', resolvedTheme);
  document.documentElement.style.colorScheme =
    resolvedTheme === 'clean-light' ? 'light' : 'dark';

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', THEME_META_COLORS[resolvedTheme]);
  }
}

export function subscribeSystemTheme(
  onChange: (prefersDark: boolean) => void
): () => void {
  if (typeof window === 'undefined') return () => {};

  const notify = () => {
    onChange(getSystemPrefersDark());
  };

  const mediaQuery =
    typeof window.matchMedia === 'function'
      ? window.matchMedia('(prefers-color-scheme: dark)')
      : null;

  const handleMediaChange = (event: MediaQueryListEvent) => {
    if (typeof window.__GIRO_ANDROID_DARK__ === 'boolean') {
      window.__GIRO_ANDROID_DARK__ = event.matches;
    }
    onChange(event.matches);
  };

  const handleNativeEvent = (event: Event) => {
    const detail = (event as CustomEvent<{ dark?: boolean }>).detail;
    if (typeof detail?.dark === 'boolean') {
      window.__GIRO_ANDROID_DARK__ = detail.dark;
      onChange(detail.dark);
      return;
    }
    notify();
  };

  const handleVisibility = () => {
    if (document.visibilityState === 'visible') {
      notify();
    }
  };

  if (mediaQuery) {
    if (typeof mediaQuery.addEventListener === 'function') {
      mediaQuery.addEventListener('change', handleMediaChange);
    } else if (typeof mediaQuery.addListener === 'function') {
      mediaQuery.addListener(handleMediaChange);
    }
  }

  window.addEventListener(SYSTEM_THEME_EVENT, handleNativeEvent);
  document.addEventListener('visibilitychange', handleVisibility);

  return () => {
    if (mediaQuery) {
      if (typeof mediaQuery.removeEventListener === 'function') {
        mediaQuery.removeEventListener('change', handleMediaChange);
      } else if (typeof mediaQuery.removeListener === 'function') {
        mediaQuery.removeListener(handleMediaChange);
      }
    }
    window.removeEventListener(SYSTEM_THEME_EVENT, handleNativeEvent);
    document.removeEventListener('visibilitychange', handleVisibility);
  };
}
