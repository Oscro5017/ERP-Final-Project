import { useEffect, useState } from 'react';
import { Copy, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { Field, PageHeader, buttonClass, inputClass } from './ui';
import Modal from './Modal';
import { api, getRole } from '../lib/api';
import { useDialog } from './DialogProvider';

function CustomerPanel() {
  const { confirm } = useDialog();
  const [customers, setCustomers] = useState([]);
  const [name, setName] = useState('');
  const [contact, setContact] = useState('');
  const [search, setSearch] = useState('');
  const [message, setMessage] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [editing, setEditing] = useState(null);
  const [editError, setEditError] = useState('');

  const role = getRole();
  const loadCustomers = async () => {
    try {
      setMessage('');
      const query = role === 'owner' && search.trim() ? `?q=${encodeURIComponent(search.trim())}` : '';
      setCustomers(await api(`/customers${query}`));
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadCustomers();
  }, [search]);

  const copyCiphertext = async (value) => {
    try {
      await navigator.clipboard.writeText(value);
      setMessage('คัดลอก ciphertext แล้ว');
    } catch {
      setMessage('คัดลอกไม่สำเร็จ กรุณาตรวจสิทธิ์ clipboard ของเบราว์เซอร์');
    }
  };

  const presentValue = (value, customer) => {
    if (!value) return '-';
    if (!customer.is_masked) return value;
    const shortened = value.length > 24 ? `${value.slice(0, 24)}…` : value;
    return (
      <span className="inline-flex max-w-full items-center gap-1.5 align-middle">
        <span className="max-w-[16rem] truncate font-mono text-xs text-muted" title={value}>{shortened}</span>
        <button type="button" onClick={() => copyCiphertext(value)} className={buttonClass.icon} title="คัดลอก ciphertext เต็ม" aria-label="คัดลอก ciphertext เต็ม">
          <Copy size={15} aria-hidden="true" />
        </button>
      </span>
    );
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (!name.trim()) return;

    setIsSaving(true);
    setMessage('');
    try {
      const customer = await api('/customers', {
        method: 'POST',
        body: JSON.stringify({ name: name.trim(), contact: contact.trim() }),
      });
      setCustomers((current) => [...current, customer]);
      setName('');
      setContact('');
      setMessage('เพิ่มข้อมูลลูกค้าแล้ว');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    if (!editing.name.trim()) return;
    setIsSaving(true);
    setEditError('');
    try {
      const updated = await api(`/customers/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ name: editing.name.trim(), contact: editing.contact.trim() }),
      });
      setCustomers((current) => current.map((item) => (item.id === updated.id ? { ...item, ...updated } : item)));
      setEditing(null);
      setMessage('บันทึกการแก้ไขลูกค้าแล้ว');
    } catch (error) {
      setEditError(error.message);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (customer) => {
    if (!await confirm('ลบข้อมูลลูกค้าที่เลือกใช่หรือไม่')) return;
    try {
      await api(`/customers/${customer.id}`, { method: 'DELETE' });
      setCustomers((current) => current.filter((item) => item.id !== customer.id));
      setMessage('ลบข้อมูลลูกค้าแล้ว');
    } catch (error) {
      setMessage(error.message);
    }
  };

  return (
    <div className="flex flex-col gap-5">
    <PageHeader title="ลูกค้า" description="รายชื่อลูกค้าและช่องทางติดต่อ" />
    <section className="rise-in flex flex-col gap-5 rounded-card border border-line bg-surface p-5 shadow-card">
      <form onSubmit={handleSubmit} className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
        <Field label="ชื่อลูกค้า">
          <input value={name} onChange={(event) => setName(event.target.value)} className={inputClass} required maxLength={160} />
        </Field>
        <Field label="ช่องทางติดต่อ">
          <input value={contact} onChange={(event) => setContact(event.target.value)} className={inputClass} placeholder="เบอร์โทร, LINE หรืออื่น ๆ" maxLength={160} />
        </Field>
        <button type="submit" disabled={isSaving} className={buttonClass.primary}>
          <Plus size={16} aria-hidden="true" />
          {isSaving ? 'กำลังบันทึก' : 'เพิ่มลูกค้า'}
        </button>
      </form>

      <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-5">
        <h2 className="m-0 font-display text-lg font-bold">
          รายชื่อลูกค้า <span className="font-body text-sm font-normal text-muted">{customers.length} รายการ</span>
        </h2>
        {role === 'owner' && (
          <label className={`${inputClass} flex w-full items-center gap-2 sm:w-72`}>
            <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="min-w-0 flex-1 bg-transparent outline-none" placeholder="ค้นหาชื่อลูกค้า" aria-label="ค้นหาชื่อลูกค้า" />
          </label>
        )}
      </div>

      {message && <p role="status" className="m-0 text-sm text-muted">{message}</p>}
      <div className="-mx-5 -mb-5 overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="text-[13px] text-muted">
            <tr>
              <th scope="col" className="border-t border-line px-5 py-2.5 font-medium">ชื่อลูกค้า</th>
              <th scope="col" className="border-t border-line px-4 py-2.5 font-medium">ติดต่อ</th>
              <th scope="col" className="border-t border-line px-5 py-2.5 text-right font-medium"><span className="sr-only">จัดการ</span></th>
            </tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan="3" className="px-5 py-8 text-center text-muted">กำลังโหลดข้อมูล...</td></tr>}
            {!isLoading && customers.length === 0 && <tr><td colSpan="3" className="px-5 py-8 text-center text-muted">ยังไม่มีลูกค้า เพิ่มชื่อลูกค้ารายแรกจากช่องด้านบน</td></tr>}
            {customers.map((customer) => (
              <tr key={customer.id} data-focus={`customers-${customer.id}`} className="border-t border-line transition-colors hover:bg-track/40">
                <td className="px-5 py-2.5 font-semibold">{presentValue(customer.name, customer)}</td>
                <td className="px-4 py-2.5 text-muted">{presentValue(customer.contact, customer)}</td>
                <td className="px-5 py-2.5">
                  <div className="flex items-center justify-end gap-1">
                    {!customer.is_masked && (
                      <button type="button" onClick={() => { setEditError(''); setEditing({ id: customer.id, name: customer.name || '', contact: customer.contact || '' }); }} className={buttonClass.icon} title="แก้ไข" aria-label={`แก้ไขลูกค้า ${customer.name}`}>
                        <Pencil size={16} aria-hidden="true" />
                      </button>
                    )}
                    <button type="button" onClick={() => handleDelete(customer)} className={`${buttonClass.icon} hover:bg-low/10 hover:text-low`} title="ลบ" aria-label={customer.is_masked ? 'ลบลูกค้า' : `ลบลูกค้า ${customer.name}`}>
                      <Trash2 size={16} aria-hidden="true" />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>

    <Modal isOpen={Boolean(editing)} title="แก้ไขลูกค้า" onClose={() => !isSaving && setEditing(null)}>
      {editing && (
        <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
          {editError && <p role="alert" className="m-0 rounded-[18px] bg-rose-100 px-4 py-3 text-sm text-low">{editError}</p>}
          <Field label="ชื่อลูกค้า">
            <input value={editing.name} onChange={(event) => setEditing({ ...editing, name: event.target.value })} className={inputClass} required maxLength={160} />
          </Field>
          <Field label="ช่องทางติดต่อ">
            <input value={editing.contact} onChange={(event) => setEditing({ ...editing, contact: event.target.value })} className={inputClass} maxLength={160} />
          </Field>
          <div className="flex justify-end gap-2.5 pt-1">
            <button type="button" onClick={() => setEditing(null)} disabled={isSaving} className={buttonClass.secondary}>ยกเลิก</button>
            <button type="submit" disabled={isSaving} className={buttonClass.primary}>{isSaving ? 'กำลังบันทึก' : 'บันทึกการแก้ไข'}</button>
          </div>
        </form>
      )}
    </Modal>
    </div>
  );
}

export default CustomerPanel;