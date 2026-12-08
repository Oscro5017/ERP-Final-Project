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
const timeFormat = new Intl.DateTimeFormat('th-TH', { dateStyle: 'medium', timeStyle: 'short' });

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
    <li className="border-b border-line last:border-b-0">
      <div className="flex items-start hover:bg-track/60">
      <button type="button" onClick={toggle} aria-expanded={open} className="flex min-w-0 flex-1 items-start gap-3 py-3.5 pl-4 text-left sm:pl-5">
        <span className={`mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${event.status !== 'ok' ? 'bg-rose-100 text-low' : isJob ? 'bg-insight text-insight-ink' : 'bg-green-1 text-ink'}`}>
          <Icon size={16} aria-hidden="true" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-baseline gap-x-2">
            <span className="font-semibold">{event.title}</span>
            {event.status !== 'ok' && <span className="text-xs font-semibold text-low">ไม่สำเร็จ{event.error ? ` (${event.error})` : ''}</span>}
          </span>
          <span className="block text-xs text-muted">
            {timeFormat.format(new Date(event.created_at))} · {isJob ? 'ระบบทำตามเวลา' : event.username || 'ไม่ทราบผู้ใช้'}
          </span>
          <span className="mt-1 block text-[13px] text-ink/80">{event.summary.join(' · ')}</span>
        </span>
        {event.change_count > 0 && <ChevronDown size={18} aria-hidden="true" className={`mt-1 shrink-0 text-muted transition-transform ${open ? 'rotate-180' : ''}`} />}
      </button>
      {event.link
        ? <GoLink to={event.link} className="mt-3 mr-4 sm:mr-5" />
        : <span className="w-4 sm:w-5" />}
      </div>
      {open && event.change_count > 0 && (
        <div className="px-4 pb-4 sm:pl-[68px] sm:pr-5">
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
          : <ul className="m-0 list-none p-0">{events.map((event) => <EventRow key={event.id} event={event} />)}</ul>}
        {loading && <p className="m-0 px-5 py-4 text-center text-sm text-muted">กำลังโหลด…</p>}
      </Card>
      {hasMore && !loading && (
        <button type="button" onClick={() => load(events[events.length - 1].id)} className={`${buttonClass.secondary} self-center`}>โหลดเพิ่ม</button>
      )}
    </div>
  );
}

export default SystemLog;
