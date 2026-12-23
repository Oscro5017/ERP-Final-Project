import { useCallback, useEffect, useState } from 'react';
import { ClipboardList, Pencil, Plus, Sprout, Trash2, Truck } from 'lucide-react';
import { useAutomation } from '../../components/AutomationPrompt';
import Modal from '../../components/Modal';
import PlantingPrompt from '../../components/PlantingPrompt';
import SearchSelect from '../../components/SearchSelect';
import StockDocumentForm from '../../components/StockDocumentForm';
import ThaiDateInput from '../../components/ThaiDateInput';
import { api, getRole } from '../../lib/api';
import { fetchAll } from '../../lib/lookups';
import { formatThaiDate } from '../../utils/dateUtils';
import { CATEGORY_LABELS, itemName, partnerName } from '../../utils/itemCategories';
import { formatNumber } from '../../utils/format';
import { MASKED_NUMBER, MASKED_TEXT } from '../../utils/masking';
import { useDialog } from '../../components/DialogProvider';
import { ChipGroup, PageHeader, buttonClass } from '../../components/ui';

const PAGE_LIMIT = 20;
const inputClass = 'w-full border text-sm min-h-12 rounded-input border-line px-4 shadow-sunken outline-none focus:border-accent bg-surface text-ink';
const emptyLine = () => ({ product_id: '', quantity: '', unit: '', delivery_date: '', unit_price: '' });
const emptyForm = () => ({ customer_id: '', safety_days: '0', delivery_location: '', note: '', auto_planting: true, lines: [emptyLine()] });

const plantingLabels = {
  unmapped: ['ยังไม่ผูกพันธุ์ผัก', 'bg-warn text-warn-ink'],
  not_required: ['ไม่ต้องปลูก', 'bg-track text-muted'],
  waiting: ['รอเพาะ', 'bg-green-1 text-ink'],
  late: ['เลยกำหนดเพาะ', 'bg-rose-100 text-low'],
  ready: ['รอสร้างรอบปลูก', 'bg-warn text-warn-ink'],
  planted: ['สร้างรอบปลูกแล้ว', 'bg-green-1 text-accent'],
  covered: ['ของพอ ไม่ต้องปลูก', 'bg-green-1 text-accent'],
  manual: ['วางแผนเอง', 'bg-track text-muted'],
  delivered: ['ส่งครบแล้ว', 'bg-track text-muted'],
};
const statusLabels = { open: 'เปิดอยู่', delivered: 'ส่งแล้ว', cancelled: 'ยกเลิก', closed: 'ปิด (ส่งไม่ครบ)' };

