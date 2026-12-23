import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Lock, Plus } from 'lucide-react';
import { api } from '../lib/api';
import { Card, CardTitle, LegendDot, PageHeader, ShareBar, buttonClass } from '../components/ui';
import WeatherHero from '../components/WeatherHero';
import TaskWidget from '../components/TaskWidget';
import Toast from '../components/Toast';
import { CountUp } from '../components/motion';
import { formatMoney } from '../utils/format';
import { getLocalDateString, getRelativeDayLabel } from '../utils/dateUtils';
import { MASKED_NUMBER, MASKED_TEXT, readAmount } from '../utils/masking';

// Table status colours from UI_GUIDE 2: nursery green-1, bushing green-2, ready accent.
const stageParts = (byStatus = {}) => [
  { label: 'อนุบาล', value: byStatus.nursery ?? 0, color: 'var(--green-1)' },
  { label: 'สร้างพุ่ม', value: byStatus.bushed ?? 0, color: 'var(--green-2)' },
  { label: 'พร้อมเก็บเกี่ยว', value: (byStatus.ready_to_harvest ?? 0) + (byStatus.harvesting ?? 0), color: 'var(--accent)' },
];

const todayLong = () => new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(new Date());

/** Delay each card's entrance a little so the grid settles in order. */
const rise = (index) => ({ style: { animationDelay: `${index * 45}ms` } });

function Money({ amount }) {
  const { value, isMasked } = readAmount(amount);
  if (isMasked) return <span title="ปิดไว้สำหรับนักพัฒนา">{MASKED_NUMBER}</span>;
  return value === null ? '—' : <CountUp value={value} format={formatMoney} />;
}

