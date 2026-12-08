// How many seeds were sown and how many plants go on the table, for a new or edited crop cycle.
// Without these the table counts as full, and the seeds never leave the stock.
import { Field, inputClass } from '../../components/ui';

export const blankCounts = { seed_count: '', plant_count: '', deduct_seeds: true };

const wholeOrNull = (value) => (value === '' || value === null || value === undefined ? null : Math.round(Number(value)));

/** The counts as the API takes them; deduct_seeds only when a seed item can be cut. */
export function countsPayload(counts, crop) {
  const body = { seed_count: wholeOrNull(counts.seed_count), plant_count: wholeOrNull(counts.plant_count) };
  if (crop?.seed_product_id) body.deduct_seeds = Boolean(counts.deduct_seeds);
  return body;
}

export default function CycleCountFields({ counts, onChange, crop, free, capacity, isNew = true }) {
  const set = (field) => (event) => onChange({ ...counts, [field]: field === 'deduct_seeds' ? event.target.checked : event.target.value });
  const plants = Number(counts.plant_count) || Number(counts.seed_count) || 0;
  const room = free ?? capacity;
  const over = room !== null && room !== undefined && plants > room;
  return (
    <div className="flex flex-col gap-2">
      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="เมล็ดที่เพาะ (เมล็ด)">
          <input type="number" min="0" step="1" inputMode="numeric" value={counts.seed_count} onChange={set('seed_count')} className={inputClass} />
        </Field>
        <Field label="จำนวนต้นที่จะลงโต๊ะ (ต้น)" hint="ยังไม่รู้ใส่ตามแผนไว้ก่อน ตอนลงปลูกระบบจะถามจำนวนจริง">
          <input type="number" min="0" step="1" inputMode="numeric" value={counts.plant_count} onChange={set('plant_count')} className={inputClass} />
        </Field>
      </div>
      {room !== null && room !== undefined && (
        <p className={`m-0 text-xs ${over ? 'font-semibold text-low' : 'text-muted'}`}>
          {over ? `เกินที่ว่างของโต๊ะ (ว่าง ${room.toLocaleString('th-TH')} ต้น)` : `โต๊ะนี้ว่าง ${room.toLocaleString('th-TH')} ต้น${capacity ? ` จาก ${capacity.toLocaleString('th-TH')}` : ''}`}
        </p>
      )}
      {!counts.plant_count && !counts.seed_count && <p className="m-0 text-xs text-muted">ถ้าไม่ใส่ทั้งสองช่อง ระบบจะนับว่ารอบนี้ใช้เต็มโต๊ะ</p>}
      {isNew && crop?.seed_product_id && (
        <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm">
          <input type="checkbox" checked={counts.deduct_seeds} onChange={set('deduct_seeds')} className="h-4 w-4 accent-[var(--accent)]" />
          ตัดเมล็ดที่เพาะออกจากคลัง
        </label>
      )}
    </div>
  );
}
