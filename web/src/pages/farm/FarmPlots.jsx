import { useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { Card, ChipGroup, Field, PageHeader, buttonClass, inputClass } from '../../components/ui';
import { useAutomation } from '../../components/AutomationPrompt';
import Toast from '../../components/Toast';
import { ACTIVE_CYCLE_STATUSES, cropCycleStatuses, cropCycleStatusLabels } from '../../constants/cropCycleStatus';
import { formatQuantity } from '../../utils/format';
import { api } from '../../lib/api';
import { formatThaiDate, getLocalDateString, getNextTuesday } from '../../utils/dateUtils';
import { addDays, daysBetween } from '../../utils/calendarDays';
import { BOARD_GROUPS, BoardSummary, GROWING_GROUPS, TableCard, cropsOnTable, describeTable, sortTables, tableWorkFrom } from './TableBoard';
import { prefersReducedMotion } from '../../components/motion';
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
  // The status filter lives in the URL, so a link (e.g. ?status=harvested) and the chips stay in step.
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
  const [boardLoaded, setBoardLoaded] = useState(false);
  const [boardFilter, setBoardFilter] = useState('all');
  const [cropFilter, setCropFilter] = useState('all');
  const [boardOrder, setBoardOrder] = useState('number');
  const [editingTableId, setEditingTableId] = useState(null);
  const [activityRows, setActivityRows] = useState({ inputs: [], open: [] });
  const detailRef = useRef(null);
  const cyclesRef = useRef(null);
  const today = getLocalDateString();

  const showToast = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(''), 1800);
  };

  const loadData = async () => {
    const [cycles, tables, batches, cropTypes] = await Promise.all([
      api('/crop-cycles'),
      api('/tables/board'),
      api('/batches'),
      api('/crop-types'),
    ]);
    setPlots(cycles);
    setReferences({ tables, batches, cropTypes });
    setBoardLoaded(true);
    // Fertilizer/spray and open jobs only add detail to the cards, so a failure here is not fatal.
    const [inputs, open] = await Promise.allSettled([
      api(`/activities?kind=fertilize,spray&status=done&from=${addDays(today, -90)}&to=${today}`),
      api(`/activities?status=pending,in_progress&from=${addDays(today, -90)}&to=${addDays(today, 14)}`),
    ]);
    setActivityRows({
      inputs: inputs.status === 'fulfilled' ? inputs.value : [],
      open: open.status === 'fulfilled' ? open.value : [],
    });
  };

  useEffect(() => {
    loadData().catch((error) => showToast(error.message));
  }, []);

  // A link that asks for a status filter (old ผลผลิต links: ?status=harvested) is about the cycle list, so go to it.
  useEffect(() => {
    if (requestedStatus === 'harvested' && boardLoaded) {
      cyclesRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
    }
  }, [requestedStatus, boardLoaded]);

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

  const tables = useMemo(() => [...references.tables]
    .sort((a, b) => a.table_number - b.table_number)
    .map((table) => ({ ...table, view: describeTable(table) })), [references.tables]);

  const work = useMemo(() => {
    const cycleTable = new Map(plots.map((cycle) => [cycle.id, cycle.table_id]));
    return tableWorkFrom(activityRows, cycleTable, today);
  }, [activityRows, plots, today]);

  const growingTables = tables.filter((table) => GROWING_GROUPS.includes(table.view.group));
  const boardCrops = [...new Set(tables.flatMap(cropsOnTable))].sort((a, b) => a.localeCompare(b, 'th'));
  const activeCrop = boardCrops.includes(cropFilter) ? cropFilter : 'all';
  const shownTables = sortTables(tables.filter((table) => (boardFilter === 'all' || table.view.group === boardFilter)
    && (activeCrop === 'all' || cropsOnTable(table).includes(activeCrop))), boardOrder);
  const soonCount = growingTables.filter((table) => table.view.growing.some((cycle) => cycle.expected_ready_on
    && cycle.expected_ready_on >= today && cycle.expected_ready_on <= addDays(today, 7))).length;
  const overdueCount = [...work.values()].reduce((sum, item) => sum + item.overdue, 0);

  // The detail follows the filters: a picked table that is filtered out gives way to the first one shown.
  const pickable = shownTables.length ? shownTables : tables;
  const defaultTableId = (pickable.find((table) => table.view.group === 'ready')
    || pickable.find((table) => GROWING_GROUPS.includes(table.view.group))
    || pickable[0])?.id;
  const shownTableId = pickable.some((table) => table.id === selectedTableId) ? selectedTableId : defaultTableId;
  const shownTable = tables.find((table) => table.id === shownTableId);
  const shownCycles = tableCycles.get(shownTableId) || [];
  const growingHere = shownCycles.filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status));
  const pastHere = shownCycles.filter((cycle) => !ACTIVE_CYCLE_STATUSES.includes(cycle.status));
  const activeCount = plots.filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status)).length;
  const shownGroup = BOARD_GROUPS.find((group) => group.key === shownTable?.view.group);

  // Below xl the detail sits under the board, so bring it into view when a table is picked.
  const selectTable = (tableId) => {
    setSelectedTableId(tableId);
    if (window.matchMedia('(max-width: 1279px)').matches) {
      window.requestAnimationFrame(() => detailRef.current?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' }));
    }
  };

  // In-card actions. Each throws on failure so the card form keeps its fields and shows the message.
  const afterSave = async (message, result) => {
    await loadData();
    const warnings = result?.warnings || [];
    showToast(warnings.length ? warnings.join(' · ') : message);
  };

  const changeStage = async (cycle, step, values) => {
    const body = Object.fromEntries(Object.entries(values).filter(([, value]) => value !== undefined));
    const table = tables.find((item) => item.view.growing.some((growing) => growing.id === cycle.id));
    const result = step === 'harvest_more'
      ? await api(`/crop-cycles/${cycle.id}/harvests`, {
        method: 'POST',
        body: JSON.stringify({ harvested_on: body.on_date, quantity_kg: body.quantity_kg, final: false, reason: body.reason }),
      })
      : await api(`/crop-cycles/${cycle.id}/status`, { method: 'POST', body: JSON.stringify({ status: step, ...body }) });
    const done = step === 'harvest_more' ? `บันทึกเก็บเพิ่ม ${body.quantity_kg} กก.` : `เปลี่ยนเป็น${cropCycleStatusLabels[step]}`;
    await afterSave(`โต๊ะ ${table?.table_number ?? ''} ${cycle.crop_name}: ${done}`, result);
  };

  const finishCleanup = async (table, day) => {
    const harvestedIds = table.cycles.filter((cycle) => cycle.awaiting_cleanup).map((cycle) => cycle.id);
    const onThisTable = (target) => target.table_id === table.id || harvestedIds.includes(target.crop_cycle_id);
    // Tick off the planned cleanup when it covers only this table; otherwise record a new one for it.
    const planned = activityRows.open.filter((activity) => activity.kind === 'cleanup'
      && activity.targets.length > 0 && activity.targets.every(onThisTable));
    if (planned.length) {
      for (const activity of planned) {
        await api(`/activities/${activity.id}/status`, { method: 'POST', body: JSON.stringify({ status: 'done', on_date: day }) });
      }
    } else {
      await api('/activities', {
        method: 'POST',
        body: JSON.stringify({
          kind: 'cleanup', status: 'done', done_on: day,
          cycle_ids: harvestedIds, table_ids: harvestedIds.length ? [] : [table.id],
        }),
      });
    }
    await afterSave(`โต๊ะ ${table.table_number} ล้างแล้ว พร้อมปลูก`);
  };

  const startCycle = async (table, values) => {
    const crop = references.cropTypes.find((item) => item.id === values.crop_type_id);
    const mode = await ask('cycle_tasks', `รอบปลูกใหม่ ${crop?.name || ''}`);
    if (!mode) return false;
    const result = await api('/crop-cycles', {
      method: 'POST',
      body: JSON.stringify({ ...values, table_id: table.id, status: 'nursery', create_tasks: mode === 'auto' }),
    });
    await afterSave(`เริ่มปลูก ${crop?.name || ''} ที่โต๊ะ ${table.table_number}`, result);
    return true;
  };

  const cardActions = { changeStage, finishCleanup, startCycle, cropTypes: references.cropTypes, batches: references.batches };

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

      <BoardSummary tables={tables} filter={boardFilter} onFilter={setBoardFilter} soon={soonCount} overdue={overdueCount} />

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1fr)_360px] 2xl:grid-cols-[minmax(0,1fr)_400px]">
        <div className="flex min-w-0 flex-col gap-4">
          {!boardLoaded ? (
            <Card className="px-5 py-10 text-center text-sm text-muted">กำลังโหลดโต๊ะ…</Card>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  {boardCrops.length > 0 && (
                    <ChipGroup label="กรองตามพืช" value={activeCrop} onChange={setCropFilter} options={[['all', 'ทุกพืช'], ...boardCrops.map((crop) => [crop, crop])]} />
                  )}
                </div>
                <div className="flex items-center gap-2 text-sm text-muted">
                  <span aria-live="polite">{shownTables.length} จาก {tables.length} โต๊ะ</span>
                  <ChipGroup label="เรียงโต๊ะ" value={boardOrder} onChange={setBoardOrder} options={[['number', 'เลขโต๊ะ'], ['harvest', 'ใกล้เก็บก่อน']]} />
                </div>
              </div>
              {shownTables.length === 0 ? (
                <Card className="px-5 py-10 text-center text-sm text-muted">ไม่มีโต๊ะที่ตรงกับตัวกรอง</Card>
              ) : (
                // While a card has its form open, the others in its row keep their own height.
                <div className={`grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-3 ${editingTableId ? 'items-start' : ''}`}>
                  {shownTables.map((table, index) => (
                    <TableCard
                      key={table.id}
                      table={table}
                      work={work.get(table.id)}
                      today={today}
                      index={index}
                      lastCycle={(tableCycles.get(table.id) || []).find((cycle) => !ACTIVE_CYCLE_STATUSES.includes(cycle.status))}
                      selected={table.id === shownTableId}
                      onSelect={() => selectTable(table.id)}
                      editing={editingTableId === table.id}
                      onEdit={() => { setEditingTableId(table.id); setSelectedTableId(table.id); }}
                      onCloseEdit={() => setEditingTableId(null)}
                      actions={cardActions}
                    />
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <section ref={detailRef} key={shownTableId} aria-live="polite" className="rise-in flex scroll-mt-20 flex-col gap-4 rounded-card border border-insight-line bg-insight p-5 text-insight-ink shadow-card md:scroll-mt-4 xl:sticky xl:top-4">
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
                  {shownTable.view.stage ? cropCycleStatusLabels[shownTable.view.stage] : shownGroup?.label}
                </span>
              </div>

              {growingHere.length === 0 ? (
                <p className="m-0 text-[15px] text-insight-muted">
                  {shownTable.view.group === 'cleaning' ? 'เก็บเกี่ยวแล้ว ทำความสะอาดโต๊ะก่อนเริ่มรอบใหม่' : 'โต๊ะนี้ว่างอยู่ เริ่มรอบปลูกใหม่ได้เลย'}
                </p>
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

      <Card ref={cyclesRef} className="rise-in flex scroll-mt-20 flex-col md:scroll-mt-4" style={{ animationDelay: '90ms' }}>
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
  // Whole calendar days, the same count the board cards use.
  const today = getLocalDateString();
  const totalDays = cycle.expected_ready_on ? Math.max(1, daysBetween(cycle.nursery_start, cycle.expected_ready_on)) : null;
  const elapsed = Math.max(0, daysBetween(cycle.nursery_start, today));
  const percent = totalDays ? Math.min(100, Math.round((elapsed / totalDays) * 100)) : null;
  const daysLeft = totalDays ? daysBetween(today, cycle.expected_ready_on) : null;

  return (
    <div className="flex flex-col gap-2 rounded-[18px] bg-insight-ink/8 p-3.5">
      <div className="flex items-baseline justify-between gap-3 text-sm">
        <span className="font-semibold">{cycle.crop_type.name} · รอบ {cycle.cycle_code}</span>
        <span className="text-[13px] text-insight-muted">{cropCycleStatusLabels[cycle.status]}</span>
      </div>
      {percent !== null && (
        <div role="progressbar" aria-label={`ความคืบหน้าถึงวันเก็บเกี่ยว ${cycle.crop_type.name}`} aria-valuenow={percent} aria-valuemin={0} aria-valuemax={100} className="h-2 overflow-hidden rounded-full bg-insight-ink/15">
          <span className="fill-x block h-full rounded-full bg-pill" style={{ width: `${percent}%` }} />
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
