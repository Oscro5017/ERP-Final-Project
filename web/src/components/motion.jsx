// Light motion helpers. They run in the viewer's browser (not on the farm board) and only
// change text, opacity or transform, so they stay cheap on old phones. Reduced motion skips them.
import { useEffect, useRef, useState } from 'react';

export const prefersReducedMotion = () => typeof window !== 'undefined'
  && Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);

const defaultFormat = (value) => Math.round(value).toLocaleString('th-TH');

/**
 * A number that counts up to `value` when it first shows, and glides to a new value when it changes.
 * Screen readers get the final number only. A value that is not a number is shown as is.
 */
export function CountUp({ value, format = defaultFormat, duration = 750, className }) {
  const isNumber = Number.isFinite(value);
  const [shown, setShown] = useState(() => (isNumber && prefersReducedMotion() ? value : 0));
  const current = useRef(shown);

  useEffect(() => {
    if (!isNumber) return undefined;
    if (prefersReducedMotion()) {
      current.current = value;
      setShown(value);
      return undefined;
    }
    const from = current.current;
    const started = performance.now();
    let frame;
    const step = (now) => {
      const progress = Math.min(1, (now - started) / duration);
      const next = from + (value - from) * (1 - (1 - progress) ** 3);
      current.current = next;
      setShown(next);
      if (progress < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [isNumber, value, duration]);

  if (!isNumber) return <span className={className}>{value ?? '—'}</span>;
  return (
    <span className={className}>
      <span aria-hidden="true">{format(shown)}</span>
      <span className="sr-only">{format(value)}</span>
    </span>
  );
}

/** Style for the nth item of a list that rises in one after another (capped so long lists don't drag). */
export const stagger = (index, step = 40, max = 480) => ({ animationDelay: `${Math.min(index * step, max)}ms` });

/** Dark green brand screen for a moment on the first open of a browser session, then it fades away. */
export function Splash() {
  const [show, setShow] = useState(() => {
    try {
      return !prefersReducedMotion() && !sessionStorage.getItem('splash-shown');
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (!show) return undefined;
    try { sessionStorage.setItem('splash-shown', '1'); } catch { /* private mode: show every time */ }
    const timer = window.setTimeout(() => setShow(false), 1200);
    return () => window.clearTimeout(timer);
  }, [show]);

  if (!show) return null;
  return (
    <div aria-hidden="true" className="splash pointer-events-none fixed inset-0 z-[70] flex flex-col items-center justify-center gap-4 bg-nav">
      <span className="splash-mark flex h-20 w-20 items-center justify-center rounded-full bg-nav-active font-display text-4xl font-bold text-nav-active-ink">บ</span>
      <span className="splash-name font-display text-xl font-bold text-nav-ink">บ้านผักสดฟาร์ม</span>
    </div>
  );
}
