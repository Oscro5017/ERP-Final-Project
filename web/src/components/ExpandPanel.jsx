// A card that lifts off the page, like an app opening from its icon: the panel grows out of the
// element that was clicked and closing shrinks it back into that element. The clicked card stays where
// it is the whole time. Behind the panel a see-through sheet in the page colour covers the whole screen,
// so the page fades to its outline. It is a plain colour, not a blur, so it costs next to nothing.
// Only transform and opacity animate, so the GPU does the work (no repaint per frame).
// Reduced motion gets a plain fade.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { prefersReducedMotion } from './motion';

const OPEN = { duration: 560, easing: 'cubic-bezier(0.2, 0.9, 0.24, 1)' };
const CLOSE = { duration: 420, easing: 'cubic-bezier(0.4, 0, 0.6, 0.25)' };
const SCRIM_MS = 340;

const focusableSelector = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

/** The transform that lays `panel` over `from` (both DOMRects). Corners scale with it, which reads fine at this speed. */
const fromRect = (panel, from) => `translate(${from.left - panel.left}px, ${from.top - panel.top}px) scale(${from.width / panel.width}, ${from.height / panel.height})`;

/** A usable rect for the origin element, or null when it is gone or off screen. */
function originRect(element) {
  if (!element?.isConnected) return null;
  const rect = element.getBoundingClientRect();
  if (!rect.width || !rect.height || rect.bottom < 0 || rect.top > window.innerHeight) return null;
  return rect;
}

/**
 * Where the panel sits: the content column right of the menu (or `zone()` when given), cut to the
 * viewport. The sheet behind it still covers the whole screen.
 */
function zoneArea(zone) {
  const element = zone?.() || document.querySelector('main')?.parentElement;
  const rect = element?.getBoundingClientRect();
  if (!rect) return { left: 0, top: 0, width: window.innerWidth, height: window.innerHeight };
  const left = Math.max(0, rect.left);
  const top = Math.max(0, rect.top);
  return {
    left,
    top,
    width: Math.min(window.innerWidth, rect.right) - left,
    height: Math.min(window.innerHeight, rect.bottom) - top,
  };
}

/**
 * open: show it. origin: () => the element it grows from (read again on close, so it can change).
 * onClose: called after the closing animation. zone: () => the element whose area to cover.
 * children: nodes, or (close) => nodes for content that closes the panel itself.
 * className sizes the panel (max width, h-full for a panel that fills the area). surface is its
 * background: bg-bg for a panel full of cards, so they read as on a page.
 */
