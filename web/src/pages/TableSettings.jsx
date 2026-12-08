// Settings → โต๊ะปลูก: add tables, set how many plants each holds, and take tables out of use.
// A retired table is hidden from the board and planning but kept, so old cycles still point at it.
import { useEffect, useState } from 'react';
import { ChevronDown, Plus, RotateCcw } from 'lucide-react';
import { api } from '../lib/api';
import { Card, buttonClass, inputClass } from '../components/ui';
import { useDialog } from '../components/DialogProvider';
import { BOARD_GROUPS, describeTable } from './farm/TableBoard';

const groupLabel = Object.fromEntries(BOARD_GROUPS.map((group) => [group.key, group.label]));
const groupColor = Object.fromEntries(BOARD_GROUPS.map((group) => [group.key, group.color]));

/** The API answers in English; say it in Thai for the farm. */
function thaiError(failure, number) {
  const text = failure?.message || '';
  if (text.includes('already exists')) return `มีโต๊ะ ${number} อยู่แล้ว เลือกเลขอื่น`;
  if (text.includes('still has a crop')) return 'โต๊ะนี้ยังมีผักหรือรอล้างอยู่ เลิกใช้ได้เมื่อโต๊ะว่างแล้ว';
  return text || 'บันทึกไม่สำเร็จ';
}

function CapacityInput({ table, onSaved, onError }) {
  const [value, setValue] = useState(String(table.capacity_plants));
  const [state, setState] = useState('');
  useEffect(() => setValue(String(table.capacity_plants)), [table.capacity_plants]);

  const save = async () => {
    const number = Number(value);
    if (String(table.capacity_plants) === value) return;
    if (!Number.isInteger(number) || number <= 0) {
      setValue(String(table.capacity_plants));
      onError('ความจุต้องเป็นจำนวนต้นมากกว่า 0');
      return;
    }
    setState('saving');
    try {
      await api(`/tables/${table.id}`, { method: 'PATCH', body: JSON.stringify({ capacity_plants: number }) });
      setState('saved');
      onSaved();
    } catch (failure) {
      setValue(String(table.capacity_plants));
      setState('');
      onError(thaiError(failure));
    }
  };

  return (
    <label className="flex items-center gap-2 text-[13px] text-muted">
      <span className="sr-only">ความจุโต๊ะ {table.table_number}</span>
      <input
        type="number"
        min="1"
        step="1"
        inputMode="numeric"
        value={value}
        onChange={(event) => { setValue(event.target.value); setState(''); }}
        onBlur={save}
        onKeyDown={(event) => { if (event.key === 'Enter') event.currentTarget.blur(); }}
        className={`${inputClass} min-h-10 w-24 px-3 text-right`}
      />
      ต้น
      <span aria-live="polite" className="min-w-[3.5rem] text-xs">{state === 'saving' ? 'กำลังบันทึก…' : state === 'saved' ? 'บันทึกแล้ว' : ''}</span>
    </label>
  );
}

