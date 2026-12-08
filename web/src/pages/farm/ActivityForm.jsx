import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, ArrowRight, Info, Plus, Trash2, Zap } from 'lucide-react';
import { api } from '../../lib/api';
import { fetchAll } from '../../lib/lookups';
import { EDITABLE_KINDS, WASTE_REASONS, activityFormSections } from './activityFormSections';
import { getLocalDateString } from '../../utils/dateUtils';
import { ACTIVITY_KINDS, activityKindOf } from '../../constants/activityKinds';
import { ACTIVE_CYCLE_STATUSES } from '../../constants/cropCycleStatus';
import ThaiDateInput from '../../components/ThaiDateInput';
import { ChipGroup, Field, buttonClass, inputClass } from '../../components/ui';
import { formatMoney, formatQuantity } from '../../utils/format';

// Kinds the owner records by hand; the rest (sowing, transplant, harvest, ...) the system makes.
const KIND_OPTIONS = EDITABLE_KINDS.map((kind) => [kind, ACTIVITY_KINDS[kind].label]);
const TITLE_HINTS = {
  general: 'เช่น ตรวจระบบน้ำ', water: 'เช่น รดน้ำเช้า', fertilize: 'เช่น ใส่ปุ๋ยสูตรเร่งใบ', spray: 'เช่น ฉีดน้ำหมักไล่แมลง',
  cleanup: 'เช่น ล้างโต๊ะหลังเก็บเกี่ยว', purchase: 'เช่น ซื้อปุ๋ยหมักเติม', sale: 'เช่น ส่งผักให้ร้านประจำ', waste: 'เช่น ทิ้งผักที่เน่า',
};
const ITEM_LEGENDS = { use: 'ของที่ใช้จากคลัง', in: 'ของที่ซื้อเข้าคลัง', out: 'ของที่ออกจากคลัง' };
const ADD_LABELS = { use: 'เพิ่มของที่ใช้', in: 'เพิ่มของที่ซื้อ', out: 'เพิ่มรายการ' };
const OTHER = 'other';

let rowKey = 0;
// keptProductId: a saved row linked to a product that is no longer listed (inactive); keep the link.
const newRow = (row = {}) => ({ key: ++rowKey, product: '', name: '', quantity: '', unit: '', price: '', keptProductId: null, ...row });

const blankForm = (date) => ({
  kind: 'general', title: '', date, done: false, cycleIds: [], items: [],
  labor_cost: '', worker_count: '', extra_cost: '', note: '',
  supplier_id: '', customer_id: '', waste_reason: '',
});

const numberOrNull = (value) => (value === '' || value === null || value === undefined ? null : Number(value));

/** The rows the server can use: a name and a quantity above zero (with the price where the kind has one). */
export function itemsPayload(rows, products, withPrice = false) {
  return rows.flatMap((row) => {
    const product = row.product && row.product !== OTHER ? products.find((p) => String(p.id) === row.product) : null;
    const name = product ? product.name : row.name.trim();
    const quantity = Number(row.quantity);
    if (!name || !(quantity > 0)) return [];
    const item = { item_name: name, quantity: row.quantity, unit: row.unit.trim(), product_id: product ? product.id : row.keptProductId ?? null };
    if (withPrice && row.price !== '' && row.price !== null && row.price !== undefined) item.unit_price = row.price;
    return [item];
  });
}

const sameNumber = (a, b) => (a === null || a === undefined || a === '' ? null : Number(a)) === (b === null || b === undefined || b === '' ? null : Number(b));
const priceKey = (value) => (value === null || value === undefined || value === '' ? '' : Number(value));
const itemKey = (item) => `${item.product_id ?? ''}|${item.item_name}|${Number(item.quantity)}|${item.unit || ''}|${priceKey(item.unit_price)}`;

