import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Link } from 'react-router-dom';
import {
  AlertTriangle, Check, ChevronDown, ChevronLeft, ChevronRight, History, Pencil, Plus, Search, Sprout, Trash2,
} from 'lucide-react';
import { api, getRole } from '../../lib/api';
import { getLocalDateString, getRelativeDayLabel } from '../../utils/dateUtils';
import { ISO_DAY, addDays, parseDay, weekStart } from '../../utils/calendarDays';
import { activityKindOf as kindOf, activityToneClass as toneClass } from '../../constants/activityKinds';
import PlantingPrompt from '../../components/PlantingPrompt';
import Modal from '../../components/Modal';
import { Card, ChipGroup, PageHeader, buttonClass, inputClass } from '../../components/ui';
import { formatMoney, formatQuantity } from '../../utils/format';
import { MASKED_NUMBER, MASKED_TEXT } from '../../utils/masking';
import { useDialog } from '../../components/DialogProvider';
import ActivityForm from './ActivityForm';
import ConfirmActualsDialog from './ConfirmActualsDialog';
import { EDITABLE_KINDS, needsActualsConfirm } from './activityFormSections';

const weekdayShort = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const monthLong = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' });
const dayLong = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long' });

function Activities() {
  const { confirm } = useDialog();
  const [searchParams] = useSearchParams();
  const today = getLocalDateString();
  const [tasks, setTasks] = useState([]);
  const [cycles, setCycles] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  // No day picked = every activity, grouped by day. ?date=YYYY-MM-DD (links from the farm calendar) picks that day.
  const [selectedDay, setSelectedDay] = useState(() => {
    const requested = searchParams.get('date');
    return requested && ISO_DAY.test(requested) ? requested : null;
  });
  // The week the day strip shows; it follows the picked day, and the arrows move it on their own.
  const [stripDay, setStripDay] = useState(() => selectedDay ?? today);
  const pickDay = (day) => {
    setSelectedDay(day);
    if (day) setStripDay(day);
  };
  const [formDate, setFormDate] = useState(today);
  const [editingId, setEditingId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  // Bumped after each save so open "linked" panels fetch again.
  const [revision, setRevision] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [plantingLineId, setPlantingLineId] = useState(null);
  const isOwner = getRole() === 'owner';

  const loadData = async (searchText = search, statusFilter = filter) => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams();
      if (statusFilter !== 'all') params.set('status', statusFilter);
      if (isOwner && searchText.trim()) params.set('q', searchText.trim());
      const taskPath = params.size ? `/tasks?${params.toString()}` : '/tasks';
      const [taskData, cycleData] = await Promise.all([api(taskPath), api('/crop-cycles')]);
      setTasks(taskData);
      setCycles(cycleData);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(() => loadData(search, filter), 250);
    return () => clearTimeout(timer);
  }, [search, filter]);

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(''), 3500);
    return () => clearTimeout(timer);
  }, [message]);

  const byDay = useMemo(() => {
    const groups = new Map();
    for (const task of tasks) {
      if (!groups.has(task.due_date)) groups.set(task.due_date, []);
      groups.get(task.due_date).push(task);
    }
    // Pending first, then by id so new work sits at the bottom.
    for (const list of groups.values()) list.sort((a, b) => (a.status === b.status ? a.id - b.id : a.status === 'pending' ? -1 : 1));
    return groups;
  }, [tasks]);

  const overdue = tasks
    .filter((task) => task.status === 'pending' && task.due_date < today)
    .sort((a, b) => a.due_date.localeCompare(b.due_date));

  const monday = weekStart(stripDay);
  const week = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const searching = isOwner && search.trim() !== '';
  const showingDay = !searching && selectedDay !== null;
  // Every day: today and what comes next first (soonest at the top), then the past, newest first.
  const allDays = [...byDay.keys()];
  const upcomingDays = allDays.filter((day) => day >= today).sort();
  const pastDays = allDays.filter((day) => day < today).sort().reverse();
  const shownCount = showingDay ? (byDay.get(selectedDay) || []).length : tasks.length;

  const openCreateForm = () => {
    setEditingId(null);
    setFormDate(!selectedDay || selectedDay < today ? today : selectedDay);
    setIsFormOpen(true);
  };

  const openEditForm = (task) => {
    if (task.is_masked) return;
    setEditingId(task.id);
    setIsFormOpen(true);
  };

  const onSaved = async (activity, wasEditing) => {
    setIsFormOpen(false);
    setMessage(wasEditing ? 'บันทึกการแก้ไขแล้ว' : 'เพิ่มงานแล้ว');
    const day = activity.status === 'done' ? activity.done_on || activity.planned_date : activity.planned_date;
    if (selectedDay && day) pickDay(day);
    setRevision((value) => value + 1);
    await loadData();
  };

  const [confirming, setConfirming] = useState(null);

  const updateTaskStatus = async (task) => {
    const nextStatus = task.status === 'done' ? 'pending' : 'done';
    if (nextStatus === 'done' && EDITABLE_KINDS.includes(task.kind) && !task.is_masked) {
      // Planned work with figures: confirm the real ones first.
      try {
        const activity = await api(`/activities/${task.id}`);
        if (needsActualsConfirm(activity)) {
          setConfirming(activity);
          return;
        }
      } catch (error) {
        setMessage(error.message);
        return;
      }
    }
    // Show the change at once; put it back if the server refuses.
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item)));
    try {
      const updated = await api(`/tasks/${task.id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      setTasks((current) => current.map((item) => (item.id === task.id ? updated : item)));
      setRevision((value) => value + 1);
      if (updated.planting_ready) setPlantingLineId(updated.order_line_id);
    } catch (error) {
      setTasks((current) => current.map((item) => (item.id === task.id ? task : item)));
      setMessage(error.message);
    }
  };

  const onConfirmedDone = async (activity) => {
    setConfirming(null);
    setMessage('บันทึกว่าทำเสร็จแล้ว');
    setRevision((value) => value + 1);
    if (activity.planting_ready) setPlantingLineId(activity.order_line_id);
    await loadData();
  };

  const deleteTask = async (task) => {
    if (!await confirm(`ลบงาน “${task.is_masked ? MASKED_TEXT : task.title}” ใช่หรือไม่`)) return;
    try {
      await api(`/tasks/${task.id}`, { method: 'DELETE' });
      setTasks((current) => current.filter((item) => item.id !== task.id));
      setMessage('ลบงานแล้ว');
    } catch (error) {
      setMessage(error.message);
    }
  };

  const renderTask = (task, index, list) => (
    <TimelineItem
      key={task.id}
      task={task}
      revision={revision}
      isLast={index === list.length - 1}
      overdue={task.status === 'pending' && task.due_date < today}
      onToggle={() => updateTaskStatus(task)}
      onEdit={() => openEditForm(task)}
      onDelete={() => deleteTask(task)}
      onPlant={() => setPlantingLineId(task.order_line_id)}
    />
  );

  const weekLabel = (() => {
    const first = monthLong.format(parseDay(week[0]));
    const last = monthLong.format(parseDay(week[6]));
    return first === last ? first : `${first.split(' ')[0]} – ${last}`;
  })();

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow={weekLabel} title="กิจกรรม">
        {isOwner && (
          <label className={`${inputClass} flex w-full items-center gap-2 sm:w-72`}>
            <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="ค้นหางาน" placeholder="ชื่องาน โต๊ะ หรือรอบปลูก" className="min-w-0 flex-1 bg-transparent outline-none" />
          </label>
        )}
        <button type="button" onClick={openCreateForm} className={buttonClass.primary}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />เพิ่มงาน
        </button>
      </PageHeader>

      {!searching && (
        <div className="rise-in flex items-center gap-1 sm:gap-2">
          <button type="button" onClick={() => setStripDay(addDays(stripDay, -7))} aria-label="สัปดาห์ก่อน" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track">
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div role="group" aria-label="ดูเฉพาะวัน (กดซ้ำเพื่อดูทุกวัน)" className="grid flex-1 grid-cols-7 gap-1 sm:gap-2">
            {week.map((day) => {
              const list = byDay.get(day) || [];
              const pending = list.filter((task) => task.status === 'pending').length;
              const selected = day === selectedDay;
              const date = parseDay(day);
              return (
                <button
                  key={day}
                  type="button"
                  aria-pressed={selected}
                  aria-label={`${dayLong.format(date)} ${list.length} งาน`}
                  onClick={() => pickDay(selected ? null : day)}
                  className={`flex h-[70px] min-w-0 flex-col items-center justify-center gap-px rounded-[14px] shadow-raised sm:rounded-[18px] transition-colors duration-200 ${
                    selected ? 'bg-primary text-on-primary' : 'border border-line bg-surface hover:bg-track'
                  }`}
                >
                  <span className={`text-xs ${selected ? '' : 'text-muted'}`}>{day === today ? 'วันนี้' : weekdayShort[date.getDay()]}</span>
                  <span className="font-display text-lg leading-tight font-bold">{date.getDate()}</span>
                  <span className={`text-xs ${selected ? '' : pending ? 'text-ink' : 'text-muted'}`}>{list.length ? <>{list.length}<span className="hidden sm:inline"> งาน</span></> : '—'}</span>
                </button>
              );
            })}
          </div>
          <button type="button" onClick={() => setStripDay(addDays(stripDay, 7))} aria-label="สัปดาห์ถัดไป" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track">
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChipGroup label="กรองสถานะงาน" value={filter} onChange={setFilter} options={[['all', 'ทั้งหมด'], ['pending', 'ค้างอยู่'], ['done', 'เสร็จแล้ว']]} />
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted" aria-live="polite">
            {showingDay ? `${dayLong.format(parseDay(selectedDay))} · ${shownCount} งาน` : `ทุกวัน · ${shownCount} งาน`}
          </span>
          {showingDay ? (
            <button type="button" onClick={() => pickDay(null)} className={`${buttonClass.secondary} min-h-[38px] px-4`}>แสดงทุกวัน</button>
          ) : !searching && (
            <button type="button" onClick={() => pickDay(today)} className={`${buttonClass.secondary} min-h-[38px] px-4`}>เฉพาะวันนี้</button>
          )}
        </div>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <div key={showingDay ? selectedDay : searching ? 'search' : 'all'} className="rise-in flex flex-col gap-5">
          {isLoading && tasks.length === 0 ? (
            <p className="m-0 py-12 text-center text-sm text-muted">กำลังโหลดงาน…</p>
          ) : showingDay ? (
            <DaySection day={selectedDay} list={byDay.get(selectedDay) || []} today={today} renderTask={renderTask} onAdd={openCreateForm} />
          ) : allDays.length === 0 ? (
            searching
              ? <EmptyDay title="ไม่พบงานที่ค้นหา" body="ลองค้นด้วยชื่องาน เลขโต๊ะ หรือรหัสรอบปลูก" />
              : <EmptyDay title="ยังไม่มีงาน" body="เพิ่มงานล่วงหน้าไว้ ระบบจะแจ้งเตือนเมื่อถึงวัน" onAdd={openCreateForm} />
          ) : (
            <>
              {upcomingDays.map((day) => <DaySection key={day} day={day} list={byDay.get(day)} today={today} renderTask={renderTask} />)}
              {pastDays.length > 0 && (
                <div className="flex items-center gap-3 pt-1 text-sm font-semibold text-muted">
                  <span>ย้อนหลัง</span>
                  <span aria-hidden="true" className="h-px flex-1 bg-line" />
                </div>
              )}
              {pastDays.map((day) => <DaySection key={day} day={day} list={byDay.get(day)} today={today} renderTask={renderTask} />)}
            </>
          )}
        </div>

        <Card className="rise-in flex flex-col py-2" style={{ animationDelay: '60ms' }}>
          <div className="flex items-center gap-2 px-5 py-3">
            <AlertTriangle size={18} className={overdue.length ? 'text-low' : 'text-muted'} aria-hidden="true" />
            <h2 className="m-0 font-display text-lg font-bold">เลยกำหนด</h2>
            <span className={`ml-auto rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${overdue.length ? 'bg-rose-100 text-low' : 'bg-track text-muted'}`}>{overdue.length} งาน</span>
          </div>
          {overdue.length === 0 ? (
            <p className="m-0 border-t border-line px-5 py-6 text-sm text-muted">ไม่มีงานค้างจากวันก่อน</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {overdue.slice(0, 10).map((task) => (
                <li key={task.id} className="flex items-center gap-1 border-t border-line py-1 pr-3 pl-2">
                  <button type="button" onClick={() => updateTaskStatus(task)} aria-label={`ทำเสร็จ: ${task.is_masked ? MASKED_TEXT : task.title}`} title="ทำเสร็จ" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-green-1 hover:text-accent">
                    <Check size={18} aria-hidden="true" />
                  </button>
                  <button type="button" onClick={() => { setSearch(''); pickDay(task.due_date); }} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-tile px-1 text-left hover:text-accent">
                    <span className="line-clamp-1 text-sm font-semibold">{task.is_masked ? MASKED_TEXT : task.title}</span>
                    <span className="text-[13px] text-low">{getRelativeDayLabel(task.due_date)}</span>
                  </button>
                </li>
              ))}
              {overdue.length > 10 && <li className="border-t border-line px-5 py-3 text-[13px] text-muted">และอีก {overdue.length - 10} งาน</li>}
            </ul>
          )}
        </Card>
      </div>

      <Modal isOpen={isFormOpen} title={editingId ? 'แก้ไขงาน' : 'เพิ่มงาน'} onClose={() => setIsFormOpen(false)} wide>
        {isFormOpen && (
          <ActivityForm
            key={editingId ?? `new-${formDate}`}
            editingId={editingId}
            initialDate={formDate}
            cycles={cycles}
            onCancel={() => setIsFormOpen(false)}
            onSaved={onSaved}
          />
        )}
      </Modal>
      {confirming && <ConfirmActualsDialog activity={confirming} onCancel={() => setConfirming(null)} onDone={onConfirmedDone} />}

      {message && (
        <p role="status" className="fixed right-6 bottom-6 z-[60] m-0 rounded-[18px] bg-insight px-4 py-3 text-sm font-medium text-insight-ink shadow-card rise-in">{message}</p>
      )}

      <PlantingPrompt
        lineId={plantingLineId}
        onClose={() => setPlantingLineId(null)}
        onCreated={async (count) => { setPlantingLineId(null); await loadData(); setMessage(`สร้างรอบปลูก ${count} รอบแล้ว`); }}
      />
    </div>
  );
}

function TimelineItem({ task, revision, isLast, overdue, onToggle, onEdit, onDelete, onPlant }) {
  const [showLinks, setShowLinks] = useState(false);
  const kind = kindOf(task);
  const Icon = kind.icon;
  const done = task.status === 'done';
  const title = task.is_masked ? MASKED_TEXT : task.title;
  const costs = [task.labor_cost, task.extra_cost].filter((value) => value !== null && value !== undefined);
  const hasCost = task.is_masked ? task.labor_cost !== null || task.extra_cost !== null : costs.length > 0;
  const total = costs.reduce((sum, value) => sum + Number(value), 0);

  return (
    <li data-focus={`activities-${task.id}`} className="flex gap-3 rounded-[18px]">
      <div className="hidden w-11 shrink-0 flex-col items-center gap-1.5 pt-2 sm:flex">
        <span className={`flex h-11 w-11 items-center justify-center rounded-full ${toneClass[kind.tone || 'default']}`}>
          <Icon size={18} aria-hidden="true" />
        </span>
        {!isLast && <span aria-hidden="true" className="w-0.5 flex-1 rounded-full bg-line" />}
      </div>
      <article
        className={`flex min-w-0 flex-1 flex-col gap-2 rounded-[22px] border px-4 py-3 shadow-card transition-colors duration-200 ${
          done ? 'border-line bg-surface/70' : overdue ? 'border-[color-mix(in_oklab,var(--low)_35%,var(--border))] bg-surface' : 'border-line bg-surface'
        }`}
      >
        <div className="flex items-start gap-3">
          <button
            type="button"
            onClick={onToggle}
            aria-pressed={done}
            aria-label={done ? `เปลี่ยนกลับเป็นงานค้าง: ${title}` : `ทำเสร็จ: ${title}`}
            title={done ? 'เปลี่ยนกลับเป็นงานค้าง' : 'ทำเสร็จ'}
            className={`-mt-1 -ml-1 inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors duration-200 ${
              done ? 'bg-accent text-on-accent' : 'border-2 border-line text-transparent hover:border-accent hover:text-accent'
            }`}
          >
            <Check size={18} strokeWidth={3} aria-hidden="true" />
          </button>
          <div className="min-w-0 flex-1">
            <p className={`m-0 text-[15px] font-semibold transition-colors ${done ? 'text-muted line-through' : ''}`}>{title}</p>
            <p className="m-0 mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-[13px] text-muted">
              <span className={`rounded-[10px] px-2 py-px text-xs font-semibold ${toneClass[kind.tone || 'default']}`}>{kind.label}</span>
              <span>{task.cycle_info
                ? `โต๊ะ ${task.cycle_info.table_number} · ${task.cycle_info.crop_name} · รอบ ${task.cycle_info.cycle_code}`
                : task.cycle_count > 1 ? `${task.cycle_count} รอบปลูก` : 'ไม่ผูกกับรอบปลูก'}</span>
              <span>· {task.source === 'auto' ? 'ระบบสร้าง' : 'บันทึกเอง'}</span>
              {overdue && <span className="font-semibold text-low">· {getRelativeDayLabel(task.due_date)}</span>}
            </p>
          </div>
          <div className="-mt-1 -mr-1 flex shrink-0 items-center">
            {task.planting_ready && (
              <button type="button" onClick={onPlant} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-accent hover:bg-green-1">สร้างรอบปลูก</button>
            )}
            {!task.is_masked && (
              <button type="button" onClick={onEdit} aria-label={`แก้ไขงาน ${title}`} title="แก้ไข" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-track hover:text-ink">
                <Pencil size={16} aria-hidden="true" />
              </button>
            )}
            <button type="button" onClick={onDelete} aria-label={`ลบงาน ${title}`} title="ลบ" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-rose-50 hover:text-low">
              <Trash2 size={16} aria-hidden="true" />
            </button>
          </div>
        </div>

        {hasCost && (
          <div className="flex justify-between border-t border-dashed border-line pt-2 text-[13px]">
            <span className="text-muted">ค่าใช้จ่าย{task.worker_count ? ` · คนงาน ${task.worker_count} คน` : ''}</span>
            <span className="font-semibold">{task.is_masked ? MASKED_NUMBER : formatMoney(total)}</span>
          </div>
        )}

        <button
          type="button"
          onClick={() => setShowLinks((value) => !value)}
          aria-expanded={showLinks}
          className="-mx-1 -mb-1 inline-flex min-h-9 items-center gap-1 self-start rounded-full px-2 text-[13px] font-semibold text-accent hover:bg-green-1"
        >
          สิ่งที่เชื่อมโยง
          <ChevronDown size={15} aria-hidden="true" className={`transition-transform ${showLinks ? 'rotate-180' : ''}`} />
        </button>
        {showLinks && <ActivityLinks activityId={task.id} revision={revision} />}
      </article>
    </li>
  );
}

const linkClass = 'inline-flex min-h-8 items-center gap-1 rounded-full border border-line bg-surface px-3 text-xs font-semibold text-ink shadow-raised hover:bg-track';
const stockWords = {
  deducted: ['ตัดสต็อกแล้ว', 'text-accent'],
  on_done: ['จะปรับสต็อกเมื่อทำเสร็จ', 'text-muted'],
  in_document: ['ปรับสต็อกผ่านเอกสารซื้อขายแล้ว', 'text-accent'],
  not_linked: ['ไม่ได้ผูกกับของในคลัง', 'text-muted'],
};

/** What an activity is tied to: crop cycles, items and their stock, expenses; each opens its page. */
function ActivityLinks({ activityId, revision }) {
  const [links, setLinks] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    api(`/activities/${activityId}/links`)
      .then((data) => { if (!cancelled) { setLinks(data); setError(''); } })
      .catch((exc) => { if (!cancelled) setError(exc.message); });
    return () => { cancelled = true; };
  }, [activityId, revision]);

  if (error) return <p className="m-0 text-sm text-low">{error}</p>;
  if (!links) return <p className="m-0 text-sm text-muted">กำลังโหลด…</p>;
  const masked = (value, show) => (links.is_masked ? MASKED_NUMBER : show(value));

  return (
    <div className="flex flex-col gap-3 rounded-[18px] bg-track/50 p-3 text-[13px]">
      <LinkGroup title="รอบปลูก">
        {links.targets.length === 0 ? <span className="text-muted">งานของทั้งฟาร์ม ไม่ผูกกับรอบปลูก</span> : links.targets.map((target) => (
          target.crop_cycle_id ? (
            <Link key={`c${target.crop_cycle_id}`} to={`/plots/${target.crop_cycle_id}`} className={linkClass}>
              โต๊ะ {target.table_number} · {target.crop_name} · {target.cycle_code}
              {links.targets.length > 1 && target.share !== null && <span className="font-normal text-muted">{Math.round(target.share * 100)}%</span>}
            </Link>
          ) : (
            <Link key={`t${target.table_id}`} to={`/plots?focus=tables-${target.table_id}`} className={linkClass}>โต๊ะ {target.table_number}</Link>
          )
        ))}
      </LinkGroup>

      <LinkGroup title="ของที่ใช้">
        {links.items.length === 0 ? <span className="text-muted">ไม่ได้ใช้ของจากคลัง</span> : (
          <ul className="m-0 flex w-full list-none flex-col gap-1.5 p-0">
            {links.items.map((item, index) => {
              const [label, tone] = stockWords[item.stock] || stockWords.not_linked;
              const to = item.movement_id
                ? `/warehouse/history?focus=stock_movements-${item.movement_id}`
                : item.product_id ? `/warehouse/items?focus=products-${item.product_id}` : null;
              return (
                <li key={`${item.product_id ?? 'x'}-${index}`} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-semibold">{item.name}</span>
                  <span className="tabular-nums">{masked(item.quantity, formatQuantity)} {item.unit}</span>
                  <span className={`text-xs ${tone}`}>· {label}</span>
                  {to && <Link to={to} className={`${linkClass} ml-auto`}>{item.movement_id ? 'ดูรายการสต็อก' : 'ดูในคลัง'}</Link>}
                </li>
              );
            })}
          </ul>
        )}
      </LinkGroup>

      {links.stock_document && (
        <LinkGroup title="เอกสารซื้อขาย">
          <span className={`font-semibold ${links.stock_document.status === 'void' ? 'text-muted line-through' : ''}`}>{links.stock_document.doc_no}</span>
          {links.stock_document.status === 'void' && <span className="rounded-[10px] bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-low">ยกเลิกแล้ว</span>}
          <Link to={`/warehouse/documents?focus=stock_documents-${links.stock_document.id}`} className={`${linkClass} ml-auto`}>ดูเอกสาร</Link>
        </LinkGroup>
      )}

      <LinkGroup title="ค่าใช้จ่ายในบัญชี">
        {links.expenses.length > 0 ? (
          <ul className="m-0 flex w-full list-none flex-col gap-1.5 p-0">
            {links.expenses.map((entry) => (
              <li key={entry.finance_entry_id} className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span>{entry.label}</span>
                <span className="font-semibold tabular-nums">{masked(entry.amount, formatMoney)}</span>
                <Link to={`/finance?focus=finance_entries-${entry.finance_entry_id}`} className={`${linkClass} ml-auto`}>ดูในบัญชี</Link>
              </li>
            ))}
          </ul>
        ) : <span className="text-muted">{links.cost === 'on_done' ? 'จะลงบัญชีเมื่อทำเสร็จ' : 'ไม่มีค่าใช้จ่าย'}</span>}
      </LinkGroup>

      <Link to={`/system-log?entity=activities-${activityId}`} className="inline-flex items-center gap-1.5 self-start text-xs font-semibold text-accent hover:underline">
        <History size={13} aria-hidden="true" />ดูในบันทึกระบบว่าระบบทำอะไรกับงานนี้บ้าง
      </Link>
    </div>
  );
}

function LinkGroup({ title, children }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs font-semibold text-muted">{title}</span>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

/** One day's heading and its activities; an empty picked day offers to add one. */
function DaySection({ day, list, today, renderTask, onAdd }) {
  return (
    <section aria-label={dayLong.format(parseDay(day))} className="flex flex-col gap-3">
      <h2 className="m-0 font-display text-lg font-bold">
        {dayLong.format(parseDay(day))}
        <span className="ml-2 font-body text-sm font-normal text-muted">{getRelativeDayLabel(day)}</span>
      </h2>
      {list.length === 0 ? (
        <EmptyDay title={day === today ? 'ยังไม่มีงานวันนี้' : 'ไม่มีงานในวันนี้'} body="เพิ่มงานล่วงหน้าไว้ ระบบจะแจ้งเตือนเมื่อถึงวัน" onAdd={onAdd} />
      ) : (
        <ol className="m-0 flex list-none flex-col gap-3 p-0">{list.map(renderTask)}</ol>
      )}
    </section>
  );
}

function EmptyDay({ title, body, onAdd }) {
  return (
    <Card className="flex flex-col items-center gap-2.5 border-dashed px-5 py-8 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-green-1 text-accent"><Sprout size={24} aria-hidden="true" /></span>
      <span className="font-display text-[17px] font-bold">{title}</span>
      <span className="text-sm text-muted">{body}</span>
      {onAdd && <button type="button" onClick={onAdd} className={buttonClass.primary}><Plus size={16} aria-hidden="true" />เพิ่มงาน</button>}
    </Card>
  );
}

export default Activities;
