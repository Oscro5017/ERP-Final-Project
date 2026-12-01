import { useState, useEffect } from 'react';
import { CheckCircle2, Circle, Plus, ArrowRight, Calendar } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { formatThaiDate, getLocalDateString, getRelativeDayLabel } from '../utils/dateUtils';
import PlantingPrompt from './PlantingPrompt';
import ThaiDateInput from './ThaiDateInput';
import { MASKED_TEXT } from '../utils/masking';

export default function TaskWidget({ onToast }) {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState([]);
  const [loading, setLoading] = useState(true);
  const [showAddForm, setShowAddForm] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDueDate, setNewDueDate] = useState(getLocalDateString());
  const [submitting, setSubmitting] = useState(false);
  const [plantingLineId, setPlantingLineId] = useState(null);

  const loadTasks = async () => {
    try {
      setLoading(true);
      // Fetch pending tasks
      const allPending = await api('/tasks?status=pending');
      const nextWeek = new Date();
      nextWeek.setDate(nextWeek.getDate() + 7);
      const nextWeekStr = getLocalDateString(nextWeek);

      // Filter tasks due <= today + 7 days
      const filtered = allPending.filter((t) => t.due_date <= nextWeekStr);
      setTasks(filtered);
    } catch (err) {
      if (onToast) onToast(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadTasks();
  }, []);

  const handleMarkDone = async (task) => {
    try {
      // Optimistic update
      setTasks((prev) => prev.filter((t) => t.id !== task.id));
      const updated = await api(`/tasks/${task.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'done' }),
      });
      if (updated.planting_ready) setPlantingLineId(updated.order_line_id);
      if (onToast) onToast(`เสร็จสิ้นงาน: "${task.is_masked ? MASKED_TEXT : task.title}"`);
    } catch (err) {
      if (onToast) onToast(err.message);
      await loadTasks();
    }
  };

  const handleQuickAdd = async (e) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    try {
      setSubmitting(true);
      await api('/tasks', {
        method: 'POST',
        body: JSON.stringify({
          title: newTitle.trim(),
          due_date: newDueDate,
          status: 'pending',
          source: 'manual',
        }),
      });
      setNewTitle('');
      setShowAddForm(false);
      if (onToast) onToast('เพิ่มงานใหม่สำเร็จ');
      await loadTasks();
    } catch (err) {
      if (onToast) onToast(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const fieldClass = 'min-h-12 rounded-input border border-line bg-surface px-4 text-sm text-ink shadow-sunken outline-none focus:border-accent';

  return (
    <section className="rounded-card border border-line bg-surface shadow-card">
      <PlantingPrompt
        lineId={plantingLineId}
        onClose={() => setPlantingLineId(null)}
        onCreated={(count) => { setPlantingLineId(null); if (onToast) onToast(`สร้างรอบปลูก ${count} รอบแล้ว`); loadTasks(); }}
      />
      <div className="flex flex-wrap items-center justify-between gap-3 px-5 pt-5 pb-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="m-0 font-display text-lg font-bold">งานที่ต้องทำใน 7 วัน</h2>
            <span className="inline-flex h-6 min-w-6 items-center justify-center rounded-full bg-track px-1.5 text-xs font-bold">{tasks.length}</span>
          </div>
          <p className="m-0 text-[13px] text-muted">งานที่ค้างอยู่และงานที่จะถึงกำหนดในสัปดาห์นี้</p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setShowAddForm((v) => !v)}
            aria-expanded={showAddForm}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full border border-line bg-surface px-4 text-sm font-semibold shadow-raised transition-colors hover:bg-track"
          >
            <Plus size={15} aria-hidden="true" />
            เพิ่มงาน
          </button>
          <button
            type="button"
            onClick={() => navigate('/activities')}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent hover:underline"
          >
            ดูทั้งหมด
            <ArrowRight size={15} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div className={`grid transition-[grid-template-rows] duration-300 ease-out ${showAddForm ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
        <div className="overflow-hidden">
          {showAddForm && (
            <form onSubmit={handleQuickAdd} className="mx-5 mb-4 flex flex-col gap-3 rounded-[20px] bg-green-1/60 p-4 sm:flex-row sm:items-end">
              <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-muted">
                ชื่องาน
                <input
                  type="text"
                  placeholder="เช่น ตรวจระบบน้ำ, ผสมปุ๋ยรอบใหม่"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  className={fieldClass}
                  autoFocus
                />
              </label>
              <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
                <span aria-hidden="true">วันครบกำหนด</span>
                <ThaiDateInput
                  value={newDueDate}
                  onChange={setNewDueDate}
                  label="วันครบกำหนด"
                  className="min-w-[170px] text-sm"
                />
              </div>
              <div className="flex gap-2">
                <button
                  type="submit"
                  disabled={submitting || !newTitle.trim()}
                  className="inline-flex min-h-11 items-center rounded-full bg-primary px-5 text-sm font-semibold text-on-primary shadow-raised disabled:opacity-50"
                >
                  {submitting ? 'กำลังบันทึก…' : 'บันทึก'}
                </button>
                <button
                  type="button"
                  onClick={() => setShowAddForm(false)}
                  className="inline-flex min-h-11 items-center rounded-full border border-line bg-surface px-4 text-sm"
                >
                  ยกเลิก
                </button>
              </div>
            </form>
          )}
        </div>
      </div>

      {loading ? (
        <p className="m-0 px-5 py-8 text-center text-sm text-muted">กำลังโหลดรายการงาน…</p>
      ) : tasks.length === 0 ? (
        <div className="mx-5 mb-5 flex flex-col items-center gap-1 rounded-[20px] border border-dashed border-line py-8 text-center">
          <span className="mb-1 flex h-12 w-12 items-center justify-center rounded-full bg-green-1 text-accent"><CheckCircle2 size={24} aria-hidden="true" /></span>
          <p className="m-0 text-sm font-semibold">ไม่มีงานค้างใน 7 วันนี้</p>
          <p className="m-0 text-[13px] text-muted">เพิ่มงานใหม่ได้จากปุ่ม "เพิ่มงาน"</p>
        </div>
      ) : (
        <ul className="m-0 list-none p-0 pb-2">
          {tasks.map((task) => {
            const relLabel = getRelativeDayLabel(task.due_date);
            const isOverdue = relLabel.includes('เกินกำหนด');
            const isToday = relLabel === 'วันนี้';
            const title = task.is_masked ? MASKED_TEXT : task.title;

            return (
              <li key={task.id} className="flex items-center gap-3 border-t border-line px-5 py-2.5 transition-colors hover:bg-track/40">
                <button
                  type="button"
                  onClick={() => handleMarkDone(task)}
                  aria-label={`ทำเสร็จ: ${title}`}
                  title="ทำเสร็จ"
                  className="group flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:text-accent"
                >
                  <Circle size={22} aria-hidden="true" className="group-hover:hidden" />
                  <CheckCircle2 size={22} aria-hidden="true" className="hidden group-hover:block" />
                </button>
                <div className="min-w-0 flex-1">
                  <p className="m-0 line-clamp-1 text-sm font-semibold">{title}</p>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[13px] text-muted">
                    <span className="inline-flex items-center gap-1"><Calendar size={12} aria-hidden="true" />{formatThaiDate(task.due_date)}</span>
                    {task.cycle_info && (
                      <span>· รอบ {task.cycle_info.cycle_code}{task.cycle_info.table_number ? ` โต๊ะ ${task.cycle_info.table_number}` : ''}</span>
                    )}
                    <span>· {task.source === 'auto' ? 'ระบบสร้าง' : 'บันทึกเอง'}</span>
                  </div>
                </div>
                <span
                  className={`shrink-0 rounded-[10px] px-2.5 py-1 text-xs font-semibold ${
                    isOverdue ? 'bg-rose-100 text-low' : isToday ? 'bg-warn text-warn-ink' : 'bg-track text-muted'
                  }`}
                >
                  {relLabel}
                </span>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
