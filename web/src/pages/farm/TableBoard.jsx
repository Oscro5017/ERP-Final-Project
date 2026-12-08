// The grow-table board on the plots page: a summary bar that filters by status, and a large card for
// every table (crop, plants, days to harvest, last fertilizer/spray, open work; or why it is empty).
import { useState } from 'react';
import { AlertTriangle, ArrowRightLeft, CalendarClock, FlaskConical, Plus, Sparkles } from 'lucide-react';
import { CleanupForm, NEXT_STEPS, StageForm, StartForm } from './TableActions';
import { Card, ChipGroup, ShareBar, buttonClass } from '../../components/ui';
import { CycleDetail } from './PlotDetail';
import { CountUp, stagger } from '../../components/motion';
import { ACTIVE_CYCLE_STATUSES, cropCycleStatusLabels, stageColors, stageRank } from '../../constants/cropCycleStatus';
import { activityKindOf } from '../../constants/activityKinds';
import { daysBetween, relativeDayLabel } from '../../utils/calendarDays';
import { formatThaiDate } from '../../utils/dateUtils';

/** Board groups in growing order. Colours follow UI_GUIDE 2; every group also has a text label. */
export const BOARD_GROUPS = [
  { key: 'nursery', label: 'อนุบาล', color: 'var(--green-1)' },
  { key: 'bushed', label: 'สร้างพุ่ม', color: 'var(--green-2)' },
  { key: 'ready', label: 'พร้อมเก็บ', color: 'var(--accent)' },
  { key: 'cleaning', label: 'รอล้างโต๊ะ', color: 'var(--sand-bar)' },
  { key: 'empty', label: 'ว่าง', color: 'var(--track)' },
];

export const GROWING_GROUPS = ['nursery', 'bushed', 'ready'];

/** What a /tables/board row means for the board: its growing crops, top stage and group. */
export function describeTable(table) {
  const growing = table.cycles.filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status) && !cycle.awaiting_cleanup);
  const stage = growing.reduce((best, cycle) => (!best || stageRank[cycle.status] > stageRank[best] ? cycle.status : best), null);
  let group = 'empty';
  if (stage) group = stageRank[stage] >= stageRank.ready_to_harvest ? 'ready' : stage;
  else if (table.state === 'needs_cleaning' || table.cycles.some((cycle) => cycle.awaiting_cleanup)) group = 'cleaning';
  return { growing, stage, group };
}

/**
 * Per table id: the last fertilizer/spray, how many open jobs are late, and the next job.
 * `cycleTable` maps a crop cycle id to its table, for targets that name only the cycle.
 */
export function tableWorkFrom({ inputs = [], open = [] }, cycleTable, today) {
  const work = new Map();
  const entry = (id) => {
    if (!work.has(id)) work.set(id, { lastInput: null, overdue: 0, next: null });
    return work.get(id);
  };
  const tablesOf = (activity) => new Set((activity.targets || [])
    .map((target) => target.table_id ?? cycleTable.get(target.crop_cycle_id))
    .filter(Boolean));

  for (const activity of inputs) {
    const day = activity.done_on || activity.planned_date;
    for (const id of tablesOf(activity)) {
      const item = entry(id);
      if (!item.lastInput || day > item.lastInput.day) item.lastInput = { day, kind: activity.kind };
    }
  }
  for (const activity of open) {
    for (const id of tablesOf(activity)) {
      const item = entry(id);
      if (activity.planned_date < today) item.overdue += 1;
      else if (!item.next || activity.planned_date < item.next.day) item.next = { day: activity.planned_date, kind: activity.kind };
    }
  }
  return work;
}

/** Days into the crop, days to harvest and how far along it is. */
function cycleTiming(cycle, today) {
  const day = cycle.days_since_sowing;
  if (!cycle.expected_ready_on) return { day, total: null, left: null, percent: null };
  const total = Math.max(1, daysBetween(cycle.nursery_start, cycle.expected_ready_on));
  return {
    day,
    total,
    left: daysBetween(today, cycle.expected_ready_on),
    percent: Math.min(100, Math.max(0, Math.round((day / total) * 100))),
  };
}

function harvestLabel(left) {
  if (left === null) return { text: 'ยังไม่มีวันเก็บ', tone: 'text-muted' };
  if (left > 3) return { text: `เก็บได้อีก ${left} วัน`, tone: 'text-muted' };
  if (left > 0) return { text: `เก็บได้อีก ${left} วัน`, tone: 'font-semibold text-accent' };
  if (left === 0) return { text: 'เก็บได้วันนี้', tone: 'font-semibold text-accent' };
  return { text: `เลยวันเก็บ ${-left} วัน`, tone: 'font-semibold text-low' };
}

