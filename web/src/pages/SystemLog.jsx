import { useCallback, useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, Bot, ChevronDown, Filter, User, X } from 'lucide-react';
import { api } from '../lib/api';
import { buttonClass, Card, ChipGroup, PageHeader } from '../components/ui';

const pageSize = 50;
const sources = [['', 'ทั้งหมด'], ['request', 'ที่มีคนสั่ง'], ['job', 'ระบบทำเอง']];
const actionWords = { create: 'สร้าง', update: 'แก้ไข', void: 'ยกเลิก', delete: 'ลบ', status: 'เปลี่ยนสถานะ' };
const entityWords = { activities: 'กิจกรรม', crop_cycles: 'รอบปลูก', products: 'สินค้า', finance_entries: 'รายการรับ-จ่าย', tables: 'โต๊ะปลูก' };
const ENTITY = /^[a-z_]+-[0-9]+$/;
const timeFormat = new Intl.DateTimeFormat('th-TH', { hour: '2-digit', minute: '2-digit' });
const dayFormat = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
// How a weather job ran: on its schedule, or catching up on days it missed. Keyed by the job label the backend logs.
const WEATHER_RUN = {
  'weather sync': 'ตามเวลาที่ตั้งไว้',
  'forecast snapshot': 'ตามเวลาที่ตั้งไว้',
  'weather catch-up': 'ดึงย้อนหลัง',
  'startup forecast snapshot': 'ตอนเปิดระบบ',
};

