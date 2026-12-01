import { useEffect, useMemo, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { Card, ChipGroup, Field, PageHeader, buttonClass, inputClass } from '../../components/ui';
import { useAutomation } from '../../components/AutomationPrompt';
import Toast from '../../components/Toast';
import { ACTIVE_CYCLE_STATUSES, cropCycleStatuses, cropCycleStatusLabels, stageColors, stageRank } from '../../constants/cropCycleStatus';
import { formatQuantity } from '../../utils/format';
import { api } from '../../lib/api';
import { formatThaiDate, getNextTuesday } from '../../utils/dateUtils';
import ThaiDateInput from '../../components/ThaiDateInput';
import { useDialog } from '../../components/DialogProvider';

const emptyForm = {
  table_id: '',
  batch_id: '',
  crop_type_id: '',
  nursery_start: '',
  harvest_quantity_kg: '',
  status: 'nursery',
};

function FarmPlots() {
  const { confirm } = useDialog();
  const { ask } = useAutomation();
  const [searchParams, setSearchParams] = useSearchParams();
  const [search, setSearch] = useState('');
  // The status filter lives in the URL, so the menu (e.g. ผลผลิต = ?status=harvested) and the dropdown stay in step.
  const requestedStatus = searchParams.get('status');
  const filter = cropCycleStatuses.some((status) => status.value === requestedStatus) ? requestedStatus : 'ทั้งหมด';
  const setFilter = (value) => setSearchParams(value === 'ทั้งหมด' ? {} : { status: value }, { replace: true });
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [toast, setToast] = useState('');
  const [plots, setPlots] = useState([]);
  const [references, setReferences] = useState({ tables: [], batches: [], cropTypes: [] });
  const [editingPlot, setEditingPlot] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [selectedTableId, setSelectedTableId] = useState(null);

  const showToast = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 1800);
  };

  const loadData = async () => {
    const [cycles, tables, batches, cropTypes] = await Promise.all([
      api('/crop-cycles'),
      api('/tables'),
      api('/batches'),
      api('/crop-types'),
    ]);
    setPlots(cycles);
    setReferences({ tables, batches, cropTypes });
  };

  useEffect(() => {
    loadData().catch((error) => showToast(error.message));
  }, []);

  const filteredPlots = useMemo(() => plots.filter((item) => {
    const searchable = [item.cycle_code, item.table.table_number, item.batch.batch_number, item.crop_type.name].join(' ').toLowerCase();
    return searchable.includes(search.toLowerCase()) && (filter === 'ทั้งหมด' || item.status === filter);
  }), [filter, plots, search]);

  const openCreateModal = () => {
    setEditingPlot(null);
    setFormData({ ...emptyForm, nursery_start: getNextTuesday() });
    setIsModalOpen(true);
  };

  const openEditModal = (plot) => {
    setEditingPlot(plot.id);
    setFormData({
      table_id: plot.table_id,
      batch_id: plot.batch_id,
      crop_type_id: plot.crop_type_id,
      nursery_start: plot.nursery_start,
      harvest_quantity_kg: plot.harvest_quantity_kg ?? '',
      status: plot.status,
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!formData.table_id || !formData.batch_id || !formData.crop_type_id || !formData.nursery_start) {
      showToast('กรุณากรอกข้อมูลให้ครบถ้วน');
      return;
    }
    const payload = {
      ...formData,
      table_id: Number(formData.table_id),
      batch_id: Number(formData.batch_id),
      crop_type_id: Number(formData.crop_type_id),
      harvest_quantity_kg: formData.harvest_quantity_kg === '' ? null : Number(formData.harvest_quantity_kg),
    };
    const previous = plots.find((plot) => plot.id === editingPlot);
    const crop = references.cropTypes.find((item) => item.id === payload.crop_type_id);
    const choices = {};
    if (!editingPlot && ['nursery', 'bushed', 'harvested'].includes(payload.status)) {
      const mode = await ask('cycle_tasks', `รอบปลูกใหม่ ${crop?.name || ''}`);
      if (!mode) return;
      choices.create_tasks = mode === 'auto';
    }
    if (crop?.product_id && payload.harvest_quantity_kg > 0 && payload.harvest_quantity_kg !== previous?.harvest_quantity_kg) {
      const mode = await ask('harvest_stock', `${crop.name} ${payload.harvest_quantity_kg} กก.`);
      if (!mode) return;
      choices.record_harvest_stock = mode === 'auto';
    }
    try {
      if (editingPlot) {
        await api(`/crop-cycles/${editingPlot}`, {
          method: 'PATCH',
          body: JSON.stringify({ status: payload.status, nursery_start: payload.nursery_start, harvest_quantity_kg: payload.harvest_quantity_kg, ...choices }),
        });
        showToast('แก้ไขแปลงสำเร็จ');
      } else {
        await api('/crop-cycles', { method: 'POST', body: JSON.stringify({ ...payload, ...choices }) });
        showToast('เพิ่มแปลงเพาะปลูกสำเร็จ');
      }
      await loadData();
      setIsModalOpen(false);
    } catch (error) {
      showToast(error.message);
    }
  };

  const handleDelete = async (row) => {
    if (!await confirm(`ต้องการลบรอบ ${row.cycle_code} (โต๊ะ ${row.table.table_number}) หรือไม่`)) return;
    try {
      await api(`/crop-cycles/${row.id}`, { method: 'DELETE' });
      setPlots((previous) => previous.filter((plot) => plot.id !== row.id));
      showToast(`ลบรอบ ${row.cycle_code} แล้ว`);
    } catch (error) {
      showToast(error.message);
    }
  };

  const tableCycles = useMemo(() => {
    const byTable = new Map();
    for (const cycle of plots) {
      if (!byTable.has(cycle.table_id)) byTable.set(cycle.table_id, []);
      byTable.get(cycle.table_id).push(cycle);
    }
    for (const list of byTable.values()) list.sort((a, b) => b.nursery_start.localeCompare(a.nursery_start));
    return byTable;
  }, [plots]);

  // A table's colour is its most advanced crop still growing; no growing crop means empty.
  const stageOfTable = (tableId) => (tableCycles.get(tableId) || [])
    .filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status))
    .reduce((best, cycle) => (!best || stageRank[cycle.status] > stageRank[best] ? cycle.status : best), null);

  const tables = [...references.tables].sort((a, b) => a.table_number - b.table_number);
  const stageCounts = tables.reduce((counts, table) => {
    const stage = stageOfTable(table.id) || 'empty';
    const key = stage === 'harvesting' ? 'ready_to_harvest' : stage;
    return { ...counts, [key]: (counts[key] || 0) + 1 };
  }, {});

  const defaultTableId = (tables.find((table) => stageOfTable(table.id) === 'ready_to_harvest')
    || tables.find((table) => stageOfTable(table.id))
    || tables[0])?.id;
  const shownTableId = selectedTableId ?? defaultTableId;
  const shownTable = tables.find((table) => table.id === shownTableId);
  const shownCycles = tableCycles.get(shownTableId) || [];
  const growingHere = shownCycles.filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status));
  const pastHere = shownCycles.filter((cycle) => !ACTIVE_CYCLE_STATUSES.includes(cycle.status));
  const activeCount = plots.filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status)).length;

  const legend = [
    ['nursery', 'อนุบาล'],
    ['bushed', 'สร้างพุ่ม'],
    ['ready_to_harvest', 'พร้อมเก็บ'],
    ['empty', 'ว่าง'],
  ];

  const startOnTable = (tableId) => {
    openCreateModal();
    setFormData((previous) => ({ ...previous, table_id: tableId }));
  };

  const setField = (field) => (event) => setFormData((previous) => ({ ...previous, [field]: event.target.value }));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={`${references.batches.length} ชุดปลูก · ${activeCount} รอบกำลังปลูก`}
        title={`โต๊ะปลูก ${tables.length || ''} โต๊ะ`}
      >
        <button type="button" onClick={openCreateModal} className={buttonClass.primary}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />รอบปลูกใหม่
        </button>
      </PageHeader>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(340px,1fr)]">
        <Card className="rise-in flex flex-col gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap gap-x-4 gap-y-1.5 text-[13px]">
            {legend.map(([key, label]) => (
              <span key={key} className="inline-flex items-center gap-1.5">
                <span
                  aria-hidden="true"
                  className={`h-3 w-3 rounded-[4px] ${key === 'empty' ? 'border-[1.5px] border-dashed border-muted' : ''}`}
                  style={key === 'empty' ? undefined : { background: stageColors[key].bg }}
                />
                {label} {stageCounts[key] || 0}
              </span>
            ))}
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(50px,1fr))] gap-1.5">
            {tables.map((table) => {
              const stage = stageOfTable(table.id);
              const colors = stage ? stageColors[stage] : null;
              const selected = table.id === shownTableId;
              const crops = (tableCycles.get(table.id) || []).filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status)).map((cycle) => cycle.crop_type.name);
              return (
                <button
                  key={table.id}
                  type="button"
                  onClick={() => setSelectedTableId(table.id)}
                  aria-pressed={selected}
                  aria-label={`โต๊ะ ${table.table_number} ${stage ? cropCycleStatusLabels[stage] : 'ว่าง'}${crops.length ? ` ${crops.join(', ')}` : ''}`}
                  title={crops.length ? crops.join(', ') : 'ว่าง'}
                  className={`h-12 rounded-tile font-display text-sm font-semibold transition-[box-shadow,transform] duration-150 hover:-translate-y-px ${stage ? '' : 'border-[1.5px] border-dashed border-muted/70 text-muted'}`}
                  style={{
                    background: colors?.bg,
                    color: colors?.ink,
                    boxShadow: selected ? '0 0 0 2px var(--surface), 0 0 0 4px var(--ring)' : undefined,
                  }}
                >
                  {table.table_number}
                </button>
              );
            })}
          </div>
        </Card>

        <section key={shownTableId} aria-live="polite" className="rise-in flex flex-col gap-4 rounded-card bg-insight p-5 text-insight-ink shadow-card">
          {!shownTable ? (
            <span className="text-insight-muted">กำลังโหลดโต๊ะ…</span>
          ) : (
            <>
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-0.5">
                  <h2 className="m-0 font-display text-[22px] font-bold">
                    โต๊ะ {shownTable.table_number}{growingHere.length ? ` · ${growingHere.map((cycle) => cycle.crop_type.name).join(', ')}` : ''}
                  </h2>
                  <span className="text-[13px] text-insight-muted">
                    {shownTable.capacity_plants ? `รับได้ ${shownTable.capacity_plants} ต้น` : 'ไม่ได้ระบุความจุ'}
                    {pastHere.length ? ` · ปลูกมาแล้ว ${pastHere.length} รอบ` : ''}
                  </span>
                </div>
                <span className="shrink-0 rounded-xl bg-pill px-2.5 py-1 text-xs font-semibold text-pill-ink">
                  {growingHere.length ? cropCycleStatusLabels[stageOfTable(shownTable.id)] : 'ว่าง'}
                </span>
              </div>

              {growingHere.length === 0 ? (
                <p className="m-0 text-[15px] text-insight-muted">โต๊ะนี้ว่างอยู่ เริ่มรอบปลูกใหม่ได้เลย</p>
              ) : growingHere.map((cycle) => <CycleProgress key={cycle.id} cycle={cycle} />)}

              <div className="flex flex-wrap gap-2">
                {growingHere.length === 0 ? (
                  <button type="button" onClick={() => startOnTable(shownTable.id)} className={`${buttonClass.pill} flex-1`}>
                    <Plus size={16} aria-hidden="true" />เริ่มรอบปลูกที่โต๊ะนี้
                  </button>
                ) : (
                  <Link to={`/plots/${growingHere[0].id}`} className={`${buttonClass.pill} flex-1`}>
                    เปิดรอบ {growingHere[0].cycle_code}
                  </Link>
                )}
                {growingHere[0] && (
                  <button type="button" onClick={() => openEditModal(growingHere[0])} className={buttonClass.ghost}>
                    <Pencil size={15} aria-hidden="true" />แก้ไข
                  </button>
                )}
              </div>

              {pastHere.length > 0 && (
                <div className="flex flex-col border-t border-[var(--ghost-border)] pt-3">
                  <span className="mb-1 text-[13px] text-insight-muted">รอบก่อนหน้า</span>
                  {pastHere.slice(0, 4).map((cycle) => (
                    <Link key={cycle.id} to={`/plots/${cycle.id}`} className="flex min-h-10 items-center justify-between gap-3 rounded-xl px-2 text-sm transition-colors hover:bg-insight-ink/10">
                      <span>{cycle.crop_type.name} · รอบ {cycle.cycle_code}</span>
                      <span className="text-insight-muted">
                        {cycle.harvest_quantity_kg != null ? `${formatQuantity(cycle.harvest_quantity_kg)} กก.` : formatThaiDate(cycle.harvest_date || cycle.nursery_start)}
                      </span>
                    </Link>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>

      <Card className="rise-in flex flex-col" style={{ animationDelay: '90ms' }}>
        <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 font-display text-lg font-bold">รอบปลูกทั้งหมด <span className="font-body text-sm font-normal text-muted">{filteredPlots.length} รอบ</span></h2>
            <label className={`${inputClass} flex w-full items-center gap-2 sm:w-72`}>
              <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <input value={search} onChange={(event) => setSearch(event.target.value)} aria-label="ค้นหารอบปลูก" placeholder="รหัสรอบ โต๊ะ ชุดปลูก หรือพืช" className="min-w-0 flex-1 bg-transparent outline-none" />
            </label>
          </div>
          <ChipGroup
            label="กรองตามสถานะ"
            value={filter}
            onChange={setFilter}
            options={[['ทั้งหมด', 'ทั้งหมด'], ...cropCycleStatuses.filter((status) => status.value !== 'empty').map((status) => [status.value, status.label])]}
          />
        </div>
        {filteredPlots.length === 0 ? (
          <p className="m-0 border-t border-line px-5 py-10 text-center text-sm text-muted">{plots.length ? 'ไม่พบรอบปลูกที่ตรงกับตัวกรอง' : 'ยังไม่มีรอบปลูก'}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left text-sm">
              <thead>
                <tr className="text-[13px] text-muted">
                  <th scope="col" className="border-t border-line px-5 py-2.5 font-medium">รอบ</th>
                  <th scope="col" className="border-t border-line px-3 py-2.5 font-medium">พืช</th>
                  <th scope="col" className="border-t border-line px-3 py-2.5 font-medium">ชุดปลูก</th>
                  <th scope="col" className="border-t border-line px-3 py-2.5 font-medium">เริ่มอนุบาล</th>
                  <th scope="col" className="border-t border-line px-3 py-2.5 font-medium">สถานะ</th>
                  <th scope="col" className="border-t border-line px-5 py-2.5 text-right font-medium"><span className="sr-only">จัดการ</span></th>
                </tr>
              </thead>
              <tbody>
                {filteredPlots.map((plot) => (
                  <tr key={plot.id} className="transition-colors hover:bg-track/40">
                    <td className="border-t border-line px-5 py-2">
                      <Link to={`/plots/${plot.id}`} className="font-semibold hover:text-accent hover:underline">โต๊ะ {plot.table.table_number}</Link>
                      <span className="block text-[13px] text-muted">รอบ {plot.cycle_code}</span>
                    </td>
                    <td className="border-t border-line px-3 py-2">{plot.crop_type.name}</td>
                    <td className="border-t border-line px-3 py-2 text-muted">ชุด {plot.batch.batch_number}</td>
                    <td className="border-t border-line px-3 py-2 text-muted">{formatThaiDate(plot.nursery_start)}</td>
                    <td className="border-t border-line px-3 py-2"><StatusBadge status={cropCycleStatusLabels[plot.status]} /></td>
                    <td className="border-t border-line px-5 py-1">
                      <div className="flex justify-end gap-1">
                        <button type="button" onClick={() => openEditModal(plot)} aria-label={`แก้ไขรอบ ${plot.cycle_code}`} title="แก้ไข" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-track hover:text-ink"><Pencil size={16} aria-hidden="true" /></button>
                        <button type="button" onClick={() => handleDelete(plot)} aria-label={`ลบรอบ ${plot.cycle_code}`} title="ลบ" className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-rose-50 hover:text-low"><Trash2 size={16} aria-hidden="true" /></button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal isOpen={isModalOpen} title={editingPlot ? 'แก้ไขรอบปลูก' : 'รอบปลูกใหม่'} onClose={() => setIsModalOpen(false)}>
        <form onSubmit={(event) => { event.preventDefault(); handleSubmit(); }} className="flex flex-col gap-3.5">
          <div className="grid gap-3.5 sm:grid-cols-2">
            <Field label="โต๊ะ">
              <select value={formData.table_id} onChange={setField('table_id')} disabled={Boolean(editingPlot)} className={inputClass} required>
                <option value="">เลือกโต๊ะ</option>
                {tables.map((table) => <option key={table.id} value={table.id}>โต๊ะ {table.table_number}</option>)}
              </select>
            </Field>
            <Field label="ชุดปลูก">
              <select value={formData.batch_id} onChange={setField('batch_id')} disabled={Boolean(editingPlot)} className={inputClass} required>
                <option value="">เลือกชุดปลูก</option>
                {references.batches.map((batch) => <option key={batch.id} value={batch.id}>ชุด {batch.batch_number}</option>)}
              </select>
            </Field>
          </div>
          <Field label="ชนิดพืช">
            <select value={formData.crop_type_id} onChange={setField('crop_type_id')} disabled={Boolean(editingPlot)} className={inputClass} required>
              <option value="">เลือกชนิดพืช</option>
              {references.cropTypes.map((cropType) => <option key={cropType.id} value={cropType.id}>{cropType.name}</option>)}
            </select>
          </Field>
          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
              <span aria-hidden="true">วันที่เริ่มอนุบาล</span>
              <ThaiDateInput value={formData.nursery_start} onChange={(value) => setFormData((previous) => ({ ...previous, nursery_start: value }))} className="w-full text-sm" label="วันที่เริ่มอนุบาล" required />
            </div>
            <Field label="สถานะ">
              <select value={formData.status} onChange={setField('status')} className={inputClass}>
                {cropCycleStatuses.map((status) => <option key={status.value} value={status.value}>{status.label}</option>)}
              </select>
            </Field>
          </div>
          {(editingPlot || formData.status === 'harvested') && (
            <Field label="ผลผลิตจริง (กก.)">
              <input type="number" min="0" step="0.1" inputMode="decimal" value={formData.harvest_quantity_kg} onChange={setField('harvest_quantity_kg')} className={inputClass} />
            </Field>
          )}
          <div className="mt-1 flex justify-end gap-2">
            <button type="button" onClick={() => setIsModalOpen(false)} className={buttonClass.secondary}>ยกเลิก</button>
            <button type="submit" className={buttonClass.primary}>บันทึก</button>
          </div>
        </form>
      </Modal>
      <Toast message={toast} visible={Boolean(toast)} />
    </div>
  );
}

/** One growing crop on the selected table: dates and how far it is toward harvest. */
function CycleProgress({ cycle }) {
  const start = new Date(`${cycle.nursery_start}T00:00:00`);
  const ready = cycle.expected_ready_on ? new Date(`${cycle.expected_ready_on}T00:00:00`) : null;
  const totalDays = ready ? Math.max(1, Math.round((ready - start) / 86400000)) : null;
  const elapsed = Math.max(0, Math.round((Date.now() - start) / 86400000));
  const percent = totalDays ? Math.min(100, Math.round((elapsed / totalDays) * 100)) : null;
  const daysLeft = totalDays ? totalDays - elapsed : null;

  return (
    <div className="flex flex-col gap-2 rounded-[18px] bg-insight-ink/8 p-3.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{cycle.crop_type.name} · รอบ {cycle.cycle_code}</span>
        <span className="text-[13px] text-insight-muted">{cropCycleStatusLabels[cycle.status]}</span>
      </div>
      {percent !== null && (
        <div role="progressbar" aria-label={`ความคืบหน้าถึงวันเก็บเกี่ยว ${cycle.crop_type.name}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-insight-ink/15">
          <span className="block h-full rounded-full bg-pill transition-[width] duration-700 ease-out" style={{ width: `${percent}%` }} />
        </div>
      )}
      <div className="flex flex-wrap justify-between gap-x-3 text-[13px] text-insight-muted">
        <span>เริ่ม {formatThaiDate(cycle.nursery_start)}</span>
        {cycle.expected_ready_on && (
          <span>{daysLeft > 0 ? `พร้อมเก็บใน ${daysLeft} วัน` : daysLeft === 0 ? 'พร้อมเก็บวันนี้' : `เลยวันเก็บ ${-daysLeft} วัน`} · {formatThaiDate(cycle.expected_ready_on)}</span>
        )}
      </div>
    </div>
  );
}

export default FarmPlots;
