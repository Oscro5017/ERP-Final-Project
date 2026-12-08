import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, X } from 'lucide-react';
import { api, SYSTEM_EVENT } from '../lib/api';

const lastJobKey = 'organic_farm_last_job_event';
const showFor = 8000;
const maxShown = 3;

/**
 * Small notices of what the system did: right after a save ("also cut seed stock, made 2 tasks"),
 * and once after opening the app, what the scheduled jobs did meanwhile. The full list is /system-log.
 */
function SystemNotices() {
  const [notices, setNotices] = useState([]);
  const timers = useRef({});

  const dismiss = useCallback((key) => {
    clearTimeout(timers.current[key]);
    delete timers.current[key];
    setNotices((current) => current.filter((notice) => notice.key !== key));
  }, []);

  const push = useCallback((notice) => {
    setNotices((current) => [...current.filter((item) => item.key !== notice.key), notice].slice(-maxShown));
    clearTimeout(timers.current[notice.key]);
    timers.current[notice.key] = setTimeout(() => dismiss(notice.key), showFor);
  }, [dismiss]);

  useEffect(() => {
    const onEvent = async ({ detail }) => {
      try {
        const event = await api(`/system-events/${detail.id}`);
        push({ key: `event-${event.id}`, title: event.title, lines: event.summary, error: event.status !== 'ok', link: event.link });
      } catch {
        // A notice is a nicety; the save itself already succeeded.
      }
    };
    window.addEventListener(SYSTEM_EVENT, onEvent);
    return () => window.removeEventListener(SYSTEM_EVENT, onEvent);
  }, [push]);

  useEffect(() => {
    let cancelled = false;
    const lastSeen = Number(localStorage.getItem(lastJobKey) || 0);
    api(`/system-events?source=job&limit=20${lastSeen ? `&after_id=${lastSeen}` : ''}`)
      .then((events) => {
        if (cancelled || !events.length) return;
        localStorage.setItem(lastJobKey, String(events[0].id));
        if (!lastSeen) return; // first visit on this browser: start counting from now
        const failed = events.filter((event) => event.status !== 'ok').length;
        const titles = [...new Set(events.map((event) => event.title))];
        push({
          key: 'away',
          title: `ระหว่างที่ไม่ได้เปิดแอป ระบบทำงานอัตโนมัติ ${events.length} ครั้ง`,
          lines: [...titles.slice(0, 4), ...(failed ? [`มี ${failed} ครั้งที่ไม่สำเร็จ`] : [])],
          error: failed > 0,
        });
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [push]);

  useEffect(() => () => Object.values(timers.current).forEach(clearTimeout), []);

  if (!notices.length) return null;
  return (
    <div aria-live="polite" className="pointer-events-none fixed right-4 bottom-24 z-[65] flex w-[min(360px,calc(100vw-2rem))] flex-col gap-2.5 sm:right-6">
      {notices.map((notice) => (
        <div key={notice.key} role="status" className="rise-in pointer-events-auto rounded-[18px] border border-line bg-surface p-3.5 text-sm text-ink shadow-card">
          <div className="flex items-start gap-2.5">
            <span className={`mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${notice.error ? 'bg-rose-100 text-low' : 'bg-insight text-insight-ink'}`}>
              <Bot size={15} aria-hidden="true" />
            </span>
            <div className="min-w-0 flex-1">
              <p className="m-0 font-semibold">{notice.title}</p>
              {notice.lines.length > 0 && (
                <ul className="m-0 mt-1 list-none space-y-0.5 p-0 text-[13px] text-muted">
                  {notice.lines.slice(0, 5).map((line) => <li key={line}>{line}</li>)}
                </ul>
              )}
              <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[13px] font-semibold">
                {notice.link && <Link to={notice.link} onClick={() => dismiss(notice.key)} className="text-accent hover:underline">ไปดูที่หน้านั้น</Link>}
                <Link to="/system-log" onClick={() => dismiss(notice.key)} className="text-accent hover:underline">ดูบันทึกระบบ</Link>
              </div>
            </div>
            <button type="button" aria-label="ปิดการแจ้งเตือน" onClick={() => dismiss(notice.key)} className="-m-1 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-muted hover:bg-track">
              <X size={15} aria-hidden="true" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
}

export default SystemNotices;