/** Summary bar: share of tables per group, plant totals and a filter button per group. */
export function BoardSummary({ tables, filter, onFilter, soon, overdue }) {
  const counts = Object.fromEntries(BOARD_GROUPS.map((group) => [group.key, 0]));
  let used = 0;
  let capacity = 0;
  for (const table of tables) {
    counts[table.view.group] += 1;
    used += table.used_plants || 0;
    capacity += table.capacity_plants || 0;
  }
  const options = [{ key: 'all', label: 'ทั้งหมด', value: tables.length }, ...BOARD_GROUPS.map((group) => ({ ...group, value: counts[group.key] }))];

  return (
    <Card className="rise-in flex flex-col gap-4 p-4 sm:p-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="flex flex-col gap-0.5">
          <h2 className="m-0 font-display text-lg font-bold">สถานะโต๊ะวันนี้</h2>
          <span className="text-sm text-muted">
            ปลูกอยู่ <CountUp value={used} className="font-semibold text-ink" /> จาก {capacity.toLocaleString('th-TH')} ต้น
          </span>
        </div>
        <div className="flex flex-wrap gap-2 text-[13px]">
          <span className="inline-flex min-h-8 items-center gap-1.5 rounded-full bg-green-1 px-3 font-medium text-accent">
            <CalendarClock size={14} aria-hidden="true" />ใกล้เก็บใน 7 วัน {soon} โต๊ะ
          </span>
          <span className={`inline-flex min-h-8 items-center gap-1.5 rounded-full px-3 font-medium ${overdue ? 'bg-warn text-warn-ink' : 'bg-track text-muted'}`}>
            <AlertTriangle size={14} aria-hidden="true" />งานเลยกำหนด {overdue}
          </span>
        </div>
      </div>

      <ShareBar parts={BOARD_GROUPS.map((group) => ({ label: group.label, value: counts[group.key], color: group.color }))} label="สัดส่วนโต๊ะตามสถานะ" className="h-4" />

      <div role="group" aria-label="กรองโต๊ะตามสถานะ" className="grid grid-cols-3 gap-2 lg:grid-cols-6">
        {options.map((option) => {
          const selected = filter === option.key;
          return (
            <button
              key={option.key}
              type="button"
              aria-pressed={selected}
              onClick={() => onFilter(selected && option.key !== 'all' ? 'all' : option.key)}
              className={`flex min-h-11 flex-col items-start gap-0.5 rounded-[16px] px-3 py-2.5 text-left transition-[background-color,transform] duration-200 active:translate-y-px ${selected ? 'bg-primary text-on-primary shadow-raised' : 'border border-line bg-surface hover:bg-track'}`}
            >
              <span className={`inline-flex items-center gap-1.5 text-[13px] ${selected ? '' : 'text-muted'}`}>
                {option.color && (
                  <span
                    aria-hidden="true"
                    className={`h-2.5 w-2.5 shrink-0 rounded-[3px] ${option.key === 'empty' ? 'border-[1.5px] border-dashed border-current' : ''}`}
                    style={option.key === 'empty' ? undefined : { background: option.color }}
                  />
                )}
                {option.label}
              </span>
              <CountUp value={option.value} className="font-display text-[26px] font-bold leading-none tracking-[-0.5px]" />
            </button>
          );
        })}
      </div>
    </Card>
  );
}

const chip = 'inline-flex items-center gap-1 rounded-full px-2 py-1';

/** Overdue and next-job chips, shared by every kind of card. */
function WorkChips({ work, today }) {
  return (
    <>
      {work?.overdue > 0 && (
        <span className={`${chip} bg-warn font-semibold text-warn-ink`}>
          <AlertTriangle size={13} aria-hidden="true" />ค้าง {work.overdue} งาน
        </span>
      )}
      {work?.next && (
        <span className={`${chip} bg-green-1 text-accent`}>
          <CalendarClock size={13} aria-hidden="true" />{activityKindOf(work.next.kind).label} {relativeDayLabel(work.next.day, today)}
        </span>
      )}
    </>
  );
}

/** The crop that last left an empty table, from /crop-cycles. */
function LastCrop({ cycle }) {
  if (!cycle) return <span className="text-[13px] text-muted">ยังไม่เคยปลูกที่โต๊ะนี้</span>;
  const harvested = cycle.harvest_date || cycle.expected_ready_on;
  return (
    <span className="flex flex-col gap-0.5 text-[13px]">
      <span className="text-muted">รอบล่าสุด</span>
      <span className="truncate font-semibold">{cycle.crop_type?.name} · รอบ {cycle.cycle_code}</span>
      {harvested && <span className="text-muted">เก็บเมื่อ {formatThaiDate(harvested)}</span>}
    </span>
  );
}

