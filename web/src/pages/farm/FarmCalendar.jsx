// Farm calendar: a month grid to look back at what was done each day, the weather that day and money in/out.
// Layout follows the day timeline template (Activities.dc.html) with a bento side column (UI_GUIDE 8).
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import {
  AlertTriangle, CalendarDays, ChevronLeft, ChevronRight, Cloud,
  Droplets, Lock, Sprout, Sun, Thermometer,
} from 'lucide-react';
import { api, getRole } from '../../lib/api';
import { fetchAll } from '../../lib/lookups';
import { useDisplay } from '../../lib/display';
import { getLocalDateString } from '../../utils/dateUtils';
import { weatherMood } from '../../utils/weatherMood';
import {
  ISO_DAY, addDays as shiftDay, daysBetween, monthGridDays, monthStart, parseDay, relativeDayLabel, shiftMonth,
} from '../../utils/calendarDays';
import { formatMoney } from '../../utils/format';
import { MASKED_NUMBER, readAmount } from '../../utils/masking';
import { activityKindOf, toneOf } from '../../constants/activityKinds';
import { FINANCE_CATEGORY_LABELS } from '../../constants/financeCategories';
import MaskedText from '../../components/MaskedText';
import { Card, ChipGroup, PageHeader, buttonClass } from '../../components/ui';
import ExpandPanel from '../../components/ExpandPanel';

const weekdayHeads = ['จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส', 'อา'];
const monthLong = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' });
const monthOnly = new Intl.DateTimeFormat('th-TH', { month: 'long' });
const dayLong = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const dayShort = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'short' });

/** Which activity kinds each filter chip keeps. Weather and money always show. */
const FILTERS = {
  all: null,
  planting: ['nursery', 'transplant', 'order_planting'],
  care: ['fertilize', 'spray', 'cleanup', 'general'],
  harvest: ['harvest'],
};
const FILTER_OPTIONS = [['all', 'ทั้งหมด'], ['planting', 'ปลูก'], ['care', 'ดูแลแปลง'], ['harvest', 'เก็บเกี่ยว']];

/** Crop cycle dates that mark a day even when no activity was logged for them. */
const MILESTONES = [
  ['nursery_start', 'nursery', 'เริ่มเพาะ'],
  ['transplant_date', 'transplant', 'ย้ายลงโต๊ะ'],
  ['harvest_date', 'harvest', 'เก็บเกี่ยวครบรอบ'],
];

const STATUS = {
  done: { label: 'ทำแล้ว', className: 'bg-green-1 text-accent' },
  in_progress: { label: 'กำลังทำ', className: 'bg-sand text-sand-ink' },
  pending: { label: 'รอทำ', className: 'bg-track text-muted' },
  missed: { label: 'ค้าง', className: 'bg-warn text-low' },
};
const statusOf = (task, today) => (task.status === 'pending' && task.due_date < today ? STATUS.missed : STATUS[task.status] || STATUS.pending);

const dayStepButton = 'inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track';

/** done, to do (not yet due, or in progress) or late (planned for a day already past). */
const taskState = (task, today) => (task.status === 'done' ? 'done' : task.due_date < today ? 'late' : 'open');
const STATE_ORDER = { late: 0, open: 1, done: 2 };

/** Tag/icon look per state. Done keeps the kind's colour; to do is a dashed outline; late is a red outline. */
function stateTone(state, kind, isSelected) {
  if (isSelected) {
    if (state === 'done') return 'border-transparent bg-on-primary/15 text-on-primary';
    return `${state === 'open' ? 'border-dashed' : ''} border-on-primary/70 text-on-primary`;
  }
  if (state === 'done') return `border-transparent ${toneOf(kind)}`;
  if (state === 'late') return 'border-low/60 text-low';
  return 'border-dashed border-muted/70 text-muted';
}

function dotTone(state, isSelected) {
  if (isSelected) return state === 'done' ? 'bg-on-primary' : 'border border-on-primary';
  if (state === 'done') return 'bg-accent';
  if (state === 'late') return 'bg-low';
  return 'border border-muted';
}

const RAIN_MM = 1; // a day with at least this much rain counts as a rain day

const round = (value) => Math.round(Number(value));
const sumAmounts = (entries, direction) => entries
  .filter((entry) => entry.direction === direction)
  .reduce((total, entry) => total + (Number(readAmount(entry.amount, entry).value) || 0), 0);
const anyMasked = (entries) => entries.some((entry) => readAmount(entry.amount, entry).isMasked);

