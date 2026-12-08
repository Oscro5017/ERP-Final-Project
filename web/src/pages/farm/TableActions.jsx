// In-card actions on the table board: move a crop to its next stage, finish cleaning a table, or
// start a crop on an empty one. Each form asks only for what that step needs.
import { useState } from 'react';
import { Field, buttonClass, inputClass } from '../../components/ui';
import ThaiDateInput from '../../components/ThaiDateInput';
import { cropCycleStatusLabels } from '../../constants/cropCycleStatus';
import { getLocalDateString, getNextTuesday } from '../../utils/dateUtils';
import CycleCountFields, { blankCounts, countsPayload } from './CycleCountFields';

/** Where a crop can go from each stage. harvest_more adds a partial pick without closing the harvest. */
export const NEXT_STEPS = {
  nursery: ['bushed'],
  bushed: ['ready_to_harvest', 'harvesting', 'harvested'],
  ready_to_harvest: ['harvesting', 'harvested'],
  harvesting: ['harvest_more', 'harvested'],
};

const STEP_LABELS = {
  bushed: 'ลงปลูกแล้ว',
  ready_to_harvest: 'พร้อมเก็บเกี่ยว',
  harvesting: 'เริ่มเก็บบางส่วน',
  harvest_more: 'เก็บเพิ่ม',
  harvested: 'เก็บหมดแล้ว',
};

const STEP_HINTS = {
  bushed: 'ย้ายต้นกล้าลงโต๊ะ สถานะจะเป็น "สร้างพุ่ม"',
  ready_to_harvest: 'ปกติระบบเปลี่ยนให้เองตามวัน ใช้เมื่อผักพร้อมก่อนหรือหลังกำหนด',
  harvesting: 'เก็บไปบางส่วน ยังเหลือบนโต๊ะ',
  harvest_more: 'บันทึกน้ำหนักที่เก็บเพิ่มวันนี้ ยังไม่ปิดรอบ',
  harvested: 'ปิดการเก็บเกี่ยว โต๊ะจะรอล้างก่อนปลูกรอบใหม่',
};

/** Date field in the look of Field, since ThaiDateInput has its own label for screen readers. */
function DateField({ label, value, onChange }) {
  return (
    <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
      <span aria-hidden="true">{label}</span>
      <ThaiDateInput value={value} onChange={onChange} className="w-full text-sm" label={label} required />
    </div>
  );
}

/** Shared frame: fields, an error line, and cancel/save buttons. */
function ActionForm({ title, onCancel, onSubmit, busy, error, children, submitLabel = 'บันทึก' }) {
  return (
    <form
      onSubmit={(event) => { event.preventDefault(); onSubmit(); }}
      aria-label={title}
      className="rise-in flex flex-col gap-3 rounded-[16px] border border-line bg-track/45 p-3"
    >
      <span className="font-display text-[15px] font-bold">{title}</span>
      {children}
      {error && <p role="alert" className="m-0 text-[13px] font-medium text-low">{error}</p>}
      <div className="flex gap-2">
        <button type="button" onClick={onCancel} className={`${buttonClass.secondary} flex-1 whitespace-nowrap px-3`}>ยกเลิก</button>
        <button type="submit" disabled={busy} className={`${buttonClass.primary} flex-1 whitespace-nowrap px-3`}>{busy ? 'กำลังบันทึก…' : submitLabel}</button>
      </div>
    </form>
  );
}

/** Runs a save, keeping the form open with the message when it fails. */
function useSave(onDone) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work) => {
    setBusy(true);
    setError('');
    try {
      const saved = await work();
      if (saved !== false) onDone();
    } catch (failure) {
      setError(failure.message || 'บันทึกไม่สำเร็จ');
    } finally {
      setBusy(false);
    }
  };
  return { busy, error, setError, run };
}

