// Token values for code that cannot use CSS variables directly (Chart.js draws on a canvas).
// Re-reads them when the theme changes so charts redraw in the new colours.
import { useEffect, useState } from 'react';

const NAMES = ['ink', 'muted', 'border', 'surface', 'primary', 'accent', 'green-1', 'green-2', 'track', 'sand-bar', 'low', 'warn-ink', 'wx-sun-c2', 'wx-partly-ink'];

const camel = (name) => name.replace(/-(\w)/g, (_, c) => c.toUpperCase());

function read() {
  const style = getComputedStyle(document.documentElement);
  return Object.fromEntries(NAMES.map((name) => [camel(name), style.getPropertyValue(`--${name}`).trim()]));
}

/** { ink, muted, border, surface, primary, accent, green1, green2, track, sandBar, low, warnInk, wxSunC2, wxPartlyInk } */
export function useTokens() {
  const [tokens, setTokens] = useState(read);

  useEffect(() => {
    const observer = new MutationObserver(() => setTokens(read()));
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
    return () => observer.disconnect();
  }, []);

  return tokens;
}