function FarmCalendar() {
  const today = getLocalDateString();
  const isOwner = getRole() === 'owner';
  const [searchParams, setSearchParams] = useSearchParams();
  const requested = searchParams.get('date');
  const selected = requested && ISO_DAY.test(requested) ? requested : today;
  const month = selected.slice(0, 7);
  const filter = FILTERS[searchParams.get('show')] !== undefined ? searchParams.get('show') : 'all';

  const gridDays = useMemo(() => monthGridDays(selected), [month]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = gridDays[0];
  const to = gridDays[gridDays.length - 1];

  const [records, setRecords] = useState({ tasks: [], weather: [], entries: [] });
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [cycles, setCycles] = useState([]);
  const [forecast, setForecast] = useState([]);
  // The day lifted into the panel.
  const [openDay, setOpenDay] = useState(null);

  useEffect(() => {
    api('/crop-cycles').then(setCycles).catch(() => setCycles([]));
    api('/weather/forecast?days=7').then(setForecast).catch(() => setForecast([]));
  }, []);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    const range = `from=${from}&to=${to}`;
    Promise.allSettled([
      api(`/tasks?${range}`),
      api(`/weather/history?${range}`),
      fetchAll(`/finance/entries?${range}&status=posted`),
    ]).then(([tasks, weather, entries]) => {
      if (cancelled) return;
      setRecords({
        tasks: tasks.value || [],
        weather: weather.value || [],
        entries: entries.value || [],
      });
      setErrors({
        tasks: tasks.reason?.message,
        weather: weather.reason?.message,
        entries: entries.reason?.message,
      });
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [from, to]);

  // Everything known about each day of the grid.
  const byDay = useMemo(() => {
    const map = new Map();
    const at = (iso) => {
      if (!map.has(iso)) map.set(iso, { tasks: [], milestones: [], entries: [], weather: null, forecast: null });
      return map.get(iso);
    };
    const kinds = FILTERS[filter];
    const shown = (kind) => !kinds || kinds.includes(kind);
    records.tasks.forEach((task) => { if (shown(task.kind)) at(task.due_date).tasks.push(task); });
    records.weather.forEach((log) => { at(log.log_date).weather = log; });
    forecast.forEach((day) => {
      const iso = String(day.date).slice(0, 10);
      if (iso >= today && iso >= from && iso <= to) at(iso).forecast = day;
    });
    records.entries.forEach((entry) => at(entry.entry_date).entries.push(entry));
    cycles.forEach((cycle) => {
      MILESTONES.forEach(([field, kind, label]) => {
        const iso = cycle[field];
        if (!iso || iso < from || iso > to || !shown(kind)) return;
        const day = at(iso);
        if (day.tasks.some((task) => task.cycle_id === cycle.id && task.kind === kind)) return;
        day.milestones.push({ cycle, kind, label });
      });
    });
    return map;
  }, [records, forecast, cycles, filter, from, to, today]);

  const summary = useMemo(() => {
    const inMonth = (iso) => iso.slice(0, 7) === month;
    const tasks = records.tasks.filter((task) => inMonth(task.due_date));
    const logs = records.weather.filter((log) => inMonth(log.log_date));
    const entries = records.entries.filter((entry) => inMonth(entry.entry_date));
    const average = (key) => (logs.length ? logs.reduce((total, log) => total + Number(log[key]), 0) / logs.length : null);
    return {
      done: tasks.filter((task) => task.status === 'done').length,
      total: tasks.length,
      missed: tasks.filter((task) => task.status === 'pending' && task.due_date < today).length,
      harvests: tasks.filter((task) => task.kind === 'harvest' && task.status === 'done').length,
      inputs: tasks.filter((task) => ['fertilize', 'spray'].includes(task.kind) && task.status === 'done').length,
      weatherDays: logs.length,
      monthDays: daysBetween(monthStart(selected), shiftMonth(selected, 1)),
      rainDays: logs.filter((log) => Number(log.rainfall) >= RAIN_MM).length,
      rainTotal: logs.reduce((total, log) => total + Number(log.rainfall), 0),
      avgMax: average('temp_max'),
      avgMin: average('temp_min'),
      income: sumAmounts(entries, 'income'),
      expense: sumAmounts(entries, 'expense'),
      moneyMasked: anyMasked(entries),
      entryCount: entries.length,
    };
  }, [records, month, selected, today]);

  const update = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setSearchParams(next, { replace: true });
  };
  const selectDay = (iso) => {
    update({ date: iso === today ? null : iso });
    setOpenDay(iso);
  };
  // Previous/next day from inside the panel; the grid follows into the next month when needed.
  const stepDay = (days) => {
    const next = shiftDay(openDay, days);
    update({ date: next === today ? null : next });
    setOpenDay(next);
  };
  const dayOrigin = useCallback(() => document.querySelector(`[data-day="${openDay}"]`), [openDay]);
  const closeDay = useCallback(() => setOpenDay(null), []);
  const goMonth = (months) => {
    const first = shiftMonth(selected, months);
    update({ date: first.slice(0, 7) === today.slice(0, 7) ? null : first });
  };

  const simple = useDisplay().density === 'simple';
  // The next seven days, only while looking at the current month (the grid has them loaded then).
  const weekDays = useMemo(() => (month === today.slice(0, 7)
    ? Array.from({ length: 7 }, (_, index) => shiftDay(today, index)).filter((iso) => iso >= from && iso <= to).map((iso) => ({ iso, info: byDay.get(iso) }))
    : []), [byDay, month, today, from, to]);

  const failed = Object.entries(errors).filter(([, message]) => message);
  const failedNames = { tasks: 'กิจกรรม', weather: 'สภาพอากาศ', entries: 'การเงิน' };

  return (
    <div className="space-y-5 fit:space-y-2.5">
      <PageHeader
        title="ปฏิทินฟาร์ม"
        description="ย้อนดูว่าแต่ละวันทำอะไรไป อากาศเป็นอย่างไร และเงินเข้าออกเท่าไร"
      >
        {selected !== today && (
          <button type="button" onClick={() => update({ date: null })} className={buttonClass.secondary}>
            <CalendarDays size={16} aria-hidden="true" />
            กลับมาวันนี้
          </button>
        )}
      </PageHeader>

      {!isOwner && (
        <p className="m-0 flex items-start gap-2.5 rounded-[18px] bg-warn px-4 py-3 text-sm text-warn-ink">
          <Lock size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          กำลังดูในสิทธิ์นักพัฒนา ชื่องานบางรายการและจำนวนเงินถูกปิดไว้ วันที่ สภาพอากาศ และจำนวนงานยังดูได้ตามปกติ
        </p>
      )}

      {simple && weekDays.length > 0 && <WeekAhead days={weekDays} today={today} missed={summary.missed} onSelect={selectDay} />}
      {!simple && <MonthSummary month={selected} summary={summary} loading={loading} />}

      <Card className="@container flex flex-col gap-4 p-3 sm:p-5 fit:gap-2.5 fit:p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => goMonth(-1)} aria-label="เดือนก่อน" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track">
              <ChevronLeft size={18} aria-hidden="true" />
            </button>
            <h2 className="m-0 min-w-[9.5rem] text-center font-display text-xl font-bold" aria-live="polite">
              {monthLong.format(parseDay(monthStart(selected)))}
            </h2>
            <button type="button" onClick={() => goMonth(1)} aria-label="เดือนถัดไป" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track">
              <ChevronRight size={18} aria-hidden="true" />
            </button>
          </div>
          <ChipGroup label="แสดงกิจกรรม" options={FILTER_OPTIONS} value={filter} onChange={(value) => update({ show: value === 'all' ? null : value })} />
        </div>

        <div className={`transition-opacity duration-200 ${loading ? 'opacity-60' : ''}`} aria-busy={loading}>
          <div className="mb-1.5 grid grid-cols-7 gap-1 @md:gap-1.5" aria-hidden="true">
            {weekdayHeads.map((head) => (
              <span key={head} className="text-center text-xs font-semibold text-muted [[data-density='simple']_&]:text-sm [[data-density='simple']_&]:font-bold [[data-density='simple']_&]:text-ink">{head}</span>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1 @md:gap-1.5">
            {gridDays.map((iso) => (
              <DayCell
                key={iso}
                iso={iso}
                info={byDay.get(iso)}
                inMonth={iso.slice(0, 7) === month}
                isToday={iso === today}
                today={today}
                isSelected={iso === selected}
                onSelect={() => selectDay(iso)}
              />
            ))}
          </div>
        </div>

        <div className="only-detail flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-muted">
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-[4px] bg-green-1" aria-hidden="true" />ทำแล้ว (สีตามชนิดงาน)</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-[4px] border border-dashed border-muted" aria-hidden="true" />รอทำ</span>
          <span className="inline-flex items-center gap-1.5"><span className="h-3 w-5 rounded-[4px] border border-low/60" aria-hidden="true" /><span className="text-low">ค้าง</span> (เลยวันแล้วยังไม่ทำ)</span>
          <span className="inline-flex items-center gap-1.5"><Sun size={13} aria-hidden="true" />อากาศจากบันทึกย้อนหลัง (วันข้างหน้าเป็นพยากรณ์)</span>
        </div>

        {failed.length > 0 && (
          <p role="alert" className="m-0 flex items-start gap-2 rounded-[14px] bg-warn px-3.5 py-2.5 text-sm text-warn-ink">
            <AlertTriangle size={16} aria-hidden="true" className="mt-0.5 shrink-0" />
            โหลดข้อมูล{failed.map(([key]) => failedNames[key]).join(', ')}ไม่สำเร็จ ข้อมูลส่วนนั้นจึงยังไม่แสดง
          </p>
        )}
      </Card>

      {simple && <MonthSummary month={selected} summary={summary} loading={loading} />}

      <ExpandPanel
        open={Boolean(openDay)}
        origin={dayOrigin}
        onClose={closeDay}
        label={openDay ? dayLong.format(parseDay(openDay)) : ''}
      >
        {openDay && <DayDetail iso={openDay} today={today} info={byDay.get(openDay)} loading={loading} onStep={stepDay} />}
      </ExpandPanel>
    </div>
  );
}

/**
 * Simple look: the next seven days as a list (day, weather, what is to be done) above the month. Reading
 * down a list is easier than hunting for today in a grid, and it answers "what is coming this week".
 */
function WeekAhead({ days, today, missed, onSelect }) {
  return (
    <Card aria-labelledby="week-ahead-title" className="flex flex-col gap-2 p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 id="week-ahead-title" className="m-0 font-display text-xl font-bold">7 วันข้างหน้า</h2>
        {missed > 0 && <span className="rounded-full border-2 border-low bg-warn px-3 py-1 text-[15px] font-bold text-low">ค้างจากวันก่อน {missed} งาน</span>}
      </div>
      <ul className="m-0 flex list-none flex-col p-0">
        {days.map(({ iso, info }) => {
          const tasks = [...(info?.tasks || [])].sort((a, b) => STATE_ORDER[taskState(a, today)] - STATE_ORDER[taskState(b, today)]);
          const weather = info?.weather || info?.forecast;
          const mood = weather ? weatherMood(weather) : null;
          const WeatherIcon = mood?.Icon;
          return (
            <li key={iso} className="border-t-2 border-line first:border-t-0">
              <button type="button" onClick={() => onSelect(iso)} aria-haspopup="dialog" className="flex min-h-14 w-full flex-wrap items-start gap-x-4 gap-y-1 rounded-tile px-2 py-3 text-left transition-colors hover:bg-track">
                <span className="w-40 shrink-0">
                  <span className="block font-display text-[17px] font-bold">{relativeDayLabel(iso, today)}</span>
                  <span className="block text-sm text-muted">{dayShort.format(parseDay(iso))}</span>
                </span>
                {weather && (
                  <span className={`flex w-20 shrink-0 items-center gap-1.5 text-wx-ink ${mood.className}`}>
                    <WeatherIcon size={20} aria-hidden="true" />
                    <span className="font-semibold">{round(weather.temp_max)}°</span>
                  </span>
                )}
                <span className="flex min-w-0 flex-1 basis-60 flex-col gap-1.5">
                  {tasks.length === 0 ? <span className="text-muted">ไม่มีงาน</span> : tasks.slice(0, 3).map((task) => {
                    const status = statusOf(task, today);
                    return (
                      <span key={task.id} className="flex items-baseline gap-2">
                        <MaskedText value={task.title} isMasked={task.is_masked} className="min-w-0 flex-1 truncate font-semibold" />
                        <span className={`shrink-0 rounded-[10px] px-2 py-0.5 text-[13px] font-bold ${status.className}`}>{status.label}</span>
                      </span>
                    );
                  })}
                  {tasks.length > 3 && <span className="text-sm text-muted">และอีก {tasks.length - 3} งาน</span>}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
    </Card>
  );
}

function DayCell({ iso, info, inMonth, isToday, today, isSelected, onSelect }) {
  const simple = useDisplay().density === 'simple';
  const date = parseDay(iso);
  const weather = info?.weather || info?.forecast;
  const mood = weather ? weatherMood(weather) : null;
  const WeatherIcon = mood?.Icon;
  const tasks = info?.tasks || [];
  const milestones = info?.milestones || [];
  // Every item with its state; crop milestones (dates on the cycle) count as done.
  const items = [
    ...tasks.map((task) => ({ kind: task.kind, state: taskState(task, today) })),
    ...milestones.map((item) => ({ kind: item.kind, state: 'done' })),
  ];
  const count = items.length;
  const doneCount = items.filter((item) => item.state === 'done').length;
  const lateCount = items.filter((item) => item.state === 'late').length;

  // Group by kind and state so a busy day reads "เก็บเกี่ยว ×3" instead of three tags; late work first.
  const groups = items.reduce((list, item) => {
    const found = list.find((group) => group.kind === item.kind && group.state === item.state);
    if (found) found.count += 1;
    else list.push({ ...item, count: 1 });
    return list;
  }, []).sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]);
  // Dots on narrow cells follow the same order: late, to do, done.
  const dots = [...items].sort((a, b) => STATE_ORDER[a.state] - STATE_ORDER[b.state]).slice(0, 4);

  const labelParts = [dayLong.format(date)];
  if (weather) labelParts.push(`${weather.condition} สูงสุด ${round(weather.temp_max)} องศา${info?.weather ? '' : ' (พยากรณ์)'}`);
  labelParts.push(count ? `${count} รายการ ทำแล้ว ${doneCount}${lateCount ? ` ค้าง ${lateCount}` : ''}` : 'ไม่มีกิจกรรม');

  // Simple: the day, the weather and up to three plain-word counts (late, to do, done) instead of tags and dots.
  if (simple) {
    const openCount = count - doneCount - lateCount;
    const pill = 'truncate rounded-[8px] px-1.5 py-0.5 text-[13px]';
    const quiet = isSelected ? 'bg-surface font-bold text-ink' : '';
    return (
      <>
      <button
        type="button"
        data-day={iso}
        onClick={onSelect}
        aria-haspopup="dialog"
        aria-current={isToday ? 'date' : undefined}
        aria-describedby={`day-${iso}`}
        className={`flex min-h-[6.75rem] min-w-0 flex-col gap-1 rounded-tile p-1.5 text-left transition-colors duration-150 @md:min-h-[8.25rem] @md:p-2 ${
          isSelected ? 'bg-primary text-on-primary shadow-raised' : inMonth ? 'border-2 border-line bg-surface hover:bg-track' : 'border border-transparent text-muted hover:bg-track'
        }`}
      >
        <span className="flex items-center justify-between gap-1">
          <span className={`flex h-8 min-w-8 items-center justify-center rounded-full font-display text-[17px] font-bold ${isToday && !isSelected ? 'bg-accent text-on-accent' : ''}`}>
            {date.getDate()}
          </span>
          {WeatherIcon && (
            <span className={`flex items-center gap-1 ${mood.className} ${isSelected ? '' : 'text-wx-ink'} ${info?.weather ? '' : 'italic'}`}>
              <WeatherIcon size={20} aria-hidden="true" />
              <span className="hidden text-[13px] font-semibold @md:inline">{round(weather.temp_max)}°</span>
            </span>
          )}
        </span>
        <span className="mt-auto flex flex-col gap-1">
          {lateCount > 0 && <span className={`${pill} ${quiet || 'border-2 border-low bg-warn font-bold text-low'}`}>ค้าง {lateCount}</span>}
          {openCount > 0 && <span className={`${pill} ${quiet || 'border-2 border-dashed border-muted font-semibold text-ink'}`}>รอทำ {openCount}</span>}
          {doneCount > 0 && <span className={`${pill} ${quiet || 'bg-green-1 font-bold text-accent'}`}>ทำแล้ว {doneCount}</span>}
        </span>
      </button>
      <span id={`day-${iso}`} className="sr-only">{labelParts.join(' · ')}</span>
      </>
    );
  }

  const base = 'flex min-h-[68px] min-w-0 flex-col items-center gap-1 rounded-tile p-1 text-left @md:items-stretch transition-colors duration-150 @md:min-h-[84px] @md:p-2 @3xl:min-h-[104px] fit:min-h-[83px] fit:gap-0.5 fit:p-1.5';
  const tone = isSelected
    ? 'bg-primary text-on-primary shadow-raised'
    : inMonth
      ? 'border border-line bg-surface hover:bg-track'
      : 'border border-transparent text-muted hover:bg-track';

  return (
    <>
    <button type="button" data-day={iso} onClick={onSelect} aria-haspopup="dialog" aria-current={isToday ? 'date' : undefined} aria-describedby={`day-${iso}`} className={`${base} ${tone}`}>
      <span className="flex flex-col items-center gap-0.5 @md:flex-row @md:justify-between @md:gap-1">
        <span
          className={`flex h-6 min-w-6 items-center justify-center rounded-full font-display text-sm font-bold ${
            isToday && !isSelected ? 'bg-accent text-on-accent' : ''
          }`}
        >
          {date.getDate()}
        </span>
        {WeatherIcon && (
          <span className={`flex items-center gap-0.5 text-xs ${mood.className} ${isSelected ? '' : 'text-muted'} ${info?.weather ? '' : 'italic'}`}>
            <WeatherIcon size={14} aria-hidden="true" className={isSelected ? '' : 'text-wx-ink'} />
            <span className="hidden @md:inline">{round(weather.temp_max)}°</span>
          </span>
        )}
      </span>

      {/* Wide grid: kind tags. Medium: one icon per kind. Narrow: one dot per item. All three show the
          state the legend explains: filled = done, dashed = to do, red outline = late. */}
      <span className="hidden min-w-0 flex-col gap-0.5 @3xl:flex">
        {groups.slice(0, 2).map((group) => {
          const kind = activityKindOf(group.kind);
          return (
            <span key={`${group.kind}-${group.state}`} className={`truncate rounded-[7px] border px-1.5 text-xs font-medium ${stateTone(group.state, kind, isSelected)}`}>
              {kind.label}{group.count > 1 ? ` ×${group.count}` : ''}
            </span>
          );
        })}
        {groups.length > 2 && <span className={`px-1 text-xs ${isSelected ? '' : 'text-muted'}`}>+{groups.length - 2} อย่าง</span>}
      </span>
      {groups.length > 0 && (
        <span className="mt-auto hidden flex-wrap gap-0.5 @md:flex @3xl:hidden" aria-hidden="true">
          {groups.slice(0, 3).map((group) => {
            const kind = activityKindOf(group.kind);
            const Icon = kind.icon;
            return (
              <span key={`${group.kind}-${group.state}`} className={`flex h-5 w-5 items-center justify-center rounded-[6px] border ${stateTone(group.state, kind, isSelected)}`}>
                <Icon size={12} />
              </span>
            );
          })}
          {groups.length > 3 && <span className="self-center text-xs">+{groups.length - 3}</span>}
        </span>
      )}
      {count > 0 && (
        <span className="mt-auto flex flex-wrap justify-center gap-0.5 @md:hidden" aria-hidden="true">
          {dots.map((item, index) => (
            <span key={index} className={`h-1.5 w-1.5 rounded-full ${dotTone(item.state, isSelected)}`} />
          ))}
        </span>
      )}
    </button>
    {/* The button's name is its visible text; the full sentence is its description (WCAG 2.5.3). */}
    <span id={`day-${iso}`} className="sr-only">{labelParts.join(' · ')}</span>
    </>
  );
}

/** The day lifted into ExpandPanel. ←/→ (or the arrow buttons) move to the day before/after. */
function DayDetail({ iso, today, info, loading, onStep }) {
  const tasks = info?.tasks || [];
  const milestones = info?.milestones || [];
  const entries = info?.entries || [];
  const nothing = !tasks.length && !milestones.length && !entries.length;

  return (
    <div
      className="flex flex-col gap-4 p-6 sm:p-7"
      onKeyDown={(event) => {
        if (event.altKey || event.ctrlKey || event.metaKey) return;
        if (event.key === 'ArrowLeft') { event.preventDefault(); onStep(-1); }
        if (event.key === 'ArrowRight') { event.preventDefault(); onStep(1); }
      }}
    >
      <div className="flex items-center gap-3 pr-14">
        <div className="min-w-0 flex-1">
          <span className="text-sm font-medium text-accent">{relativeDayLabel(iso, today)}</span>
          <h2 className="m-0 font-display text-[22px] font-bold">{dayLong.format(parseDay(iso))}</h2>
        </div>
        <div className="flex shrink-0 gap-1.5">
          <button type="button" onClick={() => onStep(-1)} aria-label="วันก่อนหน้า" title="วันก่อนหน้า (←)" className={dayStepButton}>
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <button type="button" onClick={() => onStep(1)} aria-label="วันถัดไป" title="วันถัดไป (→)" className={dayStepButton}>
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      </div>

      <DayWeather iso={iso} today={today} log={info?.weather} forecast={info?.forecast} loading={loading} />

      {(tasks.length > 0 || milestones.length > 0) && (
        <section aria-label="งานฟาร์มวันนี้" className="flex flex-col gap-2">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="m-0 text-sm font-semibold text-muted">งานฟาร์ม</h3>
            {tasks.length > 0 && (
              <Link to={`/activities?date=${iso}`} className="text-sm font-semibold text-accent hover:underline">เปิดในหน้ากิจกรรม</Link>
            )}
          </div>
          <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
            {tasks.map((task) => <TaskRow key={`task-${task.id}`} task={task} today={today} />)}
            {milestones.map((item) => <MilestoneRow key={`cycle-${item.cycle.id}-${item.kind}`} item={item} />)}
          </ul>
        </section>
      )}

      {entries.length > 0 && <DayMoney entries={entries} />}

      {nothing && !loading && (
        <div className="flex flex-col items-center gap-2 rounded-[18px] border border-dashed border-line px-4 py-6 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-green-1 text-accent"><Sprout size={22} aria-hidden="true" /></span>
          <span className="font-display text-base font-bold">ไม่มีบันทึกงานหรือเงินในวันนี้</span>
          <span className="text-sm text-muted">{iso > today ? 'วันที่ยังไม่ถึง ลองเพิ่มงานล่วงหน้าที่หน้ากิจกรรม' : 'ถ้าวันนั้นทำอะไรไป บันทึกย้อนหลังได้ที่หน้ากิจกรรม'}</span>
          <Link to={`/activities?date=${iso}`} className={buttonClass.secondary}>ไปหน้ากิจกรรม</Link>
        </div>
      )}
    </div>
  );
}

function DayWeather({ iso, today, log, forecast, loading }) {
  const weather = log || forecast;
  if (!weather) {
    return (
      <p className="m-0 flex items-center gap-2 rounded-[18px] bg-track px-4 py-3 text-sm text-muted">
        <Cloud size={16} aria-hidden="true" className="shrink-0" />
        {loading ? 'กำลังโหลดสภาพอากาศ…' : iso >= today ? 'ยังไม่มีพยากรณ์ถึงวันนี้' : 'ไม่มีบันทึกอากาศของวันนี้ (ระบบบันทึกย้อนหลังทุกคืน)'}
      </p>
    );
  }
  const { Icon, className: moodClass } = weatherMood(weather);
  return (
    <section aria-label="สภาพอากาศ" className={`flex items-center gap-4 rounded-[18px] bg-wx px-4 py-3.5 ${moodClass}`}>
      <span className="flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-surface text-wx-ink shadow-raised">
        <Icon size={28} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-baseline gap-2">
          <span className="font-display text-[34px] font-bold leading-none tracking-[-1px]">{round(weather.temp_max)}°</span>
          <span className="text-sm text-wx-ink">ต่ำสุด {round(weather.temp_min)}°</span>
        </div>
        <p className="m-0 mt-1 truncate text-sm font-medium">{weather.condition}</p>
        <p className="m-0 mt-0.5 flex flex-wrap gap-x-3 text-[13px] text-wx-ink">
          <span className="inline-flex items-center gap-1"><Droplets size={13} aria-hidden="true" />ฝน {Number(weather.rainfall).toLocaleString('th-TH', { maximumFractionDigits: 1 })} มม.</span>
          <span className="inline-flex items-center gap-1"><Thermometer size={13} aria-hidden="true" />ชื้น {round(weather.humidity)}%</span>
          <span>{log ? 'บันทึกย้อนหลัง' : 'พยากรณ์'}</span>
        </p>
      </div>
    </section>
  );
}

function TaskRow({ task, today }) {
  const kind = activityKindOf(task);
  const Icon = kind.icon;
  const status = statusOf(task, today);
  const cycle = task.cycle_info;
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-tile ${toneOf(kind)}`}>
        <Icon size={17} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <MaskedText value={task.title} isMasked={task.is_masked} className="block truncate text-[15px] font-semibold" />
        <p className="m-0 truncate text-[13px] text-muted">
          {kind.label}
          {cycle && (
            <>
              {' · '}
              <Link to={`/plots/${cycle.id}`} className="text-accent hover:underline">
                {cycle.table_number ? `โต๊ะ ${cycle.table_number} · ` : ''}{cycle.crop_name || `รอบ ${cycle.cycle_code}`}
              </Link>
            </>
          )}
        </p>
      </div>
      <span className={`shrink-0 rounded-[10px] px-2 py-0.5 text-xs font-semibold ${status.className}`}>{status.label}</span>
    </li>
  );
}

function MilestoneRow({ item }) {
  const kind = activityKindOf(item.kind);
  const Icon = kind.icon;
  const { cycle } = item;
  return (
    <li className="flex items-center gap-3 py-2.5 first:pt-0 last:pb-0">
      <span className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-tile ${toneOf(kind)}`}>
        <Icon size={17} aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="m-0 truncate text-[15px] font-semibold">{item.label} {cycle.crop_type?.name || ''}</p>
        <p className="m-0 truncate text-[13px] text-muted">
          <Link to={`/plots/${cycle.id}`} className="text-accent hover:underline">
            โต๊ะ {cycle.table?.table_number ?? cycle.table_id} · รอบ {cycle.cycle_code}
          </Link>
          {item.kind === 'harvest' && cycle.harvest_quantity_kg ? ` · ${Number(cycle.harvest_quantity_kg).toLocaleString('th-TH')} กก.` : ''}
        </p>
      </div>
      <span className="shrink-0 rounded-[10px] bg-track px-2 py-0.5 text-xs font-semibold text-muted">รอบปลูก</span>
    </li>
  );
}

function DayMoney({ entries }) {
  const masked = anyMasked(entries);
  const income = sumAmounts(entries, 'income');
  const expense = sumAmounts(entries, 'expense');
  return (
    <section aria-label="เงินเข้าออกวันนี้" className="flex flex-col gap-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="m-0 text-sm font-semibold text-muted">เงินเข้าออก</h3>
        <Link to="/finance" className="text-sm font-semibold text-accent hover:underline">ดูการเงิน</Link>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <MoneyTile label="รายรับ" value={masked ? MASKED_NUMBER : formatMoney(income)} className="text-accent" />
        <MoneyTile label="รายจ่าย" value={masked ? MASKED_NUMBER : formatMoney(expense)} />
      </div>
      <ul className="m-0 flex list-none flex-col divide-y divide-line p-0">
        {entries.map((entry) => {
          const amount = readAmount(entry.amount, entry);
          const income = entry.direction === 'income';
          return (
            <li key={entry.id} className="flex items-center justify-between gap-3 py-2 text-sm">
              <div className="min-w-0">
                <p className="m-0 font-medium">{FINANCE_CATEGORY_LABELS[entry.category] || entry.category}</p>
                {entry.description && <MaskedText value={entry.description} isMasked={entry.is_masked} className="block truncate text-[13px] text-muted" />}
              </div>
              <span className={`shrink-0 font-display font-bold ${income ? 'text-accent' : ''}`}>
                {amount.isMasked ? MASKED_NUMBER : `${income ? '+' : '−'}${formatMoney(amount.value)}`}
              </span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function MoneyTile({ label, value, className = '' }) {
  return (
    <div className="rounded-tile bg-track px-3 py-2">
      <p className="m-0 text-xs text-muted">{label}</p>
      <p className={`m-0 font-display text-lg font-bold ${className}`}>{value}</p>
    </div>
  );
}

/** The month at a glance, as one row of tiles above the grid. */
function MonthSummary({ month, summary, loading }) {
  const name = monthOnly.format(parseDay(monthStart(month)));
  const decimals = { maximumFractionDigits: 1 };
  const tiles = [
    ['งานที่ทำแล้ว', `${summary.done} / ${summary.total}`, summary.missed ? `ค้าง ${summary.missed} งาน` : 'งาน'],
    ['เก็บเกี่ยว', summary.harvests, 'ครั้ง'],
    ['ให้ปุ๋ย / พ่นยา', summary.inputs, 'ครั้ง'],
    ['วันฝนตก', summary.weatherDays ? summary.rainDays : '–', summary.weatherDays ? `วัน · ${summary.rainTotal.toLocaleString('th-TH', decimals)} มม.` : 'ไม่มีบันทึก'],
    ['อุณหภูมิเฉลี่ย', summary.avgMax === null ? '–' : `${round(summary.avgMax)}° / ${round(summary.avgMin)}°`, summary.avgMax === null ? 'ไม่มีบันทึก' : 'สูงสุด / ต่ำสุด'],
    ['รายรับ', summary.moneyMasked ? MASKED_NUMBER : formatMoney(summary.income), 'บาท', 'text-accent'],
    ['รายจ่าย', summary.moneyMasked ? MASKED_NUMBER : formatMoney(summary.expense), 'บาท'],
  ];
  return (
    <Card className="flex flex-col gap-3 p-4 sm:p-5" aria-labelledby="calendar-month-title">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h2 id="calendar-month-title" className="m-0 font-display text-lg font-bold">สรุปเดือน{name}</h2>
        <span className="text-xs text-muted">มีบันทึกอากาศ {summary.weatherDays} จาก {summary.monthDays} วัน · รายการเงิน {summary.entryCount} รายการ</span>
      </div>
      <dl className={`m-0 grid grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))] gap-2 transition-opacity ${loading ? 'opacity-60' : ''}`}>
        {tiles.map(([label, value, note, tone = '']) => (
          <div key={label} className="flex min-w-0 flex-col gap-0.5 rounded-tile bg-track/60 px-3 py-2.5">
            <dt className="truncate text-xs text-muted">{label}</dt>
            <dd className={`m-0 truncate font-display text-xl font-bold ${tone}`}>{value}</dd>
            <dd className={`m-0 truncate text-xs ${label === 'งานที่ทำแล้ว' && summary.missed ? 'font-semibold text-low' : 'text-muted'}`}>{note}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

export default FarmCalendar;