/** The card's main action, by what the table needs next (null when nothing can change from here). */
function nextAction(table) {
  const { growing, group } = table.view;
  if (group === 'empty') return { label: 'เริ่มรอบปลูก', icon: Plus };
  if (group === 'cleaning') return { label: 'ล้างโต๊ะเสร็จแล้ว', icon: Sparkles };
  return growing.some((cycle) => NEXT_STEPS[cycle.status]) ? { label: 'เปลี่ยนสถานะ', icon: ArrowRightLeft } : null;
}

/** The last fertilizer/spray, counted only from when the crops now on the table were started. */
function lastInputFor(growing, work) {
  const earliestStart = growing.reduce((first, cycle) => (!first || cycle.nursery_start < first ? cycle.nursery_start : first), null);
  return work?.lastInput && earliestStart && work.lastInput.day >= earliestStart ? work.lastInput : null;
}

const stageBadge = (stage) => stageColors[stage] && (
  <span className="rounded-[10px] px-2 py-0.5 text-xs font-semibold" style={{ background: stageColors[stage].bg, color: stageColors[stage].ink }}>
    {cropCycleStatusLabels[stage]}
  </span>
);

/**
 * One table as a large card. Planted: crops with progress to harvest, plants, last fertilizer/spray.
 * Waiting for cleaning: the crop just harvested. Empty: room and the last crop. All show open work.
 * onOpen(withForm) lifts it into the table panel.
 */
