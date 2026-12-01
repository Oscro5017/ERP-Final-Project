import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle, Check, ChevronLeft, ChevronRight, Droplets, FlaskConical, PackageOpen, Pencil, Plus, Scissors,
  Search, Shovel, Sparkles, Sprout, Trash2, Wrench,
} from 'lucide-react';
import { api, getRole } from '../../lib/api';
import { getLocalDateString, getRelativeDayLabel } from '../../utils/dateUtils';
import PlantingPrompt from '../../components/PlantingPrompt';
import ThaiDateInput from '../../components/ThaiDateInput';
import Modal from '../../components/Modal';
import { Card, ChipGroup, Field, PageHeader, buttonClass, inputClass } from '../../components/ui';
import { formatMoney } from '../../utils/format';
import { MASKED_NUMBER, MASKED_TEXT } from '../../utils/masking';
import { useDialog } from '../../components/DialogProvider';

const emptyForm = (date = getLocalDateString()) => ({ title: '', due_date: date, cycle_id: '' });

// Kind tag and icon. Fertilizer/spray use sand (inputs), stock alerts use warn, the rest sage (UI_GUIDE 6).
const KINDS = {
  nursery: { label: 'เพาะเมล็ด', icon: Sprout },
  transplant: { label: 'ย้ายปลูก', icon: Shovel },
  harvest: { label: 'เก็บเกี่ยว', icon: Scissors },
  fertilize: { label: 'ให้ปุ๋ย', icon: FlaskConical, tone: 'input' },
  spray: { label: 'พ่นยา', icon: Droplets, tone: 'input' },
  cleanup: { label: 'ทำความสะอาด', icon: Sparkles },
  stock_alert: { label: 'ของใกล้หมด', icon: PackageOpen, tone: 'alert' },
  order_planting: { label: 'ปลูกตามออเดอร์', icon: Sprout },
  general: { label: 'งานทั่วไป', icon: Wrench },
};
const kindOf = (task) => KINDS[task.kind] || KINDS.general;
const toneClass = {
  input: 'bg-sand text-sand-ink',
  alert: 'bg-warn text-warn-ink',
  default: 'bg-green-1 text-accent',
};

const weekdayShort = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];
const monthLong = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' });
const dayLong = new Intl.DateTimeFormat('th-TH', { weekday: 'long', day: 'numeric', month: 'long' });

const parseDay = (iso) => new Date(`${iso}T00:00:00`);
const addDays = (iso, days) => {
  const date = parseDay(iso);
  date.setDate(date.getDate() + days);
  return getLocalDateString(date);
};
/** Monday of the week that contains iso. */
const weekStart = (iso) => addDays(iso, -((parseDay(iso).getDay() + 6) % 7));