function ExpandPanel({ open, origin, zone, onClose, label, children, className = 'max-w-xl', surface = 'bg-surface' }) {
  const [, setResized] = useState(0);
  const panelRef = useRef(null);
  const contentRef = useRef(null);
  const scrimRef = useRef(null);
  const closing = useRef(false);
  const returnFocus = useRef(null);

  const close = useCallback(() => {
    if (closing.current || !panelRef.current) return;
    closing.current = true;
    const panel = panelRef.current;
    const rect = originRect(origin?.());
    const reduced = prefersReducedMotion();
    const animations = [];
    if (rect && !reduced) {
      // Fades out over the last stretch, so it lands on the card instead of popping into it.
      animations.push(panel.animate([
        { transform: 'none', opacity: 1 },
        { opacity: 1, offset: 0.72 },
        { transform: fromRect(panel.getBoundingClientRect(), rect), opacity: 0 },
      ], { ...CLOSE, fill: 'forwards' }));
      animations.push(contentRef.current.animate([{ opacity: 1 }, { opacity: 0, offset: 0.45 }, { opacity: 0 }], { duration: CLOSE.duration, fill: 'forwards' }));
    } else {
      animations.push(panel.animate([{ opacity: 1 }, { opacity: 0, transform: 'scale(0.98)' }], { duration: reduced ? 1 : 220, fill: 'forwards' }));
    }
    animations.push(scrimRef.current.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 1 : CLOSE.duration, fill: 'forwards' }));
    Promise.all(animations.map((animation) => animation.finished)).catch(() => {}).finally(() => {
      onClose?.();
      // Focus goes back to whatever opened the panel (the card), if it is still on the page.
      if (returnFocus.current?.isConnected) returnFocus.current.focus({ preventScroll: true });
    });
  }, [origin, onClose]);

  // Grow out of the origin before the first paint.
  useLayoutEffect(() => {
    if (!open) return undefined;
    closing.current = false;
    returnFocus.current = document.activeElement;
    const panel = panelRef.current;
    const rect = originRect(origin?.());
    const reduced = prefersReducedMotion();
    if (rect && !reduced) {
      // Starts see-through over the card, so the card seems to turn into the panel.
      panel.animate([
        { transform: fromRect(panel.getBoundingClientRect(), rect), opacity: 0 },
        { opacity: 1, offset: 0.16 },
        { transform: 'none', opacity: 1 },
      ], OPEN);
      contentRef.current.animate([{ opacity: 0 }, { opacity: 0, offset: 0.28 }, { opacity: 1 }], { duration: OPEN.duration, easing: 'ease-out' });
    } else {
      panel.animate([{ opacity: 0, transform: 'scale(0.98)' }, { opacity: 1, transform: 'none' }], { duration: reduced ? 1 : 240 });
    }
    scrimRef.current.animate([{ opacity: 0 }, { opacity: 1 }], { duration: reduced ? 1 : SCRIM_MS, easing: 'ease-out' });
    panel.focus({ preventScroll: true });

    // The page stays put behind the panel, and the scrollbar keeps its gutter so the area does not shift.
    const root = document.documentElement;
    const previous = { overflow: root.style.overflow, gutter: root.style.scrollbarGutter };
    root.style.scrollbarGutter = 'stable';
    root.style.overflow = 'hidden';
    const onResize = () => setResized((count) => count + 1);
    window.addEventListener('resize', onResize);
    return () => {
      root.style.overflow = previous.overflow;
      root.style.scrollbarGutter = previous.gutter;
      window.removeEventListener('resize', onResize);
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Escape closes; Tab stays inside. Both only while focus is in the panel, so a dialog opened on
  // top (confirm, automation prompt) keeps its own keys.
  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => {
      const panel = panelRef.current;
      if (!panel || !(panel.contains(document.activeElement) || document.activeElement === document.body)) return;
      // A Modal opened from inside the panel leaves focus here, so also check that the panel is the top dialog.
      const dialogs = document.querySelectorAll('[role="dialog"][aria-modal="true"]');
      if (dialogs[dialogs.length - 1] !== panel) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        close();
      } else if (event.key === 'Tab') {
        const items = [...panel.querySelectorAll(focusableSelector)].filter((item) => item.offsetParent !== null);
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        if (event.shiftKey && (document.activeElement === first || document.activeElement === panel)) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, close]);

  if (!open) return null;
  const area = zoneArea(zone);

  return createPortal(
    <>
      {/* w-screen, not inset-0: the page keeps its scrollbar gutter while locked, and the sheet covers that too. */}
      <div ref={scrimRef} aria-hidden="true" onClick={close} className="fixed inset-y-0 left-0 z-50 w-screen bg-scrim" />
      {/* Top-aligned, so a panel that grows (a form opening) extends down instead of jumping to re-centre. */}
      <div className="pointer-events-none fixed z-50 flex items-start justify-center p-3 sm:p-5" style={area}>
        <div
          ref={panelRef}
          role="dialog"
          aria-modal="true"
          aria-label={label}
          tabIndex={-1}
          // The global :focus-visible ring would outline the whole panel when it takes focus on open.
          style={{ outline: 'none' }}
          className={`pointer-events-auto relative flex max-h-full w-full origin-top-left flex-col overflow-hidden rounded-hero border border-line ${surface} text-ink shadow-lift outline-none will-change-transform ${className}`}
        >
          <div ref={contentRef} className="relative flex min-h-0 flex-1 flex-col">
            <button type="button" onClick={close} aria-label="ปิด" className="absolute top-4 right-4 z-10 inline-flex h-11 w-11 items-center justify-center rounded-full bg-track/70 text-muted transition-colors hover:bg-track hover:text-ink">
              <X size={20} aria-hidden="true" />
            </button>
            <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
              {typeof children === 'function' ? children(close) : children}
            </div>
          </div>
        </div>
      </div>
    </>,
    document.body,
  );
}

export default ExpandPanel;