function Dashboard() {
  const [summary, setSummary] = useState(null);
  const [freshness, setFreshness] = useState(null);
  const [forecast, setForecast] = useState([]);
  const [weatherState, setWeatherState] = useState({ loading: true, error: '' });
  const [insight, setInsight] = useState(undefined);
  const [tasks, setTasks] = useState(null);
  const [toast, setToast] = useState('');

  const showToast = useCallback((message) => {
    setToast(message);
    setTimeout(() => setToast(''), 3000);
  }, []);

  const loadWeather = useCallback(() => {
    setWeatherState({ loading: true, error: '' });
    api('/weather/forecast?days=7')
      .then((data) => { setForecast(data); setWeatherState({ loading: false, error: '' }); })
      .catch((error) => setWeatherState({ loading: false, error: error.message || 'โหลดพยากรณ์อากาศไม่สำเร็จ' }));
  }, []);

  useEffect(() => {
    let active = true;
    const keep = (setter) => (data) => { if (active) setter(data); };
    api('/dashboard/summary').then(keep(setSummary)).catch(() => {});
    api('/freshness/lots').then(keep(setFreshness)).catch(() => {});
    api('/insights?status=new&limit=1').then((data) => keep(setInsight)(data.items?.[0] ?? null)).catch(() => keep(setInsight)(null));
    api('/tasks?status=pending').then(keep(setTasks)).catch(() => keep(setTasks)([]));
    loadWeather();
    return () => { active = false; };
  }, [loadWeather]);

  const byStatus = summary?.crop_cycles_by_status;
  const parts = stageParts(byStatus);
  const activeCycles = parts.reduce((sum, part) => sum + part.value, 0);
  const ready = parts[2].value;

  const today = getLocalDateString();
  const dueTasks = (tasks ?? [])
    .filter((task) => task.due_date <= today)
    .sort((a, b) => b.due_date.localeCompare(a.due_date));
  const overdue = summary?.tasks_overdue ?? 0;
  const dueToday = summary?.tasks_due_today ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={todayLong()} title="ภาพรวมฟาร์ม">
        <Link to="/activities" className={buttonClass.primary}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
          บันทึกกิจกรรม
        </Link>
      </PageHeader>

      {freshness && (freshness.expired > 0 || freshness.expiring > 0) && (
        <Link to="/warehouse/fresh" className="rise-in flex items-center gap-2.5 rounded-[20px] bg-warn px-4 py-3 text-sm font-medium text-warn-ink transition-[filter] hover:brightness-[0.98]">
          <AlertTriangle size={17} aria-hidden="true" />
          ของสดหมดอายุ {freshness.expired} ล็อต · ใกล้หมดอายุ {freshness.expiring} ล็อต
          <span className="ml-auto shrink-0 whitespace-nowrap font-semibold">ดูของสด</span>
        </Link>
      )}

      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
        <div {...rise(0)} className="rise-in md:col-span-2 xl:row-span-2">
          <WeatherHero forecast={forecast} loading={weatherState.loading} error={weatherState.error} onRetry={loadWeather} className="h-full" />
        </div>

        <Card {...rise(1)} className="rise-in flex flex-col justify-between gap-3 p-5">
          <span className="text-sm text-muted">พร้อมเก็บเกี่ยว</span>
          <span className="font-display text-[52px] font-bold leading-none text-accent">
            {summary ? <CountUp value={ready} /> : '—'}
            <span className="text-base font-medium text-muted"> / {summary ? activeCycles : '—'} รอบที่ปลูกอยู่</span>
          </span>
          <ShareBar parts={parts} label="รอบปลูกตามระยะ" />
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[13px] text-muted">
            {parts.map((part) => <LegendDot key={part.label} color={part.color}>{part.label} {part.value}</LegendDot>)}
          </div>
        </Card>

        {/* The one feature card on this page: inverted colours so the day's work stands out in both themes. */}
        <section {...rise(2)} aria-label="งานที่ถึงกำหนด" className="rise-in flex flex-col gap-2.5 rounded-card bg-feature p-5 text-feature-ink shadow-card">
          <div className="flex items-center justify-between">
            <span className="text-sm text-feature-muted">งานที่ถึงกำหนด</span>
            <span className="font-display text-[34px] font-bold leading-none">{summary ? dueToday + overdue : '—'}</span>
          </div>
          {overdue > 0 && <span className="text-[13px] font-semibold text-feature-alert">เลยกำหนด {overdue} งาน</span>}
          {tasks === null ? (
            <span className="text-sm text-feature-muted">กำลังโหลด…</span>
          ) : dueTasks.length === 0 ? (
            <span className="text-sm text-feature-muted">ไม่มีงานค้างวันนี้</span>
          ) : (
            <ul className="m-0 flex list-none flex-col gap-1 p-0">
              {dueTasks.slice(0, 3).map((task) => (
                <li key={task.id} className="flex min-h-8 flex-wrap items-baseline justify-between gap-x-2 text-sm">
                  <span className="line-clamp-2 min-w-0 flex-1 basis-32">{task.is_masked ? MASKED_TEXT : task.title}</span>
                  <span className={`shrink-0 text-xs ${task.due_date < today ? 'font-semibold text-feature-alert' : 'text-feature-muted'}`}>{getRelativeDayLabel(task.due_date)}</span>
                </li>
              ))}
            </ul>
          )}
          <Link to="/activities" className="mt-auto inline-flex min-h-11 items-center justify-center rounded-full bg-feature-ink px-4 text-sm font-semibold text-feature shadow-raised transition-[filter] hover:brightness-95">ไปที่กิจกรรม</Link>
        </section>

        <Card {...rise(3)} className="rise-in flex flex-col gap-2 p-5">
          <span className="text-sm text-muted">กำไรเดือนนี้</span>
          <span className="font-display text-[34px] font-bold leading-tight text-ink">
            {summary ? <Money amount={summary.finance_month?.profit} /> : '—'}
          </span>
          <dl className="m-0 mt-auto grid grid-cols-2 gap-2 text-[13px]">
            <div><dt className="text-muted">รายรับ</dt><dd className="m-0 font-semibold text-accent">{summary ? <Money amount={summary.finance_month?.income} /> : '—'}</dd></div>
            <div><dt className="text-muted">รายจ่าย</dt><dd className="m-0 font-semibold">{summary ? <Money amount={summary.finance_month?.expense} /> : '—'}</dd></div>
          </dl>
        </Card>

        <Card {...rise(4)} className="rise-in flex flex-col gap-2 p-5">
          <span className="text-sm text-muted">รายการในคลัง</span>
          <span className="font-display text-[34px] font-bold leading-tight">{summary ? <CountUp value={Number(summary.product_count)} /> : '—'}<span className="text-base font-medium text-muted"> รายการ</span></span>
          {summary?.negative_product_count > 0
            ? <span className="text-[13px] font-semibold text-low">ยอดติดลบ {summary.negative_product_count} รายการ</span>
            : <span className="text-[13px] text-muted">ไม่มีรายการยอดติดลบ</span>}
          <Link to="/warehouse/items" className="mt-auto text-sm font-semibold text-accent hover:underline">ไปที่คลัง</Link>
        </Card>

        {/* Light tint in the light theme, so the task card above stays the only dark card on the page. */}
        <section {...rise(5)} className="rise-in flex flex-col gap-3 rounded-card border border-note-line bg-note p-5 text-note-ink shadow-card md:col-span-2">
          <div className="flex items-center gap-2">
            <span className="rounded-[10px] bg-note-chip px-2.5 py-0.5 text-xs font-semibold text-note-chip-ink">คำแนะนำ</span>
            <span className="text-[13px] text-note-muted">{insight?.source === 'rule' ? 'จากกฎของระบบ' : 'จากระบบคำแนะนำ'}</span>
          </div>
          {insight === undefined ? (
            <span className="text-[15px] text-note-muted">กำลังโหลด…</span>
          ) : insight === null ? (
            <span className="text-base leading-relaxed">ยังไม่มีคำแนะนำใหม่ ระบบจะแจ้งที่นี่เมื่อมีเรื่องที่ควรตัดสินใจ</span>
          ) : insight.is_masked ? (
            <span className="inline-flex items-center gap-2 text-base"><Lock size={16} aria-hidden="true" /> เนื้อหาถูกปิดไว้สำหรับนักพัฒนา</span>
          ) : (
            <div className="flex flex-col gap-1">
              <span className="font-display text-lg font-bold">{insight.title}</span>
              <span className="text-[15px] leading-relaxed text-note-muted">{insight.body}</span>
            </div>
          )}
          <div className="mt-auto flex flex-wrap gap-2">
            <Link to="/insights" className={buttonClass.note}>{insight ? 'ดูและตัดสินใจ' : 'ดูคำแนะนำทั้งหมด'}</Link>
          </div>
        </section>

        <Card {...rise(6)} className="rise-in flex flex-col gap-4 p-5 md:col-span-2">
          <CardTitle to="/plots" linkLabel="ดูรอบปลูก">รอบปลูกตามระยะ</CardTitle>
          <ShareBar parts={parts} label="รอบปลูกที่ปลูกอยู่" className="h-5" />
          <dl className="m-0 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {[...parts, { label: 'เก็บเกี่ยวแล้ว', value: byStatus?.harvested ?? 0, color: 'var(--track)' }].map((part) => (
              <div key={part.label} className="flex flex-col gap-0.5">
                <dt className="text-[13px] text-muted"><LegendDot color={part.color}>{part.label}</LegendDot></dt>
                <dd className="m-0 font-display text-2xl font-bold">{summary ? part.value : '—'}<span className="text-sm font-medium text-muted"> รอบ</span></dd>
              </div>
            ))}
          </dl>
        </Card>

        <div {...rise(7)} className="rise-in md:col-span-2 xl:col-span-4">
          <TaskWidget onToast={showToast} />
        </div>
      </div>

      <Toast message={toast} visible={Boolean(toast)} />
    </div>
  );
}

export default Dashboard;