function Activities() {
  const { confirm } = useDialog();
  const today = getLocalDateString();
  const [tasks, setTasks] = useState([]);
  const [cycles, setCycles] = useState([]);
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [selectedDay, setSelectedDay] = useState(today);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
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

  const monday = weekStart(selectedDay);
  const week = Array.from({ length: 7 }, (_, index) => addDays(monday, index));
  const searching = isOwner && search.trim() !== '';
  const daysShown = searching ? [...byDay.keys()].sort() : [selectedDay];

  const openCreateForm = () => {
    setEditingId(null);
    setForm(emptyForm(selectedDay < today ? today : selectedDay));
    setIsFormOpen(true);
  };

  const openEditForm = (task) => {
    if (task.is_masked) return;
    setEditingId(task.id);
    setForm({ title: task.title, due_date: task.due_date, cycle_id: task.cycle_id ? String(task.cycle_id) : '' });
    setIsFormOpen(true);
  };

  const saveTask = async (event) => {
    event.preventDefault();
    if (!form.title.trim() || !form.due_date) return;
    setIsSaving(true);
    const payload = {
      title: form.title.trim(),
      due_date: form.due_date,
      cycle_id: form.cycle_id ? Number(form.cycle_id) : null,
    };
    try {
      if (editingId) {
        await api(`/tasks/${editingId}`, { method: 'PATCH', body: JSON.stringify(payload) });
        setMessage('บันทึกการแก้ไขแล้ว');
      } else {
        await api('/tasks', { method: 'POST', body: JSON.stringify({ ...payload, status: 'pending', source: 'manual' }) });
        setMessage('เพิ่มงานแล้ว');
      }
      setIsFormOpen(false);
      setSelectedDay(payload.due_date);
      await loadData();
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const updateTaskStatus = async (task) => {
    const nextStatus = task.status === 'done' ? 'pending' : 'done';
    // Show the change at once; put it back if the server refuses.
    setTasks((current) => current.map((item) => (item.id === task.id ? { ...item, status: nextStatus } : item)));
    try {
      const updated = await api(`/tasks/${task.id}`, { method: 'PATCH', body: JSON.stringify({ status: nextStatus }) });
      setTasks((current) => current.map((item) => (item.id === task.id ? updated : item)));
      if (updated.planting_ready) setPlantingLineId(updated.order_line_id);
    } catch (error) {
      setTasks((current) => current.map((item) => (item.id === task.id ? task : item)));
      setMessage(error.message);
    }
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
          <button type="button" onClick={() => setSelectedDay(addDays(selectedDay, -7))} aria-label="สัปดาห์ก่อน" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track">
            <ChevronLeft size={18} aria-hidden="true" />
          </button>
          <div role="group" aria-label="เลือกวัน" className="grid flex-1 grid-cols-7 gap-1 sm:gap-2">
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
                  onClick={() => setSelectedDay(day)}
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
          <button type="button" onClick={() => setSelectedDay(addDays(selectedDay, 7))} aria-label="สัปดาห์ถัดไป" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track">
            <ChevronRight size={18} aria-hidden="true" />
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-3">
        <ChipGroup label="กรองสถานะงาน" value={filter} onChange={setFilter} options={[['all', 'ทั้งหมด'], ['pending', 'ค้างอยู่'], ['done', 'เสร็จแล้ว']]} />
        {!searching && selectedDay !== today && (
          <button type="button" onClick={() => setSelectedDay(today)} className="inline-flex min-h-11 items-center rounded-full px-3 text-sm font-semibold text-accent hover:underline">กลับไปวันนี้</button>
        )}
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(300px,1fr)]">
        <div key={searching ? 'search' : selectedDay} className="rise-in flex flex-col gap-5">
          {isLoading && tasks.length === 0 ? (
            <p className="m-0 py-12 text-center text-sm text-muted">กำลังโหลดงาน…</p>
          ) : searching && daysShown.length === 0 ? (
            <EmptyDay title="ไม่พบงานที่ค้นหา" body="ลองค้นด้วยชื่องาน เลขโต๊ะ หรือรหัสรอบปลูก" />
          ) : daysShown.map((day) => {
            const list = byDay.get(day) || [];
            return (
              <section key={day} aria-label={dayLong.format(parseDay(day))} className="flex flex-col gap-3">
                <h2 className="m-0 font-display text-lg font-bold">
                  {dayLong.format(parseDay(day))}
                  <span className="ml-2 font-body text-sm font-normal text-muted">{getRelativeDayLabel(day)}</span>
                </h2>
                {list.length === 0 ? (
                  <EmptyDay title={day === today ? 'ยังไม่มีงานวันนี้' : 'ไม่มีงานในวันนี้'} body="เพิ่มงานล่วงหน้าไว้ ระบบจะแจ้งเตือนเมื่อถึงวัน" onAdd={openCreateForm} />
                ) : (
                  <ol className="m-0 flex list-none flex-col gap-3 p-0">
                    {list.map((task, index) => (
                      <TimelineItem
                        key={task.id}
                        task={task}
                        isLast={index === list.length - 1}
                        overdue={task.status === 'pending' && task.due_date < today}
                        onToggle={() => updateTaskStatus(task)}
                        onEdit={() => openEditForm(task)}
                        onDelete={() => deleteTask(task)}
                        onPlant={() => setPlantingLineId(task.order_line_id)}
                      />
                    ))}
                  </ol>
                )}
              </section>
            );
          })}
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
                  <button type="button" onClick={() => { setSearch(''); setSelectedDay(task.due_date); }} className="flex min-h-11 min-w-0 flex-1 flex-col justify-center rounded-xl px-1 text-left hover:text-accent">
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

      <Modal isOpen={isFormOpen} title={editingId ? 'แก้ไขงาน' : 'เพิ่มงาน'} onClose={() => setIsFormOpen(false)}>
        <form onSubmit={saveTask} className="flex flex-col gap-3.5">
          <Field label="ชื่องาน">
            <input value={form.title} onChange={(event) => setForm((current) => ({ ...current, title: event.target.value }))} required maxLength={200} placeholder="เช่น ตรวจระบบน้ำ" className={inputClass} autoFocus />
          </Field>
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            <span aria-hidden="true">วันครบกำหนด</span>
            <ThaiDateInput value={form.due_date} onChange={(value) => setForm((current) => ({ ...current, due_date: value }))} required label="วันครบกำหนด" className="text-sm" />
          </div>
          <Field label="รอบปลูก (ถ้ามี)">
            <select value={form.cycle_id} onChange={(event) => setForm((current) => ({ ...current, cycle_id: event.target.value }))} className={inputClass}>
              <option value="">ไม่ผูกกับรอบปลูก</option>
              {cycles.map((cycle) => <option key={cycle.id} value={cycle.id}>โต๊ะ {cycle.table.table_number} · {cycle.crop_type.name} · {cycle.cycle_code}</option>)}
            </select>
          </Field>
          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={() => setIsFormOpen(false)} className={buttonClass.secondary}>ยกเลิก</button>
            <button type="submit" disabled={isSaving} className={buttonClass.primary}>{isSaving ? 'กำลังบันทึก…' : 'บันทึก'}</button>
          </div>
        </form>
      </Modal>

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

function TimelineItem({ task, isLast, overdue, onToggle, onEdit, onDelete, onPlant }) {
  const kind = kindOf(task);
  const Icon = kind.icon;
  const done = task.status === 'done';
  const title = task.is_masked ? MASKED_TEXT : task.title;
  const costs = [task.labor_cost, task.extra_cost].filter((value) => value !== null && value !== undefined);
  const hasCost = task.is_masked ? task.labor_cost !== null || task.extra_cost !== null : costs.length > 0;
  const total = costs.reduce((sum, value) => sum + Number(value), 0);

  return (
    <li className="flex gap-3">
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
              <span>{task.cycle_info ? `โต๊ะ ${task.cycle_info.table_number} · ${task.cycle_info.crop_name} · รอบ ${task.cycle_info.cycle_code}` : 'ไม่ผูกกับรอบปลูก'}</span>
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
      </article>
    </li>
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
