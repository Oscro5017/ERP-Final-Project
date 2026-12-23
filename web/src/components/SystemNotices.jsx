import { useCallback, useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Bot, CircleCheck, TriangleAlert, X } from 'lucide-react';
import Modal from './Modal';
import { api, SYSTEM_EVENT } from '../lib/api';
import { consumeFreshAuto, consumeMuted, muteNextEvent } from '../lib/freshAuto';

const lastJobKey = 'organic_farm_last_job_event';
const showFor = 8000;
const maxShown = 3;

/**
 * Small notices of what the system did: right after a save ("also cut seed stock, made 2 tasks"),
 * and once after opening the app, what the scheduled jobs did meanwhile. The full list is /system-log.
 */
function SystemNotices() {
  const [notices, setNotices] = useState([]);
  const [result, setResult] = useState(null);
  const navigate = useNavigate();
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
      const fresh = consumeFreshAuto();
      if (consumeMuted()) return;
      try {
        const event = await api(`/system-events/${detail.id}`);
        const notice = { id: event.id, key: `event-${event.id}`, title: event.title, lines: event.summary || [], error: event.status !== 'ok', link: event.link, undo: event.undo };
        if (fresh) setResult(notice);
        else push(notice);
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

  const resultDialog = <ResultDialog result={result} onClose={() => setResult(null)} onChange={setResult} onRefresh={() => navigate(0)} />;
  if (!notices.length) return resultDialog;
  return (
    <>
    {resultDialog}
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
    </>
  );
}

/**
 * What the system just did, shown after the user chose "ให้ระบบจัดการ": one step per thing it changed, in order.
 * Everything is shown at once because the work is already done. When the system's extras can be taken back
 * (income, a closed order, tasks), the dialog offers it, after asking, and shows what stays.
 */
function ResultDialog({ result, onClose, onChange, onRefresh }) {
  const [phase, setPhase] = useState('idle'); // idle | confirm | working
  const [error, setError] = useState('');
  useEffect(() => { setPhase('idle'); setError(''); }, [result?.id]);

  const undo = result?.undo;
  const canUndo = undo && (undo.status === 'available' || undo.status === 'partial');
  const undone = Boolean(result?.wasUndone) || undo?.status === 'done';
  const lines = result?.lines.slice(0, 6) || [];

  // The page behind the dialog was loaded before the undo, so reload it once the person is done reading.
  const finish = () => {
    const reload = result?.wasUndone;
    onClose();
    if (reload) onRefresh();
  };

  const runUndo = async () => {
    setPhase('working');
    setError('');
    muteNextEvent(true);
    try {
      const next = await api(`/system-events/${result.id}/undo`, { method: 'POST' });
      onChange({ ...result, undo: next.undo, wasUndone: true });
      setPhase('idle');
    } catch (err) {
      setError(err.message);
      setPhase('idle');
    } finally {
      muteNextEvent(false);
    }
  };

  return (
    <Modal isOpen={Boolean(result)} title={undone ? 'ย้อนกลับแล้ว' : result?.title || ''} onClose={finish}>
      {result && (
        <div className="space-y-4 text-sm">
          {result.error && <p role="alert" className="m-0 rounded-tile bg-rose-100 px-3 py-2.5 text-low">ระบบทำไม่สำเร็จ ไม่มีข้อมูลถูกเปลี่ยน</p>}
          {undone && <p role="status" className="m-0 rounded-tile bg-green-1 px-3 py-2.5 text-ink">ย้อนกลับสิ่งที่ระบบทำเพิ่มให้แล้ว ส่วนที่คุณสั่งไว้ยังอยู่ตามเดิม และบันทึกไว้ในบันทึกระบบ</p>}
          {undo?.status === 'blocked' && !undone && <p className="m-0 rounded-tile bg-sand px-3 py-2.5 text-sand-ink">{undo.reason}</p>}
          {undo?.kept?.length > 0 && (undone || undo.status === 'partial') && <p className="m-0 rounded-tile bg-sand px-3 py-2.5 text-sand-ink">{undo.kept.join(' · ')}</p>}
          {undone && <p className="m-0 text-muted">สิ่งที่ระบบทำไว้ก่อนย้อนกลับ</p>}
          <ol className={`m-0 list-none p-0 ${undone ? 'opacity-60' : ''}`}>
            {[...lines, 'บันทึกในบันทึกระบบแล้ว'].map((line, index, all) => (
              <li key={line} className="relative flex items-start gap-3 pb-3.5 last:pb-0">
                {index < all.length - 1 && <span aria-hidden="true" className="absolute top-7 bottom-0 left-[13px] w-0.5 bg-line" />}
                <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${result.error ? 'bg-rose-100 text-low' : 'bg-green-1 text-accent'}`}>
                  {result.error ? <TriangleAlert size={15} aria-hidden="true" /> : <CircleCheck size={16} aria-hidden="true" />}
                </span>
                <span className={`pt-0.5 ${index === all.length - 1 ? 'text-muted' : 'font-semibold'}`}>{line}</span>
              </li>
            ))}
          </ol>
          {phase === 'confirm' && (
            <div role="alertdialog" aria-label="ยืนยันการย้อนกลับ" className="space-y-2.5 rounded-tile border border-low p-3">
              <p className="m-0 font-semibold">ย้อนกลับสิ่งที่ระบบทำเพิ่มให้?</p>
              <ul className="m-0 list-disc pl-5">{undo.items.map((item) => <li key={item}>{item}</li>)}</ul>
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={runUndo} className="min-h-11 rounded-full border border-low px-5 font-semibold text-low">ย้อนกลับ</button>
                <button type="button" onClick={() => setPhase('idle')} className="min-h-11 rounded-full border border-line px-5 font-semibold">ไม่ย้อน</button>
              </div>
            </div>
          )}
          {error && <p role="alert" className="m-0 rounded-tile bg-rose-100 px-3 py-2.5 text-low">ย้อนกลับไม่สำเร็จ: {error}</p>}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap gap-x-4 gap-y-1 font-semibold">
              {result.link && <Link to={result.link} onClick={onClose} className="text-accent hover:underline">ไปดูที่หน้านั้น</Link>}
              <Link to="/system-log" onClick={onClose} className="text-accent hover:underline">ดูบันทึกระบบ</Link>
            </div>
            <div className="flex flex-wrap gap-2">
              {canUndo && phase !== 'confirm' && (
                <button type="button" disabled={phase === 'working'} onClick={() => setPhase('confirm')} className="min-h-11 rounded-full border border-low px-5 font-semibold text-low disabled:opacity-60">
                  {undo.status === 'partial' ? 'ย้อนกลับบางส่วน' : 'ย้อนกลับ'}
                </button>
              )}
              <button type="button" onClick={finish} className="min-h-11 rounded-full bg-primary px-5 font-semibold text-on-primary">เข้าใจแล้ว</button>
            </div>
          </div>
        </div>
      )}
    </Modal>
  );
}

export default SystemNotices;