export function TableCard({ table, work, today, index, lastCycle, onOpen }) {
  const { growing, stage, group } = table.view;
  const isEmpty = group === 'empty';
  const isCleaning = group === 'cleaning';
  const lastInput = lastInputFor(growing, work);
  const shownCycles = growing.slice(0, 2);
  const harvestedHere = table.cycles.filter((cycle) => cycle.awaiting_cleanup);

  const frame = isEmpty
    ? 'border-[1.5px] border-dashed border-muted/45 bg-surface/60 hover:border-muted'
    : 'border border-line bg-surface shadow-card hover:border-green-2';
  const action = nextAction(table);
  const ActionIcon = action?.icon;

  return (
    <article
      data-focus={`tables-${table.id}`}
      aria-label={`โต๊ะ ${table.table_number}`}
      style={stagger(index, 25)}
      className={`rise-in flex flex-col rounded-[20px] transition-[transform,border-color] duration-200 hover:-translate-y-0.5 ${frame}`}
    >
    <button
      type="button"
      onClick={() => onOpen(false)}
      aria-haspopup="dialog"
      className="flex min-h-[150px] flex-1 flex-col gap-3 rounded-[20px] p-4 pb-3 text-left"
    >
      <span className="flex items-start justify-between gap-2">
        <span className="flex items-baseline gap-1.5">
          <span className="text-[13px] text-muted">โต๊ะ</span>
          <span className={`font-display text-[28px] font-bold leading-none tracking-[-0.5px] ${isEmpty ? 'text-muted' : ''}`}>{table.table_number}</span>
        </span>
        {stage && stageBadge(stage)}
        {isCleaning && <span className="inline-flex items-center gap-1 rounded-[10px] bg-sand px-2 py-0.5 text-xs font-semibold text-sand-ink"><Sparkles size={12} aria-hidden="true" />รอล้างโต๊ะ</span>}
        {isEmpty && <span className="rounded-[10px] border border-dashed border-muted/70 px-2 py-0.5 text-xs font-semibold text-muted">ว่าง</span>}
      </span>

      {shownCycles.map((cycle) => {
        const timing = cycleTiming(cycle, today);
        const harvest = harvestLabel(timing.left);
        return (
          <span key={cycle.id} className="flex flex-col gap-1.5">
            <span className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate font-semibold">{cycle.crop_name}</span>
              <span className="shrink-0 text-[13px] text-muted">{cycle.plants.toLocaleString('th-TH')} ต้น</span>
            </span>
            {timing.percent !== null && (
              <span
                role="progressbar"
                aria-label={`ความคืบหน้าถึงวันเก็บเกี่ยว ${cycle.crop_name}`}
                aria-valuenow={timing.percent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="block h-2 overflow-hidden rounded-full bg-track"
              >
                <span className="fill-x block h-full rounded-full bg-accent" style={{ width: `${timing.percent}%`, ...stagger(index, 25) }} />
              </span>
            )}
            <span className="flex flex-wrap justify-between gap-x-2 text-xs">
              <span className="text-muted">
                {timing.day < 0 ? `เริ่มอนุบาล${relativeDayLabel(cycle.nursery_start, today)}` : `วันที่ ${timing.day}${timing.total ? ` จาก ${timing.total}` : ''}`}
              </span>
              <span className={harvest.tone}>{harvest.text}</span>
            </span>
          </span>
        );
      })}
      {growing.length > shownCycles.length && <span className="text-xs text-muted">และอีก {growing.length - shownCycles.length} รอบ</span>}

      {isCleaning && harvestedHere.map((cycle) => (
        <span key={cycle.id} className="flex flex-col gap-0.5 text-[13px]">
          <span className="flex items-baseline justify-between gap-2 text-sm">
            <span className="truncate font-semibold">{cycle.crop_name}</span>
            <span className="shrink-0 text-[13px] text-muted">{cycle.plants.toLocaleString('th-TH')} ต้น</span>
          </span>
          <span className="text-muted">เก็บเกี่ยวแล้ว ล้างโต๊ะก่อนเริ่มรอบใหม่</span>
        </span>
      ))}

      {isEmpty && (
        <>
          <span className="flex items-baseline gap-1.5">
            <span className="font-display text-xl font-bold text-accent">{(table.capacity_plants || 0).toLocaleString('th-TH')}</span>
            <span className="text-[13px] text-muted">ต้นที่ปลูกได้</span>
          </span>
          <LastCrop cycle={lastCycle} />
        </>
      )}

      <span className="mt-auto flex flex-wrap gap-1.5 text-xs">
        {growing.length > 0 && (
          <span className={`${chip} ${lastInput ? 'bg-sand text-sand-ink' : 'bg-track text-muted'}`}>
            <FlaskConical size={13} aria-hidden="true" />
            {lastInput ? `${activityKindOf(lastInput.kind).label} ${relativeDayLabel(lastInput.day, today)}` : 'ยังไม่ให้ปุ๋ย/ยา'}
          </span>
        )}
        <WorkChips work={work} today={today} />
        {growing.length > 0 && table.free_plants > 0 && <span className={`${chip} bg-track text-muted`}>ว่าง {table.free_plants} ต้น</span>}
        {isEmpty && !work?.overdue && !work?.next && <span className={`${chip} bg-green-1 text-accent`}><Plus size={13} aria-hidden="true" />พร้อมปลูก</span>}
      </span>
    </button>

    {action && (
      <div className="px-4 pb-4">
        <button type="button" onClick={() => onOpen(true)} aria-haspopup="dialog" className={`${buttonClass.secondary} w-full`}>
          <ActionIcon size={15} aria-hidden="true" />{action.label}
        </button>
      </div>
    )}
    </article>
  );
}

/**
 * The table lifted into ExpandPanel, as a full view: the table, its work chips and next step (a form,
 * open at once when the card's action button opened the panel), then the whole detail of the crop on
 * it (CycleDetail). Chips switch between crops on the table and its last few past rounds.
 * history: this table's cycles from /crop-cycles, newest first.
 */
export function TableDetail({ table, work, today, history, formOpen, onOpenForm, onCloseForm, onEditCycle, onCycleChanged, refreshKey, actions }) {
  const { growing, stage, group } = table.view;
  const isEmpty = group === 'empty';
  const isCleaning = group === 'cleaning';
  const lastInput = lastInputFor(growing, work);
  const current = isCleaning ? table.cycles.filter((cycle) => cycle.awaiting_cleanup) : growing;
  const past = history.filter((cycle) => !ACTIVE_CYCLE_STATUSES.includes(cycle.status) && !current.some((item) => item.id === cycle.id)).slice(0, 4);
  const [picked, setPicked] = useState(null);
  const options = [
    ...current.map((cycle) => [cycle.id, `${cycle.crop_name} · ${isCleaning ? 'รอล้างโต๊ะ' : 'ปลูกอยู่'}`]),
    ...past.map((cycle) => [cycle.id, `${cycle.crop_type?.name} · รอบ ${cycle.cycle_code}`]),
  ];
  // Falls back to the crop on the table now when the picked one is gone (e.g. after a status change).
  const shownId = options.some(([id]) => id === picked) ? picked : current[0]?.id ?? null;
  const action = nextAction(table);
  const ActionIcon = action?.icon;

  return (
    <div className="flex flex-col gap-5 p-5 sm:p-7">
      <header className="flex flex-col gap-1.5 pr-14">
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <h2 className="m-0 flex items-baseline gap-2">
            <span className="font-body text-base font-medium text-muted">โต๊ะ</span>
            <span className="font-display text-[44px] font-bold leading-none tracking-[-1px]">{table.table_number}</span>
          </h2>
          {stage && stageBadge(stage)}
          {isCleaning && <span className="inline-flex items-center gap-1 rounded-[10px] bg-sand px-2 py-0.5 text-xs font-semibold text-sand-ink"><Sparkles size={12} aria-hidden="true" />รอล้างโต๊ะ</span>}
          {isEmpty && <span className="rounded-[10px] border border-dashed border-muted/70 px-2 py-0.5 text-xs font-semibold text-muted">ว่าง</span>}
        </div>
        <p className="m-0 text-sm text-muted">
          รับได้ {(table.capacity_plants || 0).toLocaleString('th-TH')} ต้น
          {table.used_plants ? ` · ปลูกอยู่ ${table.used_plants.toLocaleString('th-TH')} ต้น` : ''}
          {table.free_plants && table.used_plants ? ` · ว่าง ${table.free_plants.toLocaleString('th-TH')} ต้น` : ''}
        </p>
      </header>

      <div className="flex flex-wrap items-center gap-2">
        <div className="flex flex-1 flex-wrap gap-1.5 text-xs">
          {growing.length > 0 && (
            <span className={`${chip} ${lastInput ? 'bg-sand text-sand-ink' : 'bg-track text-muted'}`}>
              <FlaskConical size={13} aria-hidden="true" />
              {lastInput ? `${activityKindOf(lastInput.kind).label} ${relativeDayLabel(lastInput.day, today)}` : 'ยังไม่ให้ปุ๋ย/ยา'}
            </span>
          )}
          <WorkChips work={work} today={today} />
          {isEmpty && !work?.overdue && !work?.next && <span className={`${chip} bg-green-1 text-accent`}><Plus size={13} aria-hidden="true" />พร้อมปลูก {(table.capacity_plants || 0).toLocaleString('th-TH')} ต้น</span>}
        </div>
        {action && !formOpen && (
          <button type="button" onClick={onOpenForm} className={buttonClass.primary}>
            <ActionIcon size={16} aria-hidden="true" />{action.label}
          </button>
        )}
      </div>

      {action && formOpen && (
        <div className="max-w-xl">
          {isEmpty ? (
            <StartForm cropTypes={actions.cropTypes} batches={actions.batches} table={table} onCancel={onCloseForm} onSave={(values) => actions.startCycle(table, values)} />
          ) : isCleaning ? (
            <CleanupForm onCancel={onCloseForm} onSave={(day) => actions.finishCleanup(table, day)} />
          ) : (
            <StageForm table={table} onCancel={onCloseForm} onSave={actions.changeStage} />
          )}
        </div>
      )}

      {options.length > 1 && <ChipGroup label="แสดงรอบปลูก" options={options} value={shownId} onChange={setPicked} />}

      {shownId ? (
        <CycleDetail key={shownId} cycleId={shownId} embedded refreshKey={refreshKey} onChanged={onCycleChanged} onEdit={onEditCycle} />
      ) : (
        <p className="m-0 rounded-[20px] border-[1.5px] border-dashed border-line px-5 py-8 text-center text-sm text-muted">
          โต๊ะนี้ยังไม่เคยปลูก เริ่มรอบปลูกแรกได้จากปุ่มด้านบน
        </p>
      )}
    </div>
  );
}

/** Crops on a table (growing, or just harvested and waiting for cleaning), for the crop filter. */
export const cropsOnTable = (table) => [
  ...table.view.growing.map((cycle) => cycle.crop_name),
  ...(table.view.group === 'cleaning' ? table.cycles.filter((cycle) => cycle.awaiting_cleanup).map((cycle) => cycle.crop_name) : []),
];

const groupOrder = { ready: 0, bushed: 1, nursery: 2, cleaning: 3, empty: 4 };

/** Board order: by table number, or soonest harvest first (then cleaning, then empty). */
export function sortTables(tables, order) {
  if (order !== 'harvest') return tables;
  const nextHarvest = (table) => table.view.growing.reduce((first, cycle) => (cycle.expected_ready_on && (!first || cycle.expected_ready_on < first) ? cycle.expected_ready_on : first), null) || '9999';
  return [...tables].sort((a, b) => (groupOrder[a.view.group] >= 3 || groupOrder[b.view.group] >= 3
    ? groupOrder[a.view.group] - groupOrder[b.view.group] || a.table_number - b.table_number
    : nextHarvest(a).localeCompare(nextHarvest(b)) || a.table_number - b.table_number));
}