/** Move one growing crop on the table to a next stage. */
export function StageForm({ table, onSave, onCancel }) {
  const growing = table.view.growing;
  const [cycleId, setCycleId] = useState(growing[0]?.id);
  const cycle = growing.find((item) => item.id === cycleId) || growing[0];
  const steps = NEXT_STEPS[cycle?.status] || [];
  const [step, setStep] = useState(steps[0]);
  const activeStep = steps.includes(step) ? step : steps[0];
  const [onDate, setOnDate] = useState(getLocalDateString());
  const [plantCount, setPlantCount] = useState(String(cycle?.plant_count ?? cycle?.plants ?? ''));
  const [quantity, setQuantity] = useState('');
  const [reason, setReason] = useState('');
  const { busy, error, setError, run } = useSave(onCancel);

  if (!cycle || !steps.length) return null;
  const needsQuantity = ['harvesting', 'harvest_more'].includes(activeStep)
    || (activeStep === 'harvested' && cycle.status !== 'harvesting');
  const asksQuantity = ['harvesting', 'harvest_more', 'harvested'].includes(activeStep);
  const dateLabel = activeStep === 'bushed' ? 'วันที่ลงปลูก' : activeStep === 'ready_to_harvest' ? 'วันที่พร้อมเก็บ' : 'วันที่เก็บ';

  const submit = () => run(async () => {
    if (!onDate) {
      setError('กรุณาเลือกวันที่');
      return false;
    }
    if (needsQuantity && !(Number(quantity) > 0)) {
      setError('กรุณากรอกน้ำหนักที่เก็บได้');
      return false;
    }
    return onSave(cycle, activeStep, {
      on_date: onDate,
      plant_count: activeStep === 'bushed' && plantCount !== '' ? Number(plantCount) : undefined,
      quantity_kg: asksQuantity && Number(quantity) > 0 ? Number(quantity) : undefined,
      reason: reason.trim() || undefined,
    });
  });

  return (
    <ActionForm title="เปลี่ยนสถานะ" onCancel={onCancel} onSubmit={submit} busy={busy} error={error}>
      {growing.length > 1 && (
        <Field label="รอบปลูก">
          <select value={cycle.id} onChange={(event) => setCycleId(Number(event.target.value))} className={inputClass}>
            {growing.map((item) => <option key={item.id} value={item.id}>{item.crop_name} · {cropCycleStatusLabels[item.status]}</option>)}
          </select>
        </Field>
      )}
      <div className="flex flex-col gap-1.5">
        <span className="text-[13px] text-muted">จาก <span className="font-semibold text-ink">{cropCycleStatusLabels[cycle.status]}</span> เป็น</span>
        <div role="group" aria-label="สถานะใหม่" className="flex flex-wrap gap-1.5">
          {steps.map((item) => (
            <button
              key={item}
              type="button"
              aria-pressed={activeStep === item}
              onClick={() => { setStep(item); setError(''); }}
              className={`inline-flex min-h-11 items-center rounded-full px-3.5 text-sm transition-colors ${activeStep === item ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'border border-line bg-surface hover:bg-track'}`}
            >
              {STEP_LABELS[item]}
            </button>
          ))}
        </div>
        <span className="text-xs text-muted">{STEP_HINTS[activeStep]}</span>
      </div>
      <DateField label={dateLabel} value={onDate} onChange={setOnDate} />
      {activeStep === 'bushed' && (
        <Field label="จำนวนต้นที่ลงปลูก" hint="นับเฉพาะต้นที่รอดจากการอนุบาล">
          <input type="number" min="0" step="1" inputMode="numeric" value={plantCount} onChange={(event) => setPlantCount(event.target.value)} className={inputClass} />
        </Field>
      )}
      {asksQuantity && (
        <Field label={needsQuantity ? 'น้ำหนักที่เก็บได้ (กก.)' : 'น้ำหนักรอบสุดท้าย (กก.) ถ้ามี'}>
          <input type="number" min="0" step="0.1" inputMode="decimal" value={quantity} onChange={(event) => setQuantity(event.target.value)} className={inputClass} required={needsQuantity} />
        </Field>
      )}
      <Field label="หมายเหตุ (ถ้ามี)">
        <input value={reason} maxLength={300} onChange={(event) => setReason(event.target.value)} className={inputClass} />
      </Field>
    </ActionForm>
  );
}

/** Mark a harvested table as cleaned, so it is free to plant. */
export function CleanupForm({ onSave, onCancel }) {
  const [onDate, setOnDate] = useState(getLocalDateString());
  const { busy, error, setError, run } = useSave(onCancel);
  const submit = () => run(async () => {
    if (!onDate) {
      setError('กรุณาเลือกวันที่');
      return false;
    }
    return onSave(onDate);
  });
  return (
    <ActionForm title="ล้างโต๊ะเสร็จแล้ว" onCancel={onCancel} onSubmit={submit} busy={busy} error={error}>
      <span className="text-xs text-muted">บันทึกงานทำความสะอาดเป็น "ทำแล้ว" โต๊ะจะกลับมาว่าง พร้อมปลูก</span>
      <DateField label="วันที่ล้างโต๊ะ" value={onDate} onChange={setOnDate} />
    </ActionForm>
  );
}

/** Start a new crop on an empty table: crop, planting set and the nursery date. */
export function StartForm({ cropTypes, batches, table, onSave, onCancel }) {
  const [cropTypeId, setCropTypeId] = useState('');
  const [counts, setCounts] = useState(blankCounts);
  const [batchId, setBatchId] = useState(batches.length === 1 ? String(batches[0].id) : '');
  const [nurseryStart, setNurseryStart] = useState(getNextTuesday());
  const { busy, error, setError, run } = useSave(onCancel);
  const submit = () => run(async () => {
    if (!cropTypeId || !batchId || !nurseryStart) {
      setError('กรุณากรอกข้อมูลให้ครบ');
      return false;
    }
    const crop = cropTypes.find((item) => String(item.id) === cropTypeId);
    return onSave({ crop_type_id: Number(cropTypeId), batch_id: Number(batchId), nursery_start: nurseryStart, ...countsPayload(counts, crop) });
  });
  return (
    <ActionForm title="เริ่มรอบปลูก" onCancel={onCancel} onSubmit={submit} busy={busy} error={error} submitLabel="เริ่มปลูก">
      <Field label="ชนิดพืช">
        <select value={cropTypeId} onChange={(event) => setCropTypeId(event.target.value)} className={inputClass} required>
          <option value="">เลือกชนิดพืช</option>
          {cropTypes.map((crop) => <option key={crop.id} value={crop.id}>{crop.name}</option>)}
        </select>
      </Field>
      <Field label="ชุดปลูก">
        <select value={batchId} onChange={(event) => setBatchId(event.target.value)} className={inputClass} required>
          <option value="">เลือกชุดปลูก</option>
          {batches.map((batch) => <option key={batch.id} value={batch.id}>ชุด {batch.batch_number}</option>)}
        </select>
      </Field>
      <DateField label="วันที่เริ่มอนุบาล" value={nurseryStart} onChange={setNurseryStart} />
      <CycleCountFields
        counts={counts}
        onChange={setCounts}
        crop={cropTypes.find((item) => String(item.id) === cropTypeId)}
        free={table?.free_plants ?? null}
        capacity={table?.capacity_plants ?? null}
      />
    </ActionForm>
  );
}
