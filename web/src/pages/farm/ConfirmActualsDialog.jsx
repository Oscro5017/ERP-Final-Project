import { useState } from 'react';
import Modal from '../../components/Modal';
import ThaiDateInput from '../../components/ThaiDateInput';
import { Field, buttonClass, inputClass } from '../../components/ui';
import { api } from '../../lib/api';
import { getLocalDateString } from '../../utils/dateUtils';
import { activityFormSections } from './activityFormSections';

const text = (value) => (value === null || value === undefined ? '' : String(value));
const numberOrNull = (value) => (value === '' ? null : Number(value));
const same = (a, b) => (a === '' ? null : Number(a)) === (b === '' ? null : Number(b));

/**
 * Marking planned work done: the planned figures are filled in, the owner corrects what turned out
 * different (quantities, prices, labor). Fields left as they are keep the plan.
 */
export default function ConfirmActualsDialog({ activity, onCancel, onDone }) {
  const sections = activityFormSections(activity.kind);
  const [onDate, setOnDate] = useState(getLocalDateString());
  const [rows, setRows] = useState(() => activity.items.map((item) => ({
    quantity: text(item.quantity), price: text(item.unit_price), planQuantity: text(item.quantity), planPrice: text(item.unit_price),
  })));
  const costFields = ['labor_cost', 'worker_count', 'extra_cost'];
  const showCosts = sections.costs || costFields.some((field) => text(activity[field]) !== '');
  const [costs, setCosts] = useState(() => Object.fromEntries(costFields.map((field) => [field, text(activity[field])])));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const setRow = (index, patch) => setRows((current) => current.map((row, i) => (i === index ? { ...row, ...patch } : row)));

  const submit = async (event) => {
    event.preventDefault();
    if (!onDate) {
      setError('กรุณาเลือกวันที่ทำ');
      return;
    }
    if (rows.some((row) => !(Number(row.quantity) > 0))) {
      setError('จำนวนต้องมากกว่า 0');
      return;
    }
    const body = { status: 'done', on_date: onDate };
    const itemsChanged = rows.some((row) => !same(row.quantity, row.planQuantity) || !same(row.price, row.planPrice));
    if (itemsChanged) {
      body.items = activity.items.map((item, index) => {
        const next = { item_name: item.item_name, quantity: rows[index].quantity, unit: item.unit, product_id: item.product_id };
        if (sections.prices && rows[index].price !== '') next.unit_price = rows[index].price;
        return next;
      });
    }
    for (const field of costFields) {
      if (!same(costs[field], text(activity[field]))) body[field] = numberOrNull(costs[field]);
    }
    setBusy(true);
    setError('');
    try {
      const saved = await api(`/activities/${activity.id}/status`, { method: 'POST', body: JSON.stringify(body) });
      onDone(saved);
    } catch (exc) {
      setError(exc.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal isOpen title="ยืนยันข้อมูลจริง" onClose={onCancel}>
      <form onSubmit={submit} className="flex flex-col gap-4">
        <p className="m-0 text-sm text-muted">ตัวเลขด้านล่างมาจากที่วางแผนไว้ แก้เฉพาะที่ต่างจากของจริง ช่องที่ไม่แก้ระบบจะใช้ค่าตามแผน</p>
        <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
          <span aria-hidden="true">วันที่ทำ</span>
          <ThaiDateInput value={onDate} onChange={setOnDate} required label="วันที่ทำ" className="text-sm" />
        </div>

        {activity.items.length > 0 && (
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="mb-1.5 text-[13px] font-medium text-muted">{sections.prices ? 'จำนวนและราคาจริง' : 'จำนวนที่ใช้จริง'}</legend>
            {activity.items.map((item, index) => (
              <div key={item.id ?? index} className={`grid items-center gap-2 ${sections.prices ? 'grid-cols-[minmax(0,1fr)_88px_104px]' : 'grid-cols-[minmax(0,1fr)_120px]'}`}>
                <span className="min-w-0 truncate text-sm">{item.item_name} <span className="text-muted">({item.unit})</span></span>
                <input
                  type="number" inputMode="decimal" min="0" step="any" value={rows[index].quantity}
                  onChange={(event) => setRow(index, { quantity: event.target.value })}
                  aria-label={`จำนวนจริง ${item.item_name}`} className={inputClass}
                />
                {sections.prices && (
                  <input
                    type="number" inputMode="decimal" min="0" step="any" value={rows[index].price}
                    onChange={(event) => setRow(index, { price: event.target.value })}
                    placeholder="บาท/หน่วย" aria-label={`ราคาจริง ${item.item_name}`} className={inputClass}
                  />
                )}
              </div>
            ))}
          </fieldset>
        )}

        {showCosts && (
          <div className="grid grid-cols-3 gap-3">
            <Field label="ค่าแรงจริง (บาท)">
              <input type="number" inputMode="decimal" min="0" step="any" value={costs.labor_cost} onChange={(event) => setCosts((c) => ({ ...c, labor_cost: event.target.value }))} className={inputClass} />
            </Field>
            <Field label="จำนวนคนงาน">
              <input type="number" inputMode="numeric" min="0" step="1" value={costs.worker_count} onChange={(event) => setCosts((c) => ({ ...c, worker_count: event.target.value }))} className={inputClass} />
            </Field>
            <Field label="ค่าใช้จ่ายอื่น (บาท)">
              <input type="number" inputMode="decimal" min="0" step="any" value={costs.extra_cost} onChange={(event) => setCosts((c) => ({ ...c, extra_cost: event.target.value }))} className={inputClass} />
            </Field>
          </div>
        )}

        {error && <p className="m-0 rounded-tile bg-rose-50 p-3 text-sm text-low">{error}</p>}
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onCancel} className={buttonClass.secondary}>ยกเลิก</button>
          <button type="submit" disabled={busy} className={buttonClass.primary}>{busy ? 'กำลังบันทึก…' : 'ยืนยันว่าทำเสร็จ'}</button>
        </div>
      </form>
    </Modal>
  );
}