/** The PATCH body for an edit: only the fields whose value differs from the saved activity. */
function changedFields(original, next, wasDone, managedBySystem) {
  const body = {};
  const savedDate = wasDone ? original.done_on || original.planned_date : original.planned_date;
  if (next.date !== savedDate) {
    body.planned_date = next.date;
    if (wasDone) body.done_on = next.date;
  }
  if ((next.note || null) !== (original.note || null)) body.note = next.note;
  for (const field of ['labor_cost', 'extra_cost', 'worker_count']) {
    if (!sameNumber(next[field], original[field])) body[field] = next[field];
  }
  if (managedBySystem) return body;
  for (const field of ['supplier_id', 'customer_id', 'waste_reason']) {
    if ((next[field] ?? null) !== (original[field] ?? null)) body[field] = next[field];
  }
  if (next.title !== original.title) body.title = next.title;
  const savedCycles = original.targets.filter((t) => t.crop_cycle_id).map((t) => t.crop_cycle_id).sort().join(',');
  if ([...next.cycle_ids].sort().join(',') !== savedCycles) body.cycle_ids = next.cycle_ids;
  if (next.items.map(itemKey).join(';') !== original.items.map(itemKey).join(';')) body.items = next.items;
  return body;
}

/**
 * Full activity form: kind, crop cycles, warehouse items, labor and costs, with a live box that
 * shows what the system will do once the activity is done (stock cut, expenses per crop cycle).
 */
