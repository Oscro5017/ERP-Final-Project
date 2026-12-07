// Light/dark theme. The choice ('system' | 'light' | 'dark') is kept in localStorage and
// applied as data-theme on <html>; index.html applies it before the first paint.
import { useEffect, useSyncExternalStore } from 'react';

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

// One shared choice, so the Settings page can change it while the app shell keeps it applied.
let current = readThemeMode();
const listeners = new Set();

export function setThemeMode(mode) {
  current = mode;
  if (mode === 'system') localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, mode);
  listeners.forEach((listener) => listener());
}

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** [mode, setMode]: the saved choice ('system' | 'light' | 'dark'). */
export function useThemeMode() {
  const mode = useSyncExternalStore(subscribe, () => current);
  return [mode, setThemeMode];
}

/** Mount once in the app shell: applies the choice and follows the OS theme while it is 'system'. */
export function useAppliedTheme() {
  const [mode] = useThemeMode();
  useEffect(() => {
    applyTheme(mode);
    if (mode !== 'system') return undefined;
    const query = media();
    const follow = () => applyTheme('system');
    query.addEventListener('change', follow);
    return () => query.removeEventListener('change', follow);
  }, [mode]);
}
