import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';

const waitFor = 6000;
const every = 150;

/**
 * Links from the system log end in ?focus=<table>-<id>. Once the page has drawn that row
 * (`data-focus` on it), scroll it into view and flash a ring around it.
 */
export function useFocusTarget() {
  const location = useLocation();
  useEffect(() => {
    const focus = new URLSearchParams(location.search).get('focus');
    if (!focus) return undefined;
    let timer;
    let flashTimer;
    const started = Date.now();
    const look = () => {
      const target = document.querySelector(`[data-focus="${CSS.escape(focus)}"]`);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.classList.remove('focus-flash');
        void target.offsetWidth; // restart the animation when the same row is opened twice
        target.classList.add('focus-flash');
        flashTimer = setTimeout(() => target.classList.remove('focus-flash'), 3000);
      } else if (Date.now() - started < waitFor) {
        timer = setTimeout(look, every);
      }
    };
    look();
    return () => { clearTimeout(timer); clearTimeout(flashTimer); };
  }, [location.pathname, location.search]);
}