function ActivityForm({ editingId, initialDate, cycles, onCancel, onSaved }) {
  const [form, setForm] = useState(() => blankForm(initialDate || getLocalDateString()));
  const [original, setOriginal] = useState(null);
  const [products, setProducts] = useState([]);
  const [suppliers, setSuppliers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const isEditing = editingId !== null;
  const managedBySystem = original ? !EDITABLE_KINDS.includes(original.kind) : false;
  const wasDone = original?.status === 'done';

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const [productPage, activity, supplierList, customerList] = await Promise.all([
          api('/products?limit=200'),
          isEditing ? api(`/activities/${editingId}`) : null,
          fetchAll('/suppliers').catch(() => []),
          api('/customers').catch(() => []),
        ]);
        if (cancelled) return;
        const list = productPage?.items || [];
        setProducts(list);
        setSuppliers(supplierList || []);
        setCustomers(customerList || []);
        if (activity) {
          setOriginal(activity);
          setForm({
            kind: activity.kind,
            title: activity.title,
            date: activity.status === 'done' ? activity.done_on || activity.planned_date : activity.planned_date,
            done: activity.status === 'done',
            cycleIds: activity.targets.filter((t) => t.crop_cycle_id).map((t) => t.crop_cycle_id),
            items: activity.items.map((item) => newRow({
              product: item.product_id && list.some((p) => p.id === item.product_id) ? String(item.product_id) : OTHER,
              keptProductId: item.product_id && !list.some((p) => p.id === item.product_id) ? item.product_id : null,
              name: item.item_name,
              quantity: item.quantity === null ? '' : String(item.quantity),
              unit: item.unit || '',
              price: item.unit_price === null || item.unit_price === undefined ? '' : String(item.unit_price),
            })),
            labor_cost: activity.labor_cost ?? '',
            worker_count: activity.worker_count ?? '',
            extra_cost: activity.extra_cost ?? '',
            note: activity.note ?? '',
            supplier_id: activity.supplier_id ?? '',
            customer_id: activity.customer_id ?? '',
            waste_reason: activity.waste_reason ?? '',
          });
        }
      } catch (error) {
        if (!cancelled) setLoadError(error.message);
      }
    })();
    return () => { cancelled = true; };
  }, [editingId, isEditing]);

  const set = (field) => (value) => setForm((current) => ({ ...current, [field]: value }));
  const setRow = (key, patch) => setForm((current) => ({ ...current, items: current.items.map((row) => (row.key === key ? { ...row, ...patch } : row)) }));

  const pickProduct = (key, value) => {
    const product = products.find((p) => String(p.id) === value);
    setRow(key, product ? { product: value, name: product.name, unit: product.unit, keptProductId: null } : { product: value, name: '', unit: '', keptProductId: null });
  };

  // Crop cycles still in the ground, plus any already picked (an old activity may point at a finished cycle).
  const cycleChoices = useMemo(() => cycles
    .filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status) || form.cycleIds.includes(cycle.id))
    .sort((a, b) => a.table.table_number - b.table.table_number || a.id - b.id), [cycles, form.cycleIds]);

  const toggleCycle = (id) => setForm((current) => ({
    ...current,
    cycleIds: current.cycleIds.includes(id) ? current.cycleIds.filter((value) => value !== id) : [...current.cycleIds, id],
  }));

  const sections = activityFormSections(form.kind);
  // Farm work recorded before costs moved to general work keeps its cost fields when edited.
  const showCosts = sections.costs || ['labor_cost', 'worker_count', 'extra_cost'].some((field) => original?.[field] !== null && original?.[field] !== undefined);
  const cycleIds = sections.cycles ? form.cycleIds : [];
  const items = useMemo(() => itemsPayload(form.items, products, sections.prices), [form.items, products, sections.prices]);
  const costValue = (field) => (showCosts ? numberOrNull(form[field]) : null);
  const previewPayload = useMemo(() => ({
    kind: EDITABLE_KINDS.includes(form.kind) ? form.kind : 'general',
    planned_date: form.date || null,
    cycle_ids: cycleIds,
    items,
    labor_cost: costValue('labor_cost'),
    worker_count: costValue('worker_count'),
    extra_cost: costValue('extra_cost'),
  }), [form.kind, form.date, cycleIds.join(','), items, showCosts, form.labor_cost, form.worker_count, form.extra_cost]);

  const save = async (event) => {
    event.preventDefault();
    if (!form.date) return;
    if (!managedBySystem && sections.stockOnly && form.items.some((row) => !row.product || row.product === OTHER)) {
      setSaveError('ทุกแถวต้องเลือกของในคลัง');
      return;
    }
    setIsSaving(true);
    setSaveError('');
    const costs = {
      note: form.note.trim() || null,
      labor_cost: costValue('labor_cost'),
      worker_count: costValue('worker_count'),
      extra_cost: costValue('extra_cost'),
    };
    const links = {
      cycle_ids: cycleIds,
      items,
      supplier_id: sections.supplier ? numberOrNull(form.supplier_id) : null,
      customer_id: sections.customer ? numberOrNull(form.customer_id) : null,
      waste_reason: sections.wasteReason ? form.waste_reason || null : null,
    };
    try {
      let saved;
      if (isEditing) {
        // Send only what changed, so the change notes and the system log name the real edits.
        const body = changedFields(original, { ...costs, date: form.date, title: form.title.trim() || original.title, ...links }, wasDone, managedBySystem);
        saved = Object.keys(body).length
          ? await api(`/activities/${editingId}`, { method: 'PATCH', body: JSON.stringify(body) })
          : original;
      } else {
        const body = {
          ...costs, ...links,
          kind: form.kind,
          title: form.title.trim() || null,
          status: form.done ? 'done' : 'pending',
          planned_date: form.date,
          done_on: form.done ? form.date : null,
        };
        saved = await api('/activities', { method: 'POST', body: JSON.stringify(body) });
      }
      onSaved(saved, isEditing);
    } catch (error) {
      setSaveError(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  if (loadError) return <p className="m-0 rounded-tile bg-rose-50 p-3 text-sm text-low">{loadError}</p>;
  if (isEditing && !original) return <p className="m-0 py-8 text-center text-sm text-muted">กำลังโหลด…</p>;

  const KindIcon = activityKindOf(form.kind).icon;

  return (
    <form onSubmit={save} className="grid gap-5 lg:grid-cols-[minmax(0,1.25fr)_minmax(260px,1fr)]">
      <div className="flex min-w-0 flex-col gap-4">
        <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
          <span>ประเภทงาน</span>
          {managedBySystem ? (
            <p className="m-0 flex items-center gap-2 text-sm text-ink">
              <KindIcon size={16} aria-hidden="true" />
              <span className="font-semibold">{activityKindOf(form.kind).label}</span>
              <span className="text-muted">· ระบบจัดการชื่องาน รอบปลูก และของที่ใช้ให้เอง</span>
            </p>
          ) : isEditing ? (
            <p className="m-0 text-sm font-semibold text-ink">{activityKindOf(form.kind).label}</p>
          ) : (
            <ChipGroup label="ประเภทงาน" options={KIND_OPTIONS} value={form.kind} onChange={set('kind')} />
          )}
        </div>

        {!managedBySystem && (
          <Field label="ชื่องาน" hint={isEditing ? null : 'เว้นว่างได้ ระบบจะตั้งชื่อตามประเภทงาน'}>
            <input value={form.title} onChange={(event) => set('title')(event.target.value)} maxLength={200} placeholder={TITLE_HINTS[form.kind] || ''} className={inputClass} />
          </Field>
        )}

        <div className="flex flex-wrap items-end gap-3">
          <div className="flex min-w-[200px] flex-1 flex-col gap-1.5 text-[13px] font-medium text-muted">
            <span aria-hidden="true">{form.done ? 'วันที่ทำ' : 'วันที่จะทำ'}</span>
            <ThaiDateInput value={form.date} onChange={set('date')} required label={form.done ? 'วันที่ทำ' : 'วันที่จะทำ'} className="text-sm" />
          </div>
          {!isEditing && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-line bg-surface px-4 text-sm font-medium shadow-raised">
              <input type="checkbox" checked={form.done} onChange={(event) => set('done')(event.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
              ทำเสร็จแล้ว
            </label>
          )}
        </div>

        {(sections.cycles || managedBySystem) && (
        <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
          <legend className="mb-1.5 text-[13px] font-medium text-muted">
            {sections.cycles === 'source' ? 'รอบปลูกที่เกี่ยวข้อง (ไม่บังคับ)' : 'รอบปลูกที่ทำงานนี้'}
            {form.cycleIds.length > 0 && <span className="text-ink"> · เลือก {form.cycleIds.length} รอบ</span>}
          </legend>
          {managedBySystem ? (
            <p className="m-0 text-sm">{original.targets.length ? original.targets.map((t) => `โต๊ะ ${t.table_number}${t.cycle_code ? ` · รอบ ${t.cycle_code}` : ''}`).join(', ') : 'ไม่ผูกกับรอบปลูก'}</p>
          ) : cycleChoices.length === 0 ? (
            <p className="m-0 text-sm text-muted">ยังไม่มีรอบปลูกที่กำลังปลูกอยู่</p>
          ) : (
            <div className="flex max-h-44 flex-wrap gap-2 overflow-y-auto">
              {cycleChoices.map((cycle) => {
                const picked = form.cycleIds.includes(cycle.id);
                return (
                  <button
                    key={cycle.id}
                    type="button"
                    aria-pressed={picked}
                    onClick={() => toggleCycle(cycle.id)}
                    className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-full px-3.5 text-[13px] transition-colors ${picked ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'border border-line bg-surface hover:bg-track'}`}
                  >
                    โต๊ะ {cycle.table.table_number} · {cycle.crop_type.name}
                    <span className={picked ? 'opacity-80' : 'text-muted'}>{cycle.cycle_code}</span>
                  </button>
                );
              })}
            </div>
          )}
          {!managedBySystem && form.cycleIds.length === 0 && sections.cycles === 'work' && <p className="m-0 text-xs text-muted">ไม่เลือก = งานของทั้งฟาร์ม{showCosts ? ' ค่าใช้จ่ายจะลงเป็นค่าใช้จ่ายรวม' : ''}</p>}
          {!managedBySystem && sections.cycles === 'source' && <p className="m-0 text-xs text-muted">เลือกรอบเดียวถ้าอยากให้{form.kind === 'sale' ? 'รายได้' : 'ค่าซื้อ'}นับเข้ารอบปลูกนั้น</p>}
        </fieldset>
        )}

        {!managedBySystem && (sections.supplier || sections.customer) && (
          <PartyPicker
            kind={form.kind}
            sections={sections}
            suppliers={suppliers}
            customers={customers}
            value={sections.customer ? form.customer_id : form.supplier_id}
            onChange={(value) => set(sections.customer ? 'customer_id' : 'supplier_id')(value)}
          />
        )}

        {!managedBySystem && sections.wasteReason && (
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            <span>เหตุผลที่ทิ้ง</span>
            <ChipGroup label="เหตุผลที่ทิ้ง" options={WASTE_REASONS} value={form.waste_reason} onChange={set('waste_reason')} />
          </div>
        )}

        {!managedBySystem && (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 text-[13px] font-medium text-muted">{form.kind === 'sale' ? 'ของที่ขาย' : form.kind === 'waste' ? 'ของที่ทิ้ง' : ITEM_LEGENDS[sections.items]}</legend>
            {sections.prices && !form.done && !wasDone && <p className="m-0 text-xs text-muted">ใส่ราคาโดยประมาณไว้ก่อนได้ ตอนทำเสร็จระบบจะถามราคาจริงอีกครั้ง</p>}
            {form.items.map((row) => {
              const product = products.find((p) => String(p.id) === row.product);
              return (
                <div key={row.key} className={`grid items-start gap-2 ${sections.prices ? 'grid-cols-[88px_72px_minmax(0,1fr)_auto]' : 'grid-cols-[minmax(0,1fr)_88px_72px_auto]'}`}>
                  <div className={`flex min-w-0 flex-col gap-1.5 ${sections.prices ? 'col-span-4' : ''}`}>
                    <select value={row.product} onChange={(event) => pickProduct(row.key, event.target.value)} aria-label="ของที่ใช้" className={inputClass}>
                      <option value="">เลือกของในคลัง…</option>
                      {products.map((p) => <option key={p.id} value={p.id}>{p.name} (เหลือ {formatQuantity(p.on_hand)} {p.unit})</option>)}
                      {!sections.stockOnly && <option value={OTHER}>อื่น ๆ (พิมพ์ชื่อเอง)</option>}
                    </select>
                    {row.product === OTHER && (
                      <input value={row.name} onChange={(event) => setRow(row.key, { name: event.target.value })} maxLength={140} placeholder="ชื่อของที่ใช้" aria-label="ชื่อของที่ใช้" className={inputClass} />
                    )}
                    {product && sections.items !== 'in' && Number(row.quantity) > product.on_hand && <span className="text-xs font-semibold text-low">มีในคลังแค่ {formatQuantity(product.on_hand)} {product.unit}</span>}
                  </div>
                  <input type="number" inputMode="decimal" min="0" step="any" value={row.quantity} onChange={(event) => setRow(row.key, { quantity: event.target.value })} placeholder="จำนวน" aria-label="จำนวน" className={inputClass} />
                  <input value={row.unit} onChange={(event) => setRow(row.key, { unit: event.target.value })} maxLength={80} placeholder="หน่วย" aria-label="หน่วย" className={inputClass} />
                  {sections.prices && (
                    <input type="number" inputMode="decimal" min="0" step="any" value={row.price} onChange={(event) => setRow(row.key, { price: event.target.value })} placeholder="บาท/หน่วย" aria-label="ราคาต่อหน่วย" className={inputClass} />
                  )}
                  <button type="button" onClick={() => setForm((current) => ({ ...current, items: current.items.filter((r) => r.key !== row.key) }))} aria-label="เอาแถวนี้ออก" title="เอาออก" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted hover:bg-rose-50 hover:text-low">
                    <Trash2 size={16} aria-hidden="true" />
                  </button>
                </div>
              );
            })}
            <button type="button" onClick={() => setForm((current) => ({ ...current, items: [...current.items, newRow()] }))} className={`${buttonClass.compact} self-start`}>
              <Plus size={15} aria-hidden="true" />{ADD_LABELS[sections.items]}
            </button>
          </fieldset>
        )}

        {showCosts && (
        <div className="grid grid-cols-3 gap-3">
          <Field label="ค่าแรง (บาท)">
            <input type="number" inputMode="decimal" min="0" step="any" value={form.labor_cost} onChange={(event) => set('labor_cost')(event.target.value)} className={inputClass} />
          </Field>
          <Field label="จำนวนคนงาน">
            <input type="number" inputMode="numeric" min="0" step="1" value={form.worker_count} onChange={(event) => set('worker_count')(event.target.value)} className={inputClass} />
          </Field>
          <Field label="ค่าใช้จ่ายอื่น (บาท)">
            <input type="number" inputMode="decimal" min="0" step="any" value={form.extra_cost} onChange={(event) => set('extra_cost')(event.target.value)} className={inputClass} />
          </Field>
        </div>
        )}

        <Field label="บันทึกเพิ่มเติม">
          <textarea value={form.note} onChange={(event) => set('note')(event.target.value)} maxLength={500} rows={2} className={`${inputClass} py-2.5`} />
        </Field>
      </div>

      <div className="flex min-w-0 flex-col gap-4">
        <EffectsPreview payload={previewPayload} done={isEditing ? wasDone : form.done} alreadyDone={wasDone} />
        {saveError && <p className="m-0 rounded-tile bg-rose-50 p-3 text-sm text-low">{saveError}</p>}
        <div className="mt-auto flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={buttonClass.secondary}>ยกเลิก</button>
          <button type="submit" disabled={isSaving} className={buttonClass.primary}>{isSaving ? 'กำลังบันทึก…' : 'บันทึก'}</button>
        </div>
      </div>
    </form>
  );
}

/** Who sold to the farm (purchase, or who general work paid) or who bought (sale). */
function PartyPicker({ kind, sections, suppliers, customers, value, onChange }) {
  const isCustomer = sections.customer;
  const list = isCustomer ? customers : suppliers.filter((supplier) => supplier.is_active !== false || String(supplier.id) === String(value));
  const label = isCustomer ? 'ลูกค้า' : kind === 'purchase' ? 'ซื้อจาก (ผู้ขาย)' : 'จ่ายเงินให้ (ไม่บังคับ)';
  return (
    <Field label={label} hint={list.length === 0 ? `ยังไม่มี${isCustomer ? 'ลูกค้า' : 'ผู้ขาย'}ในระบบ เพิ่มได้ที่หน้าคู่ค้า` : null}>
      <select value={value} onChange={(event) => onChange(event.target.value)} className={inputClass}>
        <option value="">{isCustomer ? 'ไม่ระบุลูกค้า' : 'ไม่ระบุ'}</option>
        {list.map((party) => <option key={party.id} value={party.id}>{party.name}</option>)}
      </select>
    </Field>
  );
}

/** "When done, the system will…": asks the server to dry-run the activity as the form stands. */
function EffectsPreview({ payload, done, alreadyDone }) {
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const sequence = useRef(0);
  const key = JSON.stringify(payload);

  useEffect(() => {
    const run = ++sequence.current;
    setLoading(true);
    const timer = setTimeout(async () => {
      try {
        const data = await api('/activities/preview', { method: 'POST', body: key });
        if (run === sequence.current) { setResult(data); setError(''); }
      } catch (exc) {
        if (run === sequence.current) setError(exc.message);
      } finally {
        if (run === sequence.current) setLoading(false);
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [key]);

  const heading = alreadyDone ? 'กิจกรรมนี้ทำให้ระบบ…' : done ? 'เมื่อบันทึก ระบบจะ…' : 'เมื่อทำเสร็จ ระบบจะ…';
  const nothing = result && !result.stock.length && !result.not_linked.length && !result.expenses.length && !result.income?.length;
  const stockIn = result?.stock.some((row) => row.direction === 'in');

  return (
    <section aria-label={heading} aria-busy={loading} className="flex flex-col gap-3 rounded-[22px] border border-line bg-track/50 p-4">
      <h3 className="m-0 flex items-center gap-2 font-display text-base font-bold">
        <Zap size={16} className="text-accent" aria-hidden="true" />{heading}
        {loading && <span className="ml-auto text-xs font-normal text-muted">กำลังคำนวณ…</span>}
      </h3>
      {error && <p className="m-0 text-sm text-low">{error}</p>}
      {!result && !error && <p className="m-0 text-sm text-muted">กำลังคำนวณ…</p>}
      {nothing && <p className="m-0 text-sm text-muted">ยังไม่มีอะไรให้ระบบทำ เพิ่มรายการของหรือตัวเลขเงิน แล้วระบบจะบอกตรงนี้ว่าจะเปลี่ยนสต็อกและลงบัญชีอะไรบ้าง</p>}

      {result && result.stock.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="m-0 text-[13px] font-semibold">{stockIn ? 'รับเข้าคลัง' : 'ตัดสต็อกจากคลัง'}</p>
          <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
            {result.stock.map((row) => (
              <li key={row.product_id} className={`rounded-tile border px-3 py-2 text-[13px] ${row.short && !alreadyDone ? 'border-[color-mix(in_oklab,var(--low)_40%,var(--border))] bg-rose-50' : 'border-line bg-surface'}`}>
                <div className="flex items-baseline justify-between gap-2">
                  <span className="min-w-0 truncate font-semibold">{row.name}</span>
                  <span className="shrink-0 tabular-nums">{row.direction === 'in' ? '+' : '−'}{formatQuantity(row.quantity)} {row.unit}</span>
                </div>
                {!alreadyDone && (
                  <div className="mt-0.5 flex items-center gap-1 text-xs text-muted tabular-nums">
                    เหลือ {formatQuantity(row.on_hand)} <ArrowRight size={12} aria-hidden="true" />
                    <span className={row.short ? 'font-semibold text-low' : 'text-ink'}>{formatQuantity(row.after)} {row.unit}</span>
                  </div>
                )}
                {row.short && !alreadyDone && (
                  <p className="m-0 mt-1 flex items-center gap-1 text-xs font-semibold text-low">
                    <AlertTriangle size={12} aria-hidden="true" />ของไม่พอ สต็อกจะติดลบ ควรเช็กของจริงหรือรับของเข้าก่อน
                  </p>
                )}
              </li>
            ))}
          </ul>
          {alreadyDone && <p className="m-0 text-xs text-muted">{stockIn ? 'รับเข้าไปแล้ว' : 'ตัดสต็อกไปแล้ว'}ตอนทำเสร็จ ถ้าแก้จำนวน ระบบจะปรับสต็อกตามให้</p>}
        </div>
      )}

      {result && result.unit_mismatch.length > 0 && (
        <p className="m-0 flex gap-1.5 text-xs text-low"><AlertTriangle size={13} className="mt-px shrink-0" aria-hidden="true" />หน่วยไม่ตรงกับในคลัง แปลงไม่ได้ จะไม่ตัดสต็อก: {result.unit_mismatch.join(', ')}</p>
      )}
      {result && result.not_linked.length > 0 && (
        <p className="m-0 flex gap-1.5 text-xs text-muted"><Info size={13} className="mt-px shrink-0" aria-hidden="true" />ไม่ได้ผูกกับของในคลัง จะไม่ตัดสต็อก: {result.not_linked.join(', ')}</p>
      )}

      {result && result.income?.length > 0 && (
        <p className="m-0 flex justify-between text-[13px] font-semibold">
          <span>ลงบัญชีเป็นรายรับ</span>
          <span className="tabular-nums">{formatMoney(result.income_total)}</span>
        </p>
      )}

      {result && result.expenses.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="m-0 flex justify-between text-[13px] font-semibold">
            <span>ลงบัญชีเป็นค่าใช้จ่าย</span>
            <span className="tabular-nums">{formatMoney(result.expense_total)}</span>
          </p>
          <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[13px]">
            {result.expenses.map((row) => (
              <li key={row.crop_cycle_id ?? 'farm'} className="flex justify-between gap-2 border-b border-dashed border-line pb-1 last:border-b-0">
                <span className="min-w-0 truncate">{row.label}{row.share !== null && result.expenses.length > 1 ? <span className="text-muted"> · {Math.round(row.share * 100)}%</span> : null}</span>
                <span className="shrink-0 tabular-nums">{formatMoney(row.amount)}</span>
              </li>
            ))}
          </ul>
          {result.expenses.length > 1 && <p className="m-0 text-xs text-muted">แบ่งตามจำนวนต้นในแต่ละรอบ</p>}
        </div>
      )}
    </section>
  );
}

export default ActivityForm;
