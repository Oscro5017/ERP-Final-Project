import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import StatusBadge from '../../components/StatusBadge';
import Modal from '../../components/Modal';
import { Card, ChipGroup, Field, PageHeader, buttonClass, inputClass } from '../../components/ui';
import { useAutomation } from '../../components/AutomationPrompt';
import Toast from '../../components/Toast';
import { ACTIVE_CYCLE_STATUSES, cropCycleStatuses, cropCycleStatusLabels } from '../../constants/cropCycleStatus';
import { api } from '../../lib/api';
import { useDisplay } from '../../lib/display';
import { formatThaiDate, getLocalDateString, getNextTuesday } from '../../utils/dateUtils';
import { addDays } from '../../utils/calendarDays';
import { BoardSummary, GROWING_GROUPS, GroupedBoard, TableCard, TableDetail, TableTile, cropsOnTable, describeTable, sortTables, tableWorkFrom } from './TableBoard';
import ExpandPanel from '../../components/ExpandPanel';
import { prefersReducedMotion } from '../../components/motion';
import ThaiDateInput from '../../components/ThaiDateInput';
import { useDialog } from '../../components/DialogProvider';
import CycleCountFields, { blankCounts, countsPayload } from './CycleCountFields';

const emptyForm = {
  table_id: '',
  batch_id: '',
  crop_type_id: '',
  nursery_start: '',
  harvest_quantity_kg: '',
  status: 'nursery',
  counts: blankCounts,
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
  // The table lifted into the panel: { id, withForm }.
  const [lifted, setLifted] = useState(null);
  // Bumped after the panel or the edit dialog saves, so the cycle detail in the panel reloads.
  const [detailVersion, setDetailVersion] = useState(0);
  const [boardLoaded, setBoardLoaded] = useState(false);
  const [boardFilter, setBoardFilter] = useState('all');
  const [cropFilter, setCropFilter] = useState('all');
  const [boardOrder, setBoardOrder] = useState('number');
  // Tiles or detailed cards: the reading option picks one, a choice made here wins until the option changes.
  const { density } = useDisplay();
  const [viewPick, setViewPick] = useState(null);
  useEffect(() => setViewPick(null), [density]);
  const view = viewPick ?? (density === 'simple' ? 'groups' : 'cards');
  const [activityRows, setActivityRows] = useState({ inputs: [], open: [] });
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
      counts: { seed_count: plot.seed_count ?? '', plant_count: plot.plant_count ?? '', deduct_seeds: true },
    });
    setIsModalOpen(true);
  };

  const handleSubmit = async () => {
    if (!formData.table_id || !formData.batch_id || !formData.crop_type_id || !formData.nursery_start) {
      showToast('กรุณากรอกข้อมูลให้ครบถ้วน');
      return;
    }
    const { counts, ...fields } = formData;
    const payload = {
      ...fields,
      table_id: Number(formData.table_id),
      batch_id: Number(formData.batch_id),
      crop_type_id: Number(formData.crop_type_id),
      harvest_quantity_kg: formData.harvest_quantity_kg === '' ? null : Number(formData.harvest_quantity_kg),
    };
    const previous = plots.find((plot) => plot.id === editingPlot);
    const crop = references.cropTypes.find((item) => item.id === payload.crop_type_id);
    const countBody = countsPayload(counts, crop);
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
          body: JSON.stringify({
            status: payload.status,
            nursery_start: payload.nursery_start,
            harvest_quantity_kg: payload.harvest_quantity_kg,
            // Only counts that changed, so an edit does not touch the seed record needlessly.
            ...(countBody.seed_count !== (previous?.seed_count ?? null) ? { seed_count: countBody.seed_count } : {}),
            ...(countBody.plant_count !== (previous?.plant_count ?? null) ? { plant_count: countBody.plant_count } : {}),
            ...choices,
          }),
        });
        showToast('แก้ไขแปลงสำเร็จ');
      } else {
        await api('/crop-cycles', { method: 'POST', body: JSON.stringify({ ...payload, ...countBody, ...choices }) });
        showToast('เพิ่มแปลงเพาะปลูกสำเร็จ');
      }
      await loadData();
      setDetailVersion((version) => version + 1);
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

  const activeCount = plots.filter((cycle) => ACTIVE_CYCLE_STATUSES.includes(cycle.status)).length;
  const liftedTable = lifted && tables.find((table) => table.id === lifted.id);
  const liftOrigin = useCallback(() => document.querySelector(`[data-focus="tables-${lifted?.id}"]`), [lifted?.id]);
  const closeLift = useCallback(() => setLifted(null), []);

  // In-card actions. Each throws on failure so the card form keeps its fields and shows the message.
  const afterSave = async (message, result) => {
    await loadData();
    setDetailVersion((version) => version + 1);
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

  const setField = (field) => (event) => setFormData((previous) => ({ ...previous, [field]: event.target.value }));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        eyebrow={`มี ${references.batches.length} ชุดปลูก กำลังปลูก ${activeCount} รอบ`}
        title={`โต๊ะปลูก ${tables.length || ''} โต๊ะ`}
      >
        <button type="button" onClick={openCreateModal} className={buttonClass.primary}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />รอบปลูกใหม่
        </button>
      </PageHeader>

      <BoardSummary tables={tables} filter={boardFilter} onFilter={setBoardFilter} soon={soonCount} overdue={overdueCount} />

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
              {density === 'simple' ? (
                // Two plain, labelled lists instead of two more rows of pills.
                <>
                  <label className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                    แสดงเป็น
                    <select value={view} onChange={(event) => setViewPick(event.target.value)} className={`${inputClass} !w-auto`}>
                      <option value="groups">แยกตามสถานะ</option>
                      <option value="tiles">เรียงเลขโต๊ะ</option>
                      <option value="cards">การ์ดละเอียด</option>
                    </select>
                  </label>
                  <label className="flex items-center gap-2 text-[15px] font-semibold text-ink">
                    เรียงตาม
                    <select value={boardOrder} onChange={(event) => setBoardOrder(event.target.value)} className={`${inputClass} !w-auto`}>
                      <option value="number">เลขโต๊ะ</option>
                      <option value="harvest">ใกล้เก็บก่อน</option>
                    </select>
                  </label>
                </>
              ) : (
                <>
                  <ChipGroup label="รูปแบบการแสดงโต๊ะ" value={view} onChange={setViewPick} options={[['groups', 'แยกตามสถานะ'], ['tiles', 'เรียงเลขโต๊ะ'], ['cards', 'การ์ดละเอียด']]} />
                  <ChipGroup label="เรียงโต๊ะ" value={boardOrder} onChange={setBoardOrder} options={[['number', 'เลขโต๊ะ'], ['harvest', 'ใกล้เก็บก่อน']]} />
                </>
              )}
            </div>
          </div>
          {shownTables.length === 0 ? (
            <Card className="px-5 py-10 text-center text-sm text-muted">ไม่มีโต๊ะที่ตรงกับตัวกรอง</Card>
          ) : view === 'groups' ? (
            <GroupedBoard tables={shownTables} workOf={(id) => work.get(id)} today={today} order={boardOrder} onOpen={(id) => setLifted({ id, withForm: false })} />
          ) : (
            <div className={view === 'tiles' ? 'grid grid-cols-[repeat(auto-fill,minmax(8.5rem,1fr))] gap-4 pt-2' : 'grid grid-cols-[repeat(auto-fill,minmax(232px,1fr))] gap-3'}>
              {shownTables.map((table, index) => (view === 'tiles' ? (
                <TableTile key={table.id} table={table} work={work.get(table.id)} today={today} onOpen={(withForm) => setLifted({ id: table.id, withForm })} />
              ) : (
                <TableCard
                  key={table.id}
                  table={table}
                  work={work.get(table.id)}
                  today={today}
                  index={index}
                  lastCycle={(tableCycles.get(table.id) || []).find((cycle) => !ACTIVE_CYCLE_STATUSES.includes(cycle.status))}
                  onOpen={(withForm) => setLifted({ id: table.id, withForm })}
                />
              )))}
            </div>
          )}
        </>
      )}
      </div>

      <ExpandPanel
        open={Boolean(liftedTable)}
        origin={liftOrigin}
        onClose={closeLift}
        label={liftedTable ? `โต๊ะ ${liftedTable.table_number}` : ''}
        className="h-full max-w-6xl"
        surface="bg-bg"
      >
        {liftedTable && (
          <TableDetail
            table={liftedTable}
            work={work.get(liftedTable.id)}
            today={today}
            history={tableCycles.get(liftedTable.id) || []}
            formOpen={lifted.withForm}
            onOpenForm={() => setLifted({ ...lifted, withForm: true })}
            onCloseForm={() => setLifted({ ...lifted, withForm: false })}
            onEditCycle={openEditModal}
            onCycleChanged={() => loadData().catch((error) => showToast(error.message))}
            refreshKey={detailVersion}
            actions={cardActions}
          />
        )}
      </ExpandPanel>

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
          <CycleCountFields
            counts={formData.counts}
            onChange={(counts) => setFormData((previous) => ({ ...previous, counts }))}
            crop={references.cropTypes.find((item) => String(item.id) === String(formData.crop_type_id))}
            free={editingPlot ? null : tables.find((table) => String(table.id) === String(formData.table_id))?.free_plants ?? null}
            capacity={tables.find((table) => String(table.id) === String(formData.table_id))?.capacity_plants ?? null}
            isNew={!editingPlot}
          />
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

export default FarmPlots;