const dayKey = (date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

/** "วันนี้" / "เมื่อวาน" or the full Thai date. */
function dayTitle(date) {
  const now = new Date();
  if (dayKey(date) === dayKey(now)) return 'วันนี้';
  const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
  if (dayKey(date) === dayKey(yesterday)) return 'เมื่อวาน';
  return dayFormat.format(date);
}

/** Events arrive newest first, so each day is one run of neighbours. */
function groupByDay(events) {
  const groups = [];
  for (const event of events) {
    const date = new Date(event.created_at);
    const key = dayKey(date);
    const last = groups[groups.length - 1];
    if (last?.key === key) last.events.push(event);
    else groups.push({ key, date, events: [event] });
  }
  return groups;
}

function changeText(change) {
  if (change.action === 'status') return `${change.status_from} → ${change.status_to}`;
  if (change.action === 'update' && change.field_labels.length) return `แก้ไข ${change.field_labels.join(', ')}`;
  return actionWords[change.action] || change.action;
}

/** "ไปดู": opens the page that shows the changed record; the page scrolls to it and marks it. */
export function GoLink({ to, small = false, className = '' }) {
  return (
    <Link
      to={to}
      className={`inline-flex shrink-0 items-center gap-1 rounded-full border border-line bg-surface font-semibold text-accent shadow-raised hover:bg-track ${small ? 'min-h-8 px-3 text-xs' : 'min-h-9 px-3.5 text-[13px]'} ${className}`}
    >
      ไปดู <ArrowUpRight size={small ? 13 : 14} aria-hidden="true" />
    </Link>
  );
}

function EventRow({ event }) {
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState(null);
  const [error, setError] = useState('');
  const isJob = event.source === 'job';
  const Icon = isJob ? Bot : User;

  const toggle = async () => {
    setOpen((value) => !value);
    if (detail || !event.change_count) return;
    try {
      setDetail(await api(`/system-events/${event.id}`));
    } catch (exc) {
      setError(exc.message);
    }
  };

  return (
    <li className={`flex flex-col rounded-tile border border-line bg-track/40 ${open ? 'col-span-full' : ''}`}>
      <button type="button" onClick={toggle} aria-expanded={open} className="flex min-w-0 flex-1 flex-col gap-1 rounded-t-tile p-3 pb-1.5 text-left hover:bg-track/60">
        <span className="flex items-start gap-2.5">
          <span className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${event.status !== 'ok' ? 'bg-rose-100 text-low' : isJob ? 'bg-insight text-insight-ink' : 'bg-green-1 text-ink'}`}>
            <Icon size={14} aria-hidden="true" />
          </span>
          <span className="min-w-0 flex-1 pt-0.5 text-sm leading-snug">
            <span title={event.title} className="line-clamp-2 font-semibold">{event.title}</span>
            {event.status !== 'ok' && <span className="text-xs font-semibold text-low">ไม่สำเร็จ{event.error ? ` (${event.error})` : ''}</span>}
          </span>
          {event.change_count > 0 && <ChevronDown size={18} aria-hidden="true" className={`mt-1.5 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />}
        </span>
        <span title={event.summary.join(' · ')} className="line-clamp-2 text-xs text-ink/80">{event.summary.join(' · ')}</span>
      </button>
      <div className="mt-auto flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5 px-3 pb-2.5 text-[11px] text-muted">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {WEATHER_RUN[event.action] && (
            <span className="inline-flex rounded-full bg-insight px-2 py-0.5 text-[11px] font-semibold text-insight-ink">{WEATHER_RUN[event.action]}</span>
          )}
          <span>{timeFormat.format(new Date(event.created_at))} น. · {isJob ? 'ระบบทำเอง' : event.username || 'ไม่ทราบผู้ใช้'}</span>
        </span>
        {event.link && <GoLink to={event.link} small />}
      </div>
      {open && event.change_count > 0 && (
        <div className="px-3 pb-3">
          {error && <p className="m-0 text-sm text-low">{error}</p>}
          {!detail && !error && <p className="m-0 text-sm text-muted">กำลังโหลด…</p>}
          {detail && (
            <table className="w-full text-left text-[13px]">
              <thead className="text-xs text-muted">
                <tr><th className="py-1 pr-3 font-medium">ข้อมูล</th><th className="py-1 pr-3 font-medium">เลขที่</th><th className="py-1 pr-3 font-medium">สิ่งที่เกิดขึ้น</th><th className="py-1 font-medium"><span className="sr-only">ไปที่หน้า</span></th></tr>
              </thead>
              <tbody>
                {detail.changes.map((change) => (
                  <tr key={`${change.table}-${change.id}`} className="border-t border-line/70">
                    <td className="py-1.5 pr-3">{change.table_label}</td>
                    <td className="py-1.5 pr-3 tabular-nums text-muted">{change.id ?? '-'}</td>
                    <td className="py-1.5 pr-3">{changeText(change)}</td>
                    <td className="py-1 text-right">{change.link && <GoLink to={change.link} small />}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="m-0 mt-2 text-xs text-muted">คำสั่ง: <code>{event.action}</code></p>
        </div>
      )}
    </li>
  );
}

/** History of what the system changed: after each save, and what the scheduled jobs did. */
function SystemLog() {
  const [source, setSource] = useState('');
  // ?entity=activities-12 (from an activity card): only the events that touched that row.
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('entity') || '';
  const entity = ENTITY.test(requested) ? requested : '';
  const [events, setEvents] = useState([]);
  const [hasMore, setHasMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const load = useCallback(async (beforeId) => {
    setLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({ limit: String(pageSize) });
      if (source) params.set('source', source);
      if (entity) params.set('entity', entity);
      if (beforeId) params.set('before_id', String(beforeId));
      const page = await api(`/system-events?${params}`);
      setEvents((current) => (beforeId ? [...current, ...page] : page));
      setHasMore(page.length === pageSize);
    } catch (exc) {
      setError(exc.message);
    } finally {
      setLoading(false);
    }
  }, [source, entity]);

  useEffect(() => { load(); }, [load]);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title="บันทึกระบบ"
        description="ระบบเปลี่ยนอะไรไปบ้าง ทั้งตอนที่มีคนสั่งงานและตอนที่ระบบทำเองตามเวลา เก็บงานของระบบไว้ 1 ปี"
      >
        <button type="button" onClick={() => load()} className={buttonClass.secondary}>รีเฟรช</button>
      </PageHeader>
      <ChipGroup label="แสดง" options={sources} value={source} onChange={setSource} />
      {entity && (
        <p className="m-0 flex flex-wrap items-center gap-2 rounded-tile bg-insight px-4 py-2.5 text-sm text-insight-ink">
          <Filter size={15} aria-hidden="true" />
          เฉพาะที่เกี่ยวกับ{entityWords[entity.split('-')[0]] || 'ข้อมูล'} เลขที่ {entity.split('-')[1]}
          <button type="button" onClick={() => setSearchParams({})} className="ml-auto inline-flex min-h-8 items-center gap-1 rounded-full px-3 text-[13px] font-semibold hover:bg-surface/60">
            <X size={14} aria-hidden="true" />ดูทั้งหมด
          </button>
        </p>
      )}
      {error && <p className="m-0 rounded-tile bg-rose-50 p-3 text-sm text-low">{error}</p>}
      <Card className="overflow-hidden">
        {events.length === 0 && !loading
          ? <p className="m-0 px-5 py-10 text-center text-sm text-muted">ยังไม่มีบันทึก</p>
          : groupByDay(events).map((group) => (
            <section key={group.key} aria-label={dayTitle(group.date)}>
              <h2 className="m-0 flex items-baseline justify-between gap-3 border-b border-line bg-track/60 px-4 py-2 text-sm font-semibold sm:px-5">
                {dayTitle(group.date)}
                <span className="text-xs font-normal text-muted">{group.events.length} รายการ</span>
              </h2>
              <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(13.5rem,1fr))] gap-2.5 p-3">{group.events.map((event) => <EventRow key={event.id} event={event} />)}</ul>
            </section>
          ))}
        {loading && <p className="m-0 px-5 py-4 text-center text-sm text-muted">กำลังโหลด…</p>}
      </Card>
      {hasMore && !loading && (
        <button type="button" onClick={() => load(events[events.length - 1].id)} className={`${buttonClass.secondary} self-center`}>โหลดเพิ่ม</button>
      )}
    </div>
  );
}

export default SystemLog;
