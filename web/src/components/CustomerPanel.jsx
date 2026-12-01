import { useEffect, useState } from 'react';
import { Copy, Plus, Trash2, Users } from 'lucide-react';
import { PageHeader } from './ui';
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
        <span className="max-w-[16rem] truncate font-mono text-xs text-slate-400" title={value}>{shortened}</span>
        <button type="button" onClick={() => copyCiphertext(value)} className="text-slate-400 hover:bg-slate-100 hover:text-slate-700 rounded-full inline-flex h-11 w-11 items-center justify-center" title="คัดลอก ciphertext เต็ม" aria-label="คัดลอก ciphertext เต็ม">
          <Copy size={13} />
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
    <section className="rise-in rounded-card border border-line bg-surface p-5 shadow-card">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="m-0 inline-flex items-center gap-2 font-display text-lg font-bold">
          <Users size={19} className="text-accent" aria-hidden="true" />รายชื่อลูกค้า
        </h2>
        <span className="rounded-[10px] bg-green-1 px-2.5 py-0.5 text-xs font-semibold">{customers.length} รายการ</span>
      </div>

      <form onSubmit={handleSubmit} className="mb-5 grid gap-3 md:grid-cols-[1fr_1fr_auto]">
        <input value={name} onChange={(event) => setName(event.target.value)} className="border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink" placeholder="ชื่อลูกค้า" required />
        <input value={contact} onChange={(event) => setContact(event.target.value)} className="border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink" placeholder="เบอร์ติดต่อ / ช่องทางติดต่อ" />
        <button disabled={isSaving} className="inline-flex items-center justify-center gap-2 px-5 text-sm font-semibold transition disabled:opacity-60 rounded-full min-h-11 bg-primary text-on-primary shadow-raised hover:brightness-110">
          <Plus size={16} />
          {isSaving ? 'กำลังบันทึก' : 'เพิ่มลูกค้า'}
        </button>
      </form>

      {role === 'owner' && <input value={search} onChange={(event) => setSearch(event.target.value)} className="mb-4 w-full border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink" placeholder="ค้นหาชื่อลูกค้า" aria-label="ค้นหาชื่อลูกค้า" />}

      {message && <p className="mb-3 text-sm text-slate-500">{message}</p>}
      <div className="overflow-x-auto">
        <table className="min-w-full text-left text-sm">
          <thead className="border-b border-line text-slate-500">
            <tr><th className="px-3 py-2 font-semibold">ชื่อลูกค้า</th><th className="px-3 py-2 font-semibold">ติดต่อ</th><th className="px-3 py-2 font-semibold"></th></tr>
          </thead>
          <tbody>
            {isLoading && <tr><td colSpan="3" className="px-3 py-5 text-center text-slate-500">กำลังโหลดข้อมูล...</td></tr>}
            {!isLoading && customers.length === 0 && <tr><td colSpan="3" className="px-3 py-5 text-center text-slate-500">ยังไม่มีข้อมูลลูกค้า</td></tr>}
            {customers.map((customer) => <tr key={customer.id} className="border-b border-slate-50 last:border-0"><td className="px-3 py-3 font-medium text-slate-700">{presentValue(customer.name, customer)}</td><td className="px-3 py-3 text-slate-500">{presentValue(customer.contact, customer)}</td><td className="px-3 py-3 text-right"><button onClick={() => handleDelete(customer)} className="text-rose-500 hover:bg-rose-50 rounded-full inline-flex h-11 w-11 items-center justify-center" title="ลบลูกค้า" aria-label="ลบลูกค้า"><Trash2 size={15} /></button></td></tr>)}
          </tbody>
        </table>
      </div>
    </section>
    </div>
  );
}

export default CustomerPanel;