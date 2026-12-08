import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, Check, ChevronDown, FlaskConical, Lock, Pencil, Plus, Sprout, Trash2 } from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import AutocompleteInput from '../../components/AutocompleteInput';
import { useAutomation } from '../../components/AutomationPrompt';
import Modal from '../../components/Modal';
import StatusBadge from '../../components/StatusBadge';
import ThaiDateInput from '../../components/ThaiDateInput';
import MaskedText from '../../components/MaskedText';
import { Card, CardTitle, Field, PageHeader, buttonClass, inputClass } from '../../components/ui';
import { ACTIVE_CYCLE_STATUSES, cropCycleStatusLabels } from '../../constants/cropCycleStatus';
import { formatQuantity } from '../../utils/format';
import { api } from '../../lib/api';
import { fetchAll } from '../../lib/lookups';
import { itemName } from '../../utils/itemCategories';
import { formatThaiDate, formatThaiDateTime } from '../../utils/dateUtils';
import { useDialog } from '../../components/DialogProvider';

// Stock source of a mixed item: '' keeps the mapping remembered for its name.
const stockChoice = (item) => {
  if (!item.stock) return {};
  return { product_id: item.stock === 'none' ? null : Number(item.stock) };
};

// Fertilizer and spray records are activities (kind fertilize/spray) since the activities change.
// The category text the user types becomes the title and decides the kind, as in the phone app.
const SPRAY_WORDS = ['ยา', 'สาร', 'ฉีด', 'พ่น'];
const inputKind = (category) => (SPRAY_WORDS.some((word) => category.includes(word)) ? 'spray' : 'fertilize');

const fromActivity = (activity) => ({
  id: activity.id,
  applied_date: activity.done_on || activity.planned_date,
  category: activity.title,
  note: activity.note,
  is_masked: activity.is_masked,
  items: (activity.items || []).map((item) => ({ ...item, is_masked: item.is_masked ?? activity.is_masked })),
});

const activityBody = ({ applied_date, category, note, items }) => ({
  ...(category ? { title: category } : {}),
  done_on: applied_date,
  note,
  items,
});

const newestFirst = (a, b) => (b.applied_date || '').localeCompare(a.applied_date || '');

function StockSelect({ value, products, onChange }) {
  return (
    <select aria-label="ตัดสต็อกจาก" value={value || ''} onChange={(event) => onChange(event.target.value)} className={`${inputClass} w-full`}>
      <option value="">ตัดสต็อกตามที่เคยเลือกไว้กับชื่อนี้</option>
      <option value="none">ไม่ตัดสต็อก</option>
      {products.map((product) => <option key={product.id} value={product.id}>ตัดจาก {itemName(product)} (เหลือ {product.on_hand} {product.unit})</option>)}
    </select>
  );
}

/**
 * Everything about one crop cycle: stages, harvest, fertilizer/spray log and status history.
 * The /plots/:id page shows it with a back link and page title; the table panel on the plots page
 * shows it `embedded` (a smaller heading, an edit button). refreshKey reloads it after the panel
 * changed the cycle; onChanged tells the panel this one saved something.
 */
export function CycleDetail({ cycleId, embedded = false, refreshKey = 0, onChanged, onEdit }) {
  const { confirm, alert } = useDialog();
  const { ask } = useAutomation();
  const [stockItems, setStockItems] = useState([]);
  const id = String(cycleId);
  const loadedId = useRef(null);
  const [plot, setPlot] = useState(null);
  const [harvestQuantity, setHarvestQuantity] = useState('');
  const [isSavingHarvestQuantity, setIsSavingHarvestQuantity] = useState(false);
  const [inputApplications, setInputApplications] = useState([]);
  const [statusLogs, setStatusLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState('');
  const [form, setForm] = useState({
    applied_date: new Date().toISOString().slice(0, 10),
    category: '',
    note: '',
    items: [{ item_name: '', quantity: 1, unit: '' }],
  });

  // Expand/Collapse state for history items (default to open for all)
  const [expandedIds, setExpandedIds] = useState({});

  // Edit modal state
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [editingAppId, setEditingAppId] = useState(null);
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');
  const [editForm, setEditForm] = useState({
    applied_date: '',
    category: '',
    note: '',
    items: [],
  });

  useEffect(() => {
    fetchAll('/products')
      .then((items) => setStockItems(items.filter((item) => item.is_active !== false && item.category !== 'vegetable')))
      .catch(() => {});
  }, []);

  const stockFields = (item, productId) => {
    const product = stockItems.find((entry) => String(entry.id) === productId);
    if (!product) return { stock: productId };
    return {
      stock: productId,
      unit: product.unit,
      ...(item.item_name || product.is_masked ? {} : { item_name: product.name }),
    };
  };

  useEffect(() => {
    // A refresh of the same cycle keeps what is shown; only another cycle shows the loading line.
    if (loadedId.current !== id) setIsLoading(true);
    api('/crop-cycles')
      .then(async (cycles) => {
        const matchingPlot = cycles.find((cycle) => String(cycle.id) === id);
        setPlot(matchingPlot || null);
        if (matchingPlot) {
          setHarvestQuantity(matchingPlot.harvest_quantity_kg ?? '');
          const [applications, logs] = await Promise.all([
            api(`/activities?cycle_id=${matchingPlot.id}&kind=fertilize,spray`).then((rows) => rows.map(fromActivity).sort(newestFirst)),
            api(`/crop-cycles/${matchingPlot.id}/status-log`),
          ]);
          return { applications, logs };
        }
        return { applications: [], logs: [] };
      })
      .then(({ applications, logs }) => {
        const apps = applications || [];
        setInputApplications(apps);
        setStatusLogs(logs || []);
        // Default all to expanded
        const initialExpanded = {};
        apps.forEach((app) => {
          initialExpanded[app.id] = true;
        });
        setExpandedIds(initialExpanded);
      })
      .catch((requestError) => setError(requestError.message))
      .finally(() => {
        loadedId.current = id;
        setIsLoading(false);
      });
  }, [id, refreshKey]);

  const totalApplications = useMemo(() => inputApplications.length, [inputApplications]);

  const saveHarvestQuantity = async () => {
    if (!plot) return;
    const quantity = harvestQuantity === '' ? null : Number(harvestQuantity);
    const choices = {};
    if (plot.crop_type.product_id && quantity > 0) {
      const mode = await ask('harvest_stock', `${plot.crop_type.name} ${quantity} กก.`);
      if (!mode) return;
      choices.record_harvest_stock = mode === 'auto';
    }
    setIsSavingHarvestQuantity(true);
    try {
      const updated = await api(`/crop-cycles/${plot.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ harvest_quantity_kg: quantity, ...choices }),
      });
      setPlot(updated);
      onChanged?.();
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSavingHarvestQuantity(false);
    }
  };

  const toggleExpand = (appId) => {
    setExpandedIds((prev) => ({
      ...prev,
      [appId]: !prev[appId],
    }));
  };

  const updateItem = (index, field, value) => {
    setForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    }));
  };

  const addItemRow = () => {
    setForm((current) => ({
      ...current,
      items: [...current.items, { item_name: '', quantity: 1, unit: '' }],
    }));
  };

  const removeItemRow = (index) => {
    setForm((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const submitApplication = async () => {
    if (!plot) return;
    const payload = {
      applied_date: form.applied_date,
      category: form.category || 'ปุ๋ย',
      note: form.note || null,
      items: form.items
        .filter((item) => item.item_name && item.item_name.trim())
        .map((item) => ({
          item_name: item.item_name.trim(),
          quantity: Number(item.quantity || 0),
          unit: item.unit.trim(),
          ...stockChoice(item),
        })),
    };

    if (!payload.items.length) {
      setError('กรุณาเพิ่มรายการปุ๋ย/ยาอย่างน้อย 1 รายการ');
      return;
    }

    setIsSaving(true);
    setError('');
    try {
      const created = fromActivity(await api('/activities', {
        method: 'POST',
        body: JSON.stringify({ ...activityBody(payload), kind: inputKind(payload.category), cycle_ids: [plot.id], status: 'done' }),
      }));
      setInputApplications((current) => [created, ...current].sort(newestFirst));
      setExpandedIds((prev) => ({ ...prev, [created.id]: true }));
      onChanged?.();
      setForm({
        applied_date: new Date().toISOString().slice(0, 10),
        category: '',
        note: '',
        items: [{ item_name: '', quantity: 1, unit: '' }],
      });
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDeleteApplication = async (appId) => {
    if (!await confirm('คุณต้องการลบรายการบันทึกปุ๋ย/ยานี้ใช่หรือไม่?')) {
      return;
    }

    try {
      await api(`/activities/${appId}`, { method: 'DELETE' });
      setInputApplications((current) => current.filter((app) => app.id !== appId));
      onChanged?.();
    } catch (deleteError) {
      await alert(`ลบรายการไม่สำเร็จ: ${deleteError.message}`);
    }
  };

  const openEditModal = (application) => {
    setEditingAppId(application.id);
    setEditForm({
      applied_date: application.applied_date,
      category: application.category || '',
      note: application.note || '',
      items: (application.items || []).map((item) => ({
        stock: item.product_id ? String(item.product_id) : 'none',
        item_name: item.item_name,
        quantity: item.quantity,
        unit: item.unit || '',
      })),
    });
    setEditError('');
    setIsEditModalOpen(true);
  };

  const updateEditItem = (index, field, value) => {
    setEditForm((current) => ({
      ...current,
      items: current.items.map((item, itemIndex) => itemIndex === index ? { ...item, [field]: value } : item),
    }));
  };

  const addEditItemRow = () => {
    setEditForm((current) => ({
      ...current,
      items: [...current.items, { item_name: '', quantity: 1, unit: '' }],
    }));
  };

  const removeEditItemRow = (index) => {
    setEditForm((current) => ({
      ...current,
      items: current.items.filter((_, itemIndex) => itemIndex !== index),
    }));
  };

  const submitEditApplication = async () => {
    const validItems = editForm.items
      .filter((item) => item.item_name && item.item_name.trim())
      .map((item) => ({
        item_name: item.item_name.trim(),
        quantity: Number(item.quantity || 0),
        unit: item.unit.trim(),
        ...stockChoice(item),
      }));

    if (!validItems.length) {
      setEditError('กรุณาเพิ่มรายการปุ๋ย/ยาอย่างน้อย 1 รายการ');
      return;
    }

    setIsSavingEdit(true);
    setEditError('');
    try {
      const updated = fromActivity(await api(`/activities/${editingAppId}`, {
        method: 'PATCH',
        body: JSON.stringify(activityBody({
          applied_date: editForm.applied_date,
          category: editForm.category.trim(),
          note: editForm.note.trim() || null,
          items: validItems,
        })),
      }));

      setInputApplications((current) =>
        current.map((app) => (app.id === editingAppId ? updated : app)).sort(newestFirst)
      );
      setIsEditModalOpen(false);
      onChanged?.();
    } catch (requestError) {
      setEditError(requestError.message);
    } finally {
      setIsSavingEdit(false);
    }
  };

  const renderItemRow = (item, index) => (
    <div key={index} className="grid gap-3 rounded-[18px] border border-line bg-track/35 p-3 md:grid-cols-[1.6fr_0.8fr_0.9fr_auto]">
      <Field label="ชื่อปุ๋ย/ยา">
        <AutocompleteInput
          value={item.item_name}
          onChange={(value) => updateItem(index, 'item_name', value)}
          placeholder="เช่น ปุ๋ย A"
          onSuggestionSelect={(suggestion) => {
            updateItem(index, 'item_name', suggestion.item_name);
            if (suggestion.last_unit) updateItem(index, 'unit', suggestion.last_unit);
            if (suggestion.last_category) setForm((current) => ({ ...current, category: suggestion.last_category }));
          }}
        />
      </Field>
      <Field label="ปริมาณ">
        <input
          type="number"
          min="0"
          step="0.1"
          inputMode="decimal"
          value={item.quantity}
          onChange={(event) => updateItem(index, 'quantity', Number(event.target.value || 0))}
          className={`${inputClass} w-full`}
        />
      </Field>
      <Field label="หน่วย">
        <AutocompleteInput
          value={item.unit}
          onChange={(value) => updateItem(index, 'unit', value)}
          placeholder="เช่น ลิตร"
          onSuggestionSelect={(suggestion) => updateItem(index, 'unit', suggestion.last_unit || item.unit)}
        />
      </Field>
      <div className="flex items-end">
        <button
          type="button"
          onClick={() => removeItemRow(index)}
          disabled={form.items.length === 1}
          className="inline-flex h-12 w-12 items-center justify-center rounded-full text-muted transition-colors hover:bg-rose-50 hover:text-low disabled:cursor-not-allowed disabled:opacity-40"
          aria-label="ลบรายการนี้"
        >
          <Trash2 size={17} aria-hidden="true" />
        </button>
      </div>
      <div className="col-span-full">
        <StockSelect value={item.stock} products={stockItems} onChange={(value) => setForm((current) => ({ ...current, items: current.items.map((row, i) => (i === index ? { ...row, ...stockFields(row, value) } : row)) }))} />
      </div>
    </div>
  );

  if (isLoading) return <p className="py-16 text-center text-sm text-muted">กำลังโหลดข้อมูลรอบปลูก…</p>;
  if (!plot) return (
    <Card className="mx-auto flex max-w-lg flex-col items-center gap-2 border-dashed p-8 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-green-1 text-accent"><Sprout size={22} aria-hidden="true" /></span>
      <h1 className={`m-0 font-display font-bold ${embedded ? 'text-base' : 'text-xl'}`}>{error ? 'โหลดรอบปลูกไม่สำเร็จ' : 'ไม่พบรอบปลูกนี้'}</h1>
      <p className="m-0 text-sm text-muted">{error || 'รอบปลูกนี้อาจถูกลบไปแล้ว หรือลิงก์ไม่ถูกต้อง'}</p>
      {!embedded && <Link to="/plots" className={`${buttonClass.primary} mt-2`}>กลับไปหน้าโต๊ะปลูก</Link>}
    </Card>
  );

  const stages = [
    { key: 'nursery', label: 'อนุบาล', date: plot.nursery_start },
    { key: 'bushed', label: 'สร้างพุ่ม', date: plot.transplant_date || plot.expected_transplant_on, planned: !plot.transplant_date },
    { key: 'ready_to_harvest', label: 'พร้อมเก็บเกี่ยว', date: plot.expected_ready_on, planned: true },
    { key: 'harvested', label: 'เก็บเกี่ยวแล้ว', date: plot.harvest_date, planned: !plot.harvest_date },
  ];
  const currentStage = Math.max(0, stages.findIndex((stage) => stage.key === (plot.status === 'harvesting' ? 'ready_to_harvest' : plot.status)));
  const readyOn = plot.expected_ready_on ? new Date(`${plot.expected_ready_on}T00:00:00`) : null;
  const daysToReady = readyOn ? Math.round((readyOn - new Date(new Date().toDateString())) / 86400000) : null;
  const isGrowing = ACTIVE_CYCLE_STATUSES.includes(plot.status);

  return (
    <div className="flex flex-col gap-5">
      {embedded ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
            <h3 className="m-0 font-display text-xl font-bold">{plot.crop_type.name}</h3>
            <span className="text-sm text-muted">รอบ {plot.cycle_code} · ชุดปลูก {plot.batch.batch_number}</span>
            <StatusBadge status={cropCycleStatusLabels[plot.status]} />
          </div>
          {onEdit && (
            <button type="button" onClick={() => onEdit(plot)} className={buttonClass.compact}>
              <Pencil size={15} aria-hidden="true" />แก้ไขรอบ
            </button>
          )}
        </div>
      ) : (
        <>
          <Link to="/plots" className="inline-flex min-h-11 items-center gap-1.5 self-start rounded-full pr-3 text-sm font-semibold text-accent hover:underline">
            <ArrowLeft size={16} aria-hidden="true" />โต๊ะปลูก
          </Link>
          <PageHeader
            eyebrow={`รอบ ${plot.cycle_code} · ชุดปลูก ${plot.batch.batch_number}`}
            title={`โต๊ะ ${plot.table.table_number} · ${plot.crop_type.name}`}
          >
            <StatusBadge status={cropCycleStatusLabels[plot.status]} />
          </PageHeader>
        </>
      )}

      {error && <p role="alert" className="m-0 rounded-[18px] bg-rose-50 px-4 py-3 text-sm text-low">{error}</p>}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.6fr)_minmax(280px,1fr)]">
        <Card className="rise-in flex flex-col gap-5 p-5">
          <CardTitle>ระยะการปลูก</CardTitle>
          <ol className="m-0 grid list-none grid-cols-2 gap-x-3 gap-y-5 p-0 sm:grid-cols-4">
            {stages.map((stage, index) => {
              const done = index < currentStage || (index === currentStage && plot.status === 'harvested');
              const current = index === currentStage && plot.status !== 'harvested';
              return (
                <li key={stage.key} aria-current={current ? 'step' : undefined} className="flex flex-col gap-2">
                  <span className="relative flex items-center">
                    <span
                      className={`z-10 flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold transition-colors duration-500 ${
                        done ? 'bg-accent text-on-accent' : current ? 'bg-primary text-on-primary ring-4 ring-green-1' : 'border-[1.5px] border-dashed border-muted text-muted'
                      }`}
                    >
                      {done ? <Check size={16} strokeWidth={3} aria-hidden="true" /> : index + 1}
                    </span>
                    {index < stages.length - 1 && (
                      <span aria-hidden="true" className="ml-2 hidden h-1 flex-1 overflow-hidden rounded-full bg-track sm:block">
                        <span className={`block h-full rounded-full bg-accent transition-[width] duration-700 ease-out ${index < currentStage ? 'w-full' : 'w-0'}`} />
                      </span>
                    )}
                  </span>
                  <span className={`text-sm ${current ? 'font-semibold' : ''}`}>{stage.label}</span>
                  <span className="text-[13px] text-muted">
                    {stage.date ? `${stage.planned && !done ? 'คาดว่า ' : ''}${formatThaiDate(stage.date)}` : '—'}
                  </span>
                </li>
              );
            })}
          </ol>
          <dl className="m-0 grid grid-cols-2 gap-3 border-t border-line pt-4 text-sm sm:grid-cols-4">
            <div><dt className="text-[13px] text-muted">อนุบาล</dt><dd className="m-0 font-semibold">{plot.crop_type.nursery_days} วัน</dd></div>
            <div><dt className="text-[13px] text-muted">โตในโต๊ะ</dt><dd className="m-0 font-semibold">{plot.crop_type.growth_days} วัน</dd></div>
            <div><dt className="text-[13px] text-muted">จำนวนต้น</dt><dd className="m-0 font-semibold">{plot.plant_count ?? plot.seed_count ?? '—'}</dd></div>
            <div><dt className="text-[13px] text-muted">บันทึกปุ๋ย/ยา</dt><dd className="m-0 font-semibold">{totalApplications} ครั้ง</dd></div>
          </dl>
        </Card>

        <Card className="rise-in flex flex-col gap-3 p-5" style={{ animationDelay: '45ms' }}>
          {plot.status === 'harvested' ? (
            <>
              <span className="text-sm text-muted">ผลผลิตจริง</span>
              <span className="font-display text-[52px] font-bold leading-none text-accent">
                {plot.harvest_quantity_kg != null ? formatQuantity(plot.harvest_quantity_kg) : '—'}
                <span className="text-base font-medium text-muted"> กก.</span>
              </span>
              <form onSubmit={(event) => { event.preventDefault(); saveHarvestQuantity(); }} className="mt-auto flex items-end gap-2">
                <Field label="แก้น้ำหนักที่เก็บได้ (กก.)" className="min-w-0 flex-1">
                  <input type="number" min="0" step="0.1" inputMode="decimal" value={harvestQuantity} onChange={(event) => setHarvestQuantity(event.target.value)} className={`${inputClass} w-full`} />
                </Field>
                <button type="submit" disabled={isSavingHarvestQuantity} className={buttonClass.primary}>{isSavingHarvestQuantity ? 'กำลังบันทึก…' : 'บันทึก'}</button>
              </form>
            </>
          ) : (
            <>
              <span className="text-sm text-muted">{isGrowing ? 'พร้อมเก็บเกี่ยว' : 'สถานะ'}</span>
              {daysToReady === null ? (
                <span className="font-display text-3xl font-bold">ยังไม่ทราบวัน</span>
              ) : (
                <span className={`font-display text-[52px] font-bold leading-none ${daysToReady < 0 ? 'text-low' : 'text-accent'}`}>
                  {daysToReady > 0 ? daysToReady : daysToReady === 0 ? 'วันนี้' : -daysToReady}
                  <span className="text-base font-medium text-muted">{daysToReady > 0 ? ' วันข้างหน้า' : daysToReady < 0 ? ' วันที่เลยกำหนด' : ''}</span>
                </span>
              )}
              {readyOn && <span className="text-[13px] text-muted">คาดว่าพร้อมเก็บ {formatThaiDate(plot.expected_ready_on)}</span>}
              <p className="m-0 mt-auto text-[13px] text-muted">เมื่อเก็บเกี่ยวแล้ว เปลี่ยนสถานะที่หน้าโต๊ะปลูกเพื่อบันทึกน้ำหนักผลผลิต</p>
            </>
          )}
        </Card>
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card className="rise-in flex flex-col gap-4 p-5" style={{ animationDelay: '90ms' }}>
          <CardTitle>บันทึกปุ๋ย/ยา</CardTitle>
          <form onSubmit={(event) => { event.preventDefault(); submitApplication(); }} className="flex flex-col gap-3.5">
            <div className="grid gap-3.5 md:grid-cols-2">
              <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
                <span aria-hidden="true">วันที่</span>
                <ThaiDateInput value={form.applied_date} onChange={(value) => setForm((current) => ({ ...current, applied_date: value }))} className="w-full text-sm" label="วันที่ให้ปุ๋ย/ยา" />
              </div>
              <Field label="ประเภท">
                <AutocompleteInput
                  value={form.category}
                  onChange={(value) => setForm((current) => ({ ...current, category: value }))}
                  placeholder="เช่น ปุ๋ย / ยา"
                  onSuggestionSelect={(suggestion) => setForm((current) => ({ ...current, category: suggestion.last_category || current.category }))}
                />
              </Field>
            </div>

            {form.items.map((item, index) => renderItemRow(item, index))}

            <button type="button" onClick={addItemRow} className={`${buttonClass.secondary} self-start`}>
              <Plus size={16} aria-hidden="true" />เพิ่มรายการผสม
            </button>

            <Field label="หมายเหตุ">
              <textarea
                value={form.note}
                onChange={(event) => setForm((current) => ({ ...current, note: event.target.value }))}
                rows="3"
                className={`${inputClass} w-full py-3`}
                placeholder="เช่น ใช้ตามสภาพแปลงหลังฝนตก"
              />
            </Field>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <span className="text-[13px] text-muted">
                {form.items.filter((item) => item.item_name && item.item_name.trim()).length} รายการในครั้งนี้
              </span>
              <button type="submit" disabled={isSaving} className={buttonClass.primary}>
                {isSaving ? 'กำลังบันทึก…' : 'บันทึกปุ๋ย/ยา'}
              </button>
            </div>
          </form>
        </Card>

        <div className="flex flex-col gap-4">
          <Card className="rise-in flex flex-col py-2" style={{ animationDelay: '135ms' }}>
            <CardTitle className="px-5 py-3">ประวัติปุ๋ย/ยา <span className="font-body text-sm font-normal text-muted">{totalApplications} ครั้ง</span></CardTitle>
            {!inputApplications.length && (
              <p className="m-0 border-t border-line px-5 py-8 text-center text-sm text-muted">ยังไม่มีบันทึกปุ๋ย/ยาในรอบนี้</p>
            )}
            {inputApplications.map((application) => {
              const isExpanded = !!expandedIds[application.id];
              const itemCount = application.items ? application.items.length : 0;
              const panelId = `application-${application.id}`;

              return (
                <div key={application.id} className="border-t border-line">
                  <div className="flex items-center gap-2 px-3 py-2">
                    <button
                      type="button"
                      onClick={() => toggleExpand(application.id)}
                      aria-expanded={isExpanded}
                      aria-controls={panelId}
                      className="flex min-h-11 min-w-0 flex-1 items-center gap-3 rounded-2xl px-2 text-left transition-colors hover:bg-track/50"
                    >
                      <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-tile bg-sand text-sand-ink"><FlaskConical size={18} aria-hidden="true" /></span>
                      <span className="min-w-0 flex-1">
                        <span className="flex flex-wrap items-center gap-x-2 text-sm font-semibold">
                          {formatThaiDate(application.applied_date)}
                          <span className="rounded-[10px] bg-sand px-2 py-0.5 text-xs font-semibold text-sand-ink">{application.category || 'ทั่วไป'}</span>
                        </span>
                        <span className="block text-[13px] text-muted">{itemCount} รายการผสม</span>
                      </span>
                      <ChevronDown size={18} aria-hidden="true" className={`shrink-0 text-muted transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                    </button>
                    {!application.is_masked && (
                      <button type="button" onClick={() => openEditModal(application)} aria-label={`แก้ไขบันทึกวันที่ ${formatThaiDate(application.applied_date)}`} title="แก้ไข" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-track hover:text-ink">
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" onClick={() => handleDeleteApplication(application.id)} aria-label={`ลบบันทึกวันที่ ${formatThaiDate(application.applied_date)}`} title="ลบ" className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-muted transition-colors hover:bg-rose-50 hover:text-low">
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>

                  <div id={panelId} className={`grid transition-[grid-template-rows] duration-300 ease-out ${isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                    <div className="overflow-hidden">
                      <div className="flex flex-col gap-2 px-5 pb-4">
                        {application.is_masked ? (
                          <span className="inline-flex items-center gap-1.5 self-start rounded-lg bg-track px-2 py-1 text-xs text-muted"><Lock size={12} aria-hidden="true" />หมายเหตุถูกปิดไว้สำหรับนักพัฒนา</span>
                        ) : application.note && (
                          <p className="m-0 text-[13px] text-muted">หมายเหตุ: {application.note}</p>
                        )}
                        <ul className="m-0 flex list-none flex-col p-0">
                          {(application.items || []).map((item) => (
                            <li key={item.id} className="flex items-baseline justify-between gap-3 border-t border-line/70 py-2 text-sm first:border-t-0">
                              <span className="min-w-0">{item.is_masked ? <MaskedText value={item.item_name} isMasked /> : item.item_name}</span>
                              <span className="shrink-0 font-display font-semibold">
                                {item.is_masked ? <MaskedText value={String(item.quantity)} isMasked /> : <>{formatQuantity(item.quantity)} <span className="font-body text-[13px] font-normal text-muted">{item.unit || ''}</span></>}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </Card>

          <Card className="rise-in flex flex-col gap-3 p-5" style={{ animationDelay: '180ms' }}>
            <CardTitle>ประวัติสถานะ</CardTitle>
            {statusLogs.length === 0 ? <p className="m-0 text-sm text-muted">ยังไม่มีประวัติสถานะ</p> : (
              <ol className="m-0 flex list-none flex-col gap-3 border-l-2 border-green-1 p-0 pl-4">
                {statusLogs.map((log) => (
                  <li key={log.id} className="relative">
                    <span aria-hidden="true" className="absolute top-1.5 -left-[23px] h-3 w-3 rounded-full border-2 border-surface bg-accent" />
                    <p className="m-0 text-sm font-semibold">
                      {log.from_status ? `${cropCycleStatusLabels[log.from_status] || log.from_status} → ` : ''}{cropCycleStatusLabels[log.to_status] || log.to_status}
                    </p>
                    <time className="text-[13px] text-muted">{formatThaiDateTime(log.changed_at)}</time>
                  </li>
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      <Modal
        isOpen={isEditModalOpen}
        title="แก้ไขบันทึกปุ๋ย/ยา"
        onClose={() => setIsEditModalOpen(false)}
        wide
      >
        <form onSubmit={(event) => { event.preventDefault(); submitEditApplication(); }} className="flex flex-col gap-3.5">
          {editError && <p role="alert" className="m-0 rounded-[14px] bg-rose-50 px-3 py-2 text-sm text-low">{editError}</p>}

          <div className="grid gap-3.5 sm:grid-cols-2">
            <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
              <span aria-hidden="true">วันที่</span>
              <ThaiDateInput value={editForm.applied_date} onChange={(value) => setEditForm((prev) => ({ ...prev, applied_date: value }))} className="w-full text-sm" label="วันที่ให้ปุ๋ย/ยา" />
            </div>
            <Field label="ประเภท">
              <AutocompleteInput
                value={editForm.category}
                onChange={(value) => setEditForm((prev) => ({ ...prev, category: value }))}
                placeholder="เช่น ปุ๋ย / ยา"
                onSuggestionSelect={(suggestion) => setEditForm((prev) => ({ ...prev, category: suggestion.last_category || prev.category }))}
              />
            </Field>
          </div>

          {editForm.items.map((item, idx) => (
            <div key={idx} className="grid gap-3 rounded-[18px] border border-line bg-track/35 p-3 sm:grid-cols-[1.6fr_0.8fr_0.9fr_auto]">
              <Field label="ชื่อปุ๋ย/ยา">
                <AutocompleteInput
                  value={item.item_name}
                  onChange={(val) => updateEditItem(idx, 'item_name', val)}
                  onSuggestionSelect={(suggestion) => {
                    updateEditItem(idx, 'item_name', suggestion.item_name);
                    if (suggestion.last_unit) updateEditItem(idx, 'unit', suggestion.last_unit);
                    if (suggestion.last_category) setEditForm((prev) => ({ ...prev, category: suggestion.last_category }));
                  }}
                />
              </Field>
              <Field label="ปริมาณ">
                <input type="number" min="0" step="0.1" inputMode="decimal" value={item.quantity} onChange={(e) => updateEditItem(idx, 'quantity', Number(e.target.value || 0))} className={`${inputClass} w-full`} />
              </Field>
              <Field label="หน่วย">
                <AutocompleteInput value={item.unit} onChange={(val) => updateEditItem(idx, 'unit', val)} onSuggestionSelect={(suggestion) => updateEditItem(idx, 'unit', suggestion.last_unit || item.unit)} />
              </Field>
              <div className="flex items-end">
                <button type="button" onClick={() => removeEditItemRow(idx)} disabled={editForm.items.length === 1} aria-label="ลบรายการนี้" className="inline-flex h-12 w-12 items-center justify-center rounded-full text-muted transition-colors hover:bg-rose-50 hover:text-low disabled:cursor-not-allowed disabled:opacity-40">
                  <Trash2 size={17} aria-hidden="true" />
                </button>
              </div>
              <div className="col-span-full">
                <StockSelect value={item.stock} products={stockItems} onChange={(value) => setEditForm((current) => ({ ...current, items: current.items.map((row, i) => (i === idx ? { ...row, ...stockFields(row, value) } : row)) }))} />
              </div>
            </div>
          ))}

          <button type="button" onClick={addEditItemRow} className={`${buttonClass.secondary} self-start`}>
            <Plus size={16} aria-hidden="true" />เพิ่มรายการ
          </button>

          <Field label="หมายเหตุ">
            <textarea value={editForm.note} onChange={(e) => setEditForm((prev) => ({ ...prev, note: e.target.value }))} rows="2" className={`${inputClass} w-full py-3`} />
          </Field>

          <div className="flex justify-end gap-2 border-t border-line pt-4">
            <button type="button" onClick={() => setIsEditModalOpen(false)} className={buttonClass.secondary}>ยกเลิก</button>
            <button type="submit" disabled={isSavingEdit} className={buttonClass.primary}>{isSavingEdit ? 'กำลังบันทึก…' : 'บันทึกการแก้ไข'}</button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

/** The /plots/:id page. */
function PlotDetail() {
  const { id } = useParams();
  return <CycleDetail cycleId={id} />;
}

export default PlotDetail;