export default function TableSettings({ onMessage }) {
  const { confirm } = useDialog();
  const [board, setBoard] = useState([]);
  const [retired, setRetired] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [newNumber, setNewNumber] = useState('');
  const [newCapacity, setNewCapacity] = useState('');
  const [adding, setAdding] = useState(false);

  const load = async () => {
    const [active, all] = await Promise.all([api('/tables/board'), api('/tables?include_retired=true')]);
    setBoard(active);
    setRetired(all.filter((table) => table.retired_at));
  };

  useEffect(() => {
    load().catch((failure) => onMessage(failure.message)).finally(() => setLoading(false));
  }, []);

  const nextNumber = Math.max(0, ...board.map((table) => table.table_number), ...retired.map((table) => table.table_number)) + 1;
  const totalCapacity = board.reduce((sum, table) => sum + table.capacity_plants, 0);

  const addTable = async (event) => {
    event.preventDefault();
    const number = newNumber ? Number(newNumber) : nextNumber;
    setAdding(true);
    try {
      await api('/tables', {
        method: 'POST',
        body: JSON.stringify({ table_number: newNumber ? number : undefined, capacity_plants: newCapacity ? Number(newCapacity) : undefined }),
      });
      setNewNumber('');
      setNewCapacity('');
      setOpen(true);
      await load();
      onMessage(`เพิ่มโต๊ะ ${number} แล้ว`);
    } catch (failure) {
      onMessage(thaiError(failure, number));
    } finally {
      setAdding(false);
    }
  };

  const retire = async (table) => {
    const ok = await confirm({
      title: `เลิกใช้โต๊ะ ${table.table_number}`,
      message: 'โต๊ะจะหายจากกระดานและการวางแผนปลูก ประวัติรอบปลูกเก่ายังอยู่ครบ นำกลับมาใช้ได้ภายหลัง',
      confirmLabel: 'เลิกใช้โต๊ะ',
      danger: true,
    });
    if (!ok) return;
    try {
      await api(`/tables/${table.id}/retire`, { method: 'POST' });
      await load();
      onMessage(`เลิกใช้โต๊ะ ${table.table_number} แล้ว`);
    } catch (failure) {
      onMessage(thaiError(failure));
    }
  };

  const restore = async (table) => {
    try {
      await api(`/tables/${table.id}/restore`, { method: 'POST' });
      await load();
      onMessage(`นำโต๊ะ ${table.table_number} กลับมาใช้แล้ว`);
    } catch (failure) {
      onMessage(thaiError(failure));
    }
  };

  return (
    <Card className="rise-in flex flex-col" style={{ animationDelay: '45ms' }}>
      <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="text-sm">
          <h2 className="m-0 font-display text-lg font-bold">โต๊ะปลูก</h2>
          <p className="m-0 text-muted">
            {loading ? 'กำลังโหลด…' : `ใช้งาน ${board.length} โต๊ะ · รับได้รวม ${totalCapacity.toLocaleString('th-TH')} ต้น`}
            {retired.length > 0 && ` · เลิกใช้ ${retired.length} โต๊ะ`}
          </p>
        </div>
        <form onSubmit={addTable} aria-label="เพิ่มโต๊ะ" className="flex flex-wrap items-end gap-2">
          <label className="flex flex-col gap-1 text-[13px] font-medium text-muted">
            เลขโต๊ะ
            <input type="number" min="1" step="1" inputMode="numeric" value={newNumber} onChange={(event) => setNewNumber(event.target.value)} placeholder={String(nextNumber)} className={`${inputClass} w-24`} />
          </label>
          <label className="flex flex-col gap-1 text-[13px] font-medium text-muted">
            ความจุ (ต้น)
            <input type="number" min="1" step="1" inputMode="numeric" value={newCapacity} onChange={(event) => setNewCapacity(event.target.value)} placeholder="200" className={`${inputClass} w-28`} />
          </label>
          <button type="submit" disabled={adding || loading} className={buttonClass.primary}>
            <Plus size={16} aria-hidden="true" />
            {adding ? 'กำลังเพิ่ม…' : 'เพิ่มโต๊ะ'}
          </button>
        </form>
      </div>

      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="flex min-h-12 items-center justify-between gap-3 border-t border-line px-5 text-left text-sm font-semibold transition-colors hover:bg-track/40"
      >
        แก้ความจุหรือเลิกใช้รายโต๊ะ
        <ChevronDown size={18} aria-hidden="true" className={`transition-transform duration-200 ${open ? 'rotate-180' : ''}`} />
      </button>

      {open && (
        <div className="flex flex-col gap-4 border-t border-line p-4">
          <ul className="m-0 grid list-none gap-2.5 p-0 sm:grid-cols-2 xl:grid-cols-3">
            {board.map((table) => {
              const { group, growing } = describeTable(table);
              const busy = table.cycles.length > 0;
              const crops = [...new Set(growing.map((cycle) => cycle.crop_name))].join(', ');
              return (
                <li key={table.id} className="flex flex-col gap-2 rounded-[18px] border border-line bg-surface p-3">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-display text-base font-bold">โต๊ะ {table.table_number}</span>
                    <span className="inline-flex min-w-0 items-center gap-1.5 text-xs text-muted">
                      <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: groupColor[group] }} aria-hidden="true" />
                      <span className="truncate">{groupLabel[group]}{crops && ` · ${crops}`}</span>
                    </span>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <CapacityInput table={table} onSaved={() => load()} onError={onMessage} />
                    <button
                      type="button"
                      onClick={() => retire(table)}
                      disabled={busy}
                      title={busy ? 'ยังมีผักหรือรอล้างอยู่ เลิกใช้ได้เมื่อโต๊ะว่าง' : `เลิกใช้โต๊ะ ${table.table_number}`}
                      className="min-h-10 shrink-0 rounded-full px-3 text-[13px] font-medium text-low transition-colors hover:bg-low/10 disabled:cursor-not-allowed disabled:text-muted disabled:hover:bg-transparent"
                    >
                      เลิกใช้
                    </button>
                  </div>
                </li>
              );
            })}
          </ul>

          {retired.length > 0 && (
            <section aria-label="โต๊ะที่เลิกใช้" className="flex flex-col gap-2">
              <h3 className="m-0 text-sm font-semibold text-muted">เลิกใช้แล้ว</h3>
              <ul className="m-0 flex list-none flex-wrap gap-2 p-0">
                {retired.map((table) => (
                  <li key={table.id} className="inline-flex items-center gap-1 rounded-full border border-dashed border-line py-1 pr-1 pl-3.5 text-sm">
                    โต๊ะ {table.table_number}
                    <button type="button" onClick={() => restore(table)} className="inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-[13px] font-medium text-accent transition-colors hover:bg-track">
                      <RotateCcw size={14} aria-hidden="true" /> นำกลับมาใช้
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </Card>
  );
}