function Orders() {
  const { confirm } = useDialog();
  const isOwner = getRole() === 'owner';
  const [orders, setOrders] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [filter, setFilter] = useState('open');
  const [customers, setCustomers] = useState([]);
  const [products, setProducts] = useState([]);
  const [cropTypes, setCropTypes] = useState([]);
  const [form, setForm] = useState(emptyForm);
  const [editingId, setEditingId] = useState(null);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [message, setMessage] = useState('');
  const [formError, setFormError] = useState('');
  const [plantingLineId, setPlantingLineId] = useState(null);
  const [deliveryOrderId, setDeliveryOrderId] = useState(null);
  const [showAllItems, setShowAllItems] = useState(false);
  const { ask } = useAutomation();

  const loadOrders = useCallback(async () => {
    setIsLoading(true);
    try {
      const params = new URLSearchParams({ limit: PAGE_LIMIT, offset });
      if (filter !== 'all') params.set('status', filter);
      const data = await api(`/sales-orders?${params}`);
      setOrders(data.items);
      setTotal(data.total);
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsLoading(false);
    }
  }, [filter, offset]);

  useEffect(() => { loadOrders(); }, [loadOrders]);

  useEffect(() => {
    Promise.all([api('/customers'), fetchAll('/products'), api('/crop-types')])
      .then(([customerData, productData, cropData]) => {
        setCustomers(customerData?.items || customerData);
        setProducts(productData.filter((product) => product.is_active !== false));
        setCropTypes(cropData);
      })
      .catch((error) => setMessage(error.message));
  }, []);

  const setLine = (index, changes) => setForm((current) => ({
    ...current,
    lines: current.lines.map((line, i) => (i === index ? { ...line, ...changes } : line)),
  }));

  const pickProduct = (index, productId) => {
    const product = products.find((item) => String(item.id) === productId);
    setLine(index, { product_id: productId, unit: product?.unit || '' });
  };

  const openCreate = () => {
    setEditingId(null);
    setForm(emptyForm());
    setFormError('');
    setIsFormOpen(true);
  };

  const openEdit = (order) => {
    setEditingId(order.id);
    setForm({
      customer_id: String(order.customer_id),
      safety_days: String(order.safety_days),
      delivery_location: order.delivery_location || '',
      note: order.note || '',
      auto_planting: order.auto_planting,
      lines: order.lines.map((line) => ({
        id: line.id, product_id: String(line.product_id), quantity: String(line.quantity), unit: line.unit, delivery_date: line.delivery_date,
        unit_price: line.unit_price ?? '',
      })),
    });
    setFormError('');
    setIsFormOpen(true);
  };

  const save = async (event) => {
    event.preventDefault();
    if (!form.customer_id) return setFormError('กรุณาเลือกลูกค้า');
    const incomplete = form.lines.findIndex((line) => !line.product_id || !line.delivery_date);
    if (incomplete >= 0) return setFormError(`รายการที่ ${incomplete + 1}: กรุณาเลือกสินค้าและวันส่ง`);
    let autoPlanting = form.auto_planting;
    const canPlant = form.lines.some((line) => products.find((product) => String(product.id) === line.product_id)?.category === 'vegetable');
    if (!editingId && canPlant) {
      const mode = await ask('order_planting', `ออเดอร์มี ${form.lines.length} รายการ`);
      if (!mode) return undefined;
      autoPlanting = mode === 'auto';
    }
    setIsSaving(true);
    setFormError('');
    const payload = {
      customer_id: Number(form.customer_id),
      safety_days: Number(form.safety_days || 0),
      delivery_location: form.delivery_location.trim() || null,
      note: form.note.trim() || null,
      auto_planting: autoPlanting,
      lines: form.lines.map((line) => ({
        ...(line.id ? { id: line.id } : {}),
        product_id: Number(line.product_id), quantity: line.quantity, unit: line.unit || null, delivery_date: line.delivery_date,
        unit_price: line.unit_price === '' ? null : line.unit_price,
      })),
    };
    try {
      await api(editingId ? `/sales-orders/${editingId}` : '/sales-orders', {
        method: editingId ? 'PATCH' : 'POST', body: JSON.stringify(payload),
      });
      setIsFormOpen(false);
      setMessage(autoPlanting ? 'บันทึกออเดอร์และวางแผนเพาะแล้ว' : 'บันทึกออเดอร์แล้ว ไม่ได้สร้างกิจกรรมเพาะ');
      await loadOrders();
    } catch (error) {
      setFormError(error.message);
    } finally {
      setIsSaving(false);
    }
    return undefined;
  };

  const addCustomer = async (name) => {
    try {
      const created = await api('/customers', { method: 'POST', body: JSON.stringify({ name }) });
      setCustomers((current) => [...current, created]);
      setForm((current) => ({ ...current, customer_id: String(created.id) }));
    } catch (error) {
      setFormError(error.message);
    }
  };

  const closeOrder = async (order, status) => {
    const question = status === 'delivered' ? 'ปิดออเดอร์โดยไม่ตัดสต็อก' : 'ยกเลิกออเดอร์';
    if (!await confirm(`${question} ${order.order_no}? กิจกรรมเพาะที่ยังค้างจะถูกลบ และเปิดกลับไม่ได้`)) return;
    try {
      await api(`/sales-orders/${order.id}/close`, { method: 'POST', body: JSON.stringify({ status }) });
      setMessage(`${question}แล้ว`);
      await loadOrders();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const mapCrop = async (cropTypeId, productId) => {
    if (!cropTypeId) return;
    try {
      await api(`/crop-types/${cropTypeId}/product-mapping`, { method: 'PATCH', body: JSON.stringify({ product_id: productId }) });
      setCropTypes(await api('/crop-types'));
      setMessage('ผูกพันธุ์ผักและคำนวณวันเพาะแล้ว');
      await loadOrders();
    } catch (error) {
      setMessage(error.message);
    }
  };

  const unmappedCrops = cropTypes.filter((crop) => !crop.product_id);

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="ออเดอร์ลูกค้า" description="บันทึกสินค้า ปริมาณ และวันส่ง ระบบคำนวณวันเพาะช้าที่สุดให้">
        <button type="button" onClick={openCreate} className={buttonClass.primary}><Plus size={16} aria-hidden="true" /> เพิ่มออเดอร์</button>
      </PageHeader>

      {message && <p role="status" className="m-0 rounded-[18px] border border-line bg-surface px-4 py-3 text-sm text-muted">{message}</p>}

      <ChipGroup label="กรองสถานะออเดอร์" value={filter} onChange={(value) => { setOffset(0); setFilter(value); }} options={[['open', 'เปิดอยู่'], ['delivered', 'ส่งแล้ว'], ['cancelled', 'ยกเลิก'], ['closed', 'ปิด (ส่งไม่ครบ)'], ['all', 'ทั้งหมด']]} />

      {isLoading ? <p className="p-8 text-center text-sm text-muted">กำลังโหลดออเดอร์…</p> : orders.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line p-10 text-center text-sm text-muted"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-green-1 text-accent"><ClipboardList size={22} aria-hidden="true" /></span>ไม่มีออเดอร์ในรายการนี้</div>
      ) : orders.map((order) => (
        <article key={order.id} data-focus={`sales_orders-${order.id}`} className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <div className="flex flex-col gap-3 border-b border-line p-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <h2 className="font-display text-lg font-bold">{order.order_no} · {order.is_masked ? MASKED_TEXT : order.customer_name}</h2>
              <p className="m-0 text-[13px] text-muted">
                สั่ง {formatThaiDate(order.order_date)} · {statusLabels[order.status]}
                {order.safety_days > 0 && ` · เผื่อ ${order.safety_days} วัน`}
                {order.delivery_location && !order.is_masked && ` · ส่งที่ ${order.delivery_location}`}
              </p>
              {order.note && !order.is_masked && <p className="m-0 mt-1 text-[13px] text-muted">{order.note}</p>}
              {order.decrypt_failed && <p className="m-0 mt-1 text-[13px] text-low">ถอดรหัสข้อมูลบางส่วนไม่สำเร็จ</p>}
            </div>
            {order.status === 'open' && (
              <div className="flex flex-wrap items-center gap-2">
                <button type="button" onClick={() => setDeliveryOrderId(order.id)} className={buttonClass.compactPrimary}><Truck size={15} aria-hidden="true" /> ส่งของ</button>
                {isOwner && <button type="button" onClick={() => openEdit(order)} className={buttonClass.compact}><Pencil size={14} aria-hidden="true" /> แก้ไข</button>}
                <button type="button" onClick={() => closeOrder(order, 'delivered')} className={buttonClass.compact}>ปิดออเดอร์</button>
                <button type="button" onClick={() => closeOrder(order, 'cancelled')} className={buttonClass.compactDanger}>ยกเลิก</button>
              </div>
            )}
          </div>
          <div className="overflow-x-auto">
            <table className="min-w-full text-left text-sm">
              <thead className="text-[13px] text-muted">
                <tr>{['สินค้า', 'ปริมาณ', 'ราคา', 'วันส่ง', 'มีของ', 'ต้องปลูก', 'เพาะช้าที่สุด', 'โต๊ะโดยประมาณ', 'การปลูก'].map((head) => <th key={head} className="whitespace-nowrap px-4 py-2 font-semibold">{head}</th>)}</tr>
              </thead>
              <tbody>
                {order.lines.map((line) => {
                  const [label, color] = plantingLabels[line.planting_status];
                  return (
                    <tr key={line.id} className="border-t border-line">
                      <td className="whitespace-nowrap px-4 py-3 font-medium">{order.is_masked ? (line.crop_name || 'สินค้า (ปิดบัง)') : line.product_name}</td>
                      <td className="whitespace-nowrap px-4 py-3">{line.quantity} {line.unit}{line.delivered_quantity > 0 && <span className="block text-xs text-muted">ส่งแล้ว {line.delivered_quantity}</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3">{!line.has_price ? '-' : order.is_masked ? MASKED_NUMBER : `${formatNumber(line.unit_price)}/${line.unit}`}</td>
                      <td className="whitespace-nowrap px-4 py-3">{formatThaiDate(line.delivery_date)}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs">คลัง {line.from_stock}<span className="block">กำลังปลูก {line.from_growing}</span></td>
                      <td className="whitespace-nowrap px-4 py-3">{line.crop_name ? line.to_plant : '-'}</td>
                      <td className="whitespace-nowrap px-4 py-3">{line.latest_sow_date ? formatThaiDate(line.latest_sow_date) : '-'}</td>
                      <td className="px-4 py-3">{line.tables_needed ?? '-'}</td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`whitespace-nowrap rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${color}`}>{label}</span>
                          {order.status === 'open' && line.planting_ready && line.to_plant > 0 && (
                            <button type="button" onClick={() => setPlantingLineId(line.id)} className={buttonClass.compact}><Sprout size={14} aria-hidden="true" /> สร้างรอบปลูก</button>
                          )}
                          {order.status === 'open' && line.planting_status === 'unmapped' && (
                            <select value="" aria-label="เลือกพันธุ์ผัก" onChange={(event) => mapCrop(event.target.value, line.product_id)} className="min-h-10 rounded-input border border-line bg-surface px-3 text-[13px] text-ink shadow-sunken outline-none focus:border-accent">
                              <option value="">เลือกพันธุ์ผัก</option>
                              {unmappedCrops.map((crop) => <option key={crop.id} value={crop.id}>{crop.name}</option>)}
                            </select>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      ))}

      {total > PAGE_LIMIT && (
        <div className="flex items-center justify-between text-sm text-muted">
          <span>ทั้งหมด {total} ออเดอร์</span>
          <div className="flex gap-2">
            <button type="button" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - PAGE_LIMIT))} className={buttonClass.secondary}>ก่อนหน้า</button>
            <button type="button" disabled={offset + PAGE_LIMIT >= total} onClick={() => setOffset(offset + PAGE_LIMIT)} className={buttonClass.secondary}>ถัดไป</button>
          </div>
        </div>
      )}

      <Modal isOpen={isFormOpen} title={editingId ? 'แก้ไขออเดอร์' : 'เพิ่มออเดอร์'} onClose={() => !isSaving && setIsFormOpen(false)}>
        <form onSubmit={save} className="max-h-[70vh] space-y-4 overflow-y-auto text-sm">
          <SearchSelect label="ลูกค้า" value={form.customer_id} onChange={(value) => setForm({ ...form, customer_id: value })} placeholder="พิมพ์ชื่อหรือเลือก" options={customers.map((customer) => ({ value: customer.id, label: partnerName(customer, 'ลูกค้า') }))} onCreate={addCustomer} createLabel="เพิ่มลูกค้า" />
          {form.lines.map((line, index) => (
            <fieldset key={line.id || `new-${index}`} className="space-y-2 rounded-input border border-line p-3">
              <div className="flex items-center justify-between">
                <span className="font-medium">รายการที่ {index + 1}</span>
                {form.lines.length > 1 && <button type="button" aria-label={`ลบรายการที่ ${index + 1}`} onClick={() => setForm({ ...form, lines: form.lines.filter((_, i) => i !== index) })} className={buttonClass.icon}><Trash2 size={16} aria-hidden="true" /></button>}
              </div>
              <SearchSelect
                label="สินค้า"
                value={line.product_id}
                onChange={(value) => pickProduct(index, value)}
                placeholder="พิมพ์ชื่อหรือเลือก"
                options={products
                  .filter((product) => showAllItems || product.category === 'vegetable' || String(product.id) === line.product_id)
                  .map((product) => ({ value: product.id, label: itemName(product), hint: CATEGORY_LABELS[product.category] }))}
              />
              <div className="grid grid-cols-2 gap-2">
                <div className="flex items-center gap-2">
                  <input required type="number" min="0.001" step="0.001" aria-label="ปริมาณ" placeholder="ปริมาณ" value={line.quantity} onChange={(event) => setLine(index, { quantity: event.target.value })} className={inputClass} />
                  <span className="whitespace-nowrap text-muted">{line.unit}</span>
                </div>
                <input type="number" min="0" step="0.01" aria-label="ราคาต่อหน่วย" placeholder={`ราคาต่อ ${line.unit || 'หน่วย'} (ไม่บังคับ)`} value={line.unit_price} onChange={(event) => setLine(index, { unit_price: event.target.value })} className={inputClass} />
                <div className="col-span-2"><ThaiDateInput value={line.delivery_date} onChange={(value) => setLine(index, { delivery_date: value })} required label="วันส่ง" /></div>
              </div>
            </fieldset>
          ))}
          <button type="button" onClick={() => setForm({ ...form, lines: [...form.lines, emptyLine()] })} className={buttonClass.compact}><Plus size={15} aria-hidden="true" /> เพิ่มรายการ</button>
          <label className="flex min-h-11 items-center gap-2.5 text-[13px] text-muted"><input type="checkbox" checked={showAllItems} onChange={(event) => setShowAllItems(event.target.checked)} /> แสดงของทุกประเภท</label>
          {editingId && <label className="flex min-h-11 items-center gap-2.5"><input type="checkbox" checked={form.auto_planting} onChange={(event) => setForm({ ...form, auto_planting: event.target.checked })} /> ให้ระบบสร้างกิจกรรมเพาะ</label>}
          <label className="block">เผื่อเวลาก่อนวันส่ง (วัน)
            <input type="number" min="0" max="60" value={form.safety_days} onChange={(event) => setForm({ ...form, safety_days: event.target.value })} className={inputClass} />
          </label>
          <label className="block">สถานที่ส่ง
            <input maxLength={500} value={form.delivery_location} onChange={(event) => setForm({ ...form, delivery_location: event.target.value })} className={inputClass} />
          </label>
          <label className="block">หมายเหตุ
            <input maxLength={1000} value={form.note} onChange={(event) => setForm({ ...form, note: event.target.value })} className={inputClass} />
          </label>
          {formError && <p role="alert" className="m-0 rounded-input bg-rose-100 p-3 text-low">{formError}</p>}
          <button disabled={isSaving} className={`${buttonClass.primary} w-full`}>{isSaving ? 'กำลังบันทึก…' : 'บันทึกออเดอร์'}</button>
        </form>
      </Modal>

      <StockDocumentForm
        docType={deliveryOrderId ? 'outbound' : null}
        initialOrderId={deliveryOrderId}
        onClose={() => setDeliveryOrderId(null)}
        onSaved={(text) => { setDeliveryOrderId(null); setMessage(text); loadOrders(); }}
      />

      <PlantingPrompt
        lineId={plantingLineId}
        onClose={() => setPlantingLineId(null)}
        onCreated={(count) => { setPlantingLineId(null); setMessage(`สร้างรอบปลูก ${count} รอบแล้ว`); loadOrders(); }}
      />
    </div>
  );
}

export default Orders;
