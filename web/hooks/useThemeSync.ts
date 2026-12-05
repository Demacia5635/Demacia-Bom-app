import { useCallback, useSyncExternalStore } from 'react';
import { applyTheme, DEFAULT_THEME, isThemeId, themeInfo, type ThemeId } from '../../shared/theme/themes';

/**
 * The website's colour theme: one shared value (the browser's saved
 * preference) instead of a copy per component. index.html sets the body
 * classes before React loads, so a light-theme user sees no dark flash; this
 * module keeps them in step after that (also with other tabs).
 *
 * The stored value is the theme id (shared/theme/themes.ts). "light" and
 * "dark" were the only values before the picker, and are still those
 * themes' ids, so saved choices carry over.
 */
const STORAGE_KEY = 'theme-preference';
const CHANGE_EVENT = 'theme-changed';

function readTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return isThemeId(saved) ? saved : DEFAULT_THEME;
  } catch {
    return DEFAULT_THEME; // storage blocked: the default
  }
}

function subscribe(onChange: () => void): () => void {
  window.addEventListener(CHANGE_EVENT, onChange);
  window.addEventListener('storage', onChange);
  return () => {
    window.removeEventListener(CHANGE_EVENT, onChange);
    window.removeEventListener('storage', onChange);
  };
}

// Once for the page: the body follows the preference, including a change
// made in another tab.
if (typeof window !== 'undefined') {
  applyTheme(readTheme());
  subscribe(() => applyTheme(readTheme()));
}

export function useThemeSync() {
  const theme = useSyncExternalStore(subscribe, readTheme, () => DEFAULT_THEME);

  const setTheme = useCallback((next: ThemeId) => {
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      /* not remembered: still switch for this page */
    }
    applyTheme(next);
    window.dispatchEvent(new CustomEvent(CHANGE_EVENT));
  }, []);

  /** Whether the theme is built on the light look (what the light/dark class choices follow). */
  const isLight = themeInfo(theme).base === 'light';

  return { theme, setTheme, isLight };
}
