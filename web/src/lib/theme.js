// Light/dark theme. The choice ('system' | 'light' | 'dark') is kept in localStorage and
// applied as data-theme on <html>; index.html applies it before the first paint.
import { useEffect, useState } from 'react';

const KEY = 'theme';
const media = () => window.matchMedia('(prefers-color-scheme: dark)');

export const readThemeMode = () => {
  const saved = localStorage.getItem(KEY);
  return saved === 'light' || saved === 'dark' ? saved : 'system';
};

const resolve = (mode) => (mode === 'dark' || (mode === 'system' && media().matches) ? 'dark' : 'light');

export function applyTheme(mode) {
  const theme = resolve(mode);
  const root = document.documentElement;
  if (root.dataset.theme === theme) return;
  // Cross-fade the whole page between themes where the browser supports it.
  const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (document.startViewTransition && !calm && root.dataset.theme) {
    document.startViewTransition(() => { root.dataset.theme = theme; });
  } else {
    root.dataset.theme = theme;
  }
}

/** [mode, setMode]: the saved choice, applied to the page and followed when the OS theme changes. */
export function useThemeMode() {
  const [mode, setMode] = useState(readThemeMode);

  useEffect(() => {
    applyTheme(mode);
    if (mode === 'system') localStorage.removeItem(KEY);
    else localStorage.setItem(KEY, mode);
    if (mode !== 'system') return undefined;
    const query = media();
    const follow = () => applyTheme('system');
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, [mode]);

  return [mode, setMode];
}
