import { useEffect, useState } from 'react';
import { api, changePassword, logoutEverywhere } from '../lib/api';
import { Card, Field, buttonClass, inputClass } from './ui';

const MIN_LENGTH = 10;
const roleLabel = { owner: 'เจ้าของฟาร์ม', developer: 'ผู้พัฒนา' };

function formatDate(value) {
  if (!value) return 'ยังไม่เคยเปลี่ยน (ใช้รหัสแรกอยู่)';
  return new Date(value).toLocaleString('th-TH', { dateStyle: 'medium', timeStyle: 'short' });
}

/** Your own account: who you are logged in as, change password, log out on every device. */
function AccountCard({ onMessage }) {
  const [account, setAccount] = useState(null);
  const [form, setForm] = useState({ current: '', next: '', repeat: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api('/auth/me').then(setAccount).catch(() => setAccount(null));
  }, []);

  const update = (key) => (event) => setForm((old) => ({ ...old, [key]: event.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setError('');
    if (form.next.length < MIN_LENGTH) return setError(`รหัสผ่านใหม่ต้องยาวอย่างน้อย ${MIN_LENGTH} ตัวอักษร`);
    if (form.next !== form.repeat) return setError('รหัสผ่านใหม่สองช่องไม่ตรงกัน');
    setBusy(true);
    try {
      await changePassword(form.current, form.next);
      setForm({ current: '', next: '', repeat: '' });
      setAccount(await api('/auth/me'));
      onMessage('เปลี่ยนรหัสผ่านแล้ว เครื่องอื่นที่ล็อกอินค้างไว้จะต้องล็อกอินใหม่');
    } catch (failure) {
      setError(failure.message);
    } finally {
      setBusy(false);
    }
  };

  const endAll = async () => {
    if (!window.confirm('ออกจากระบบทุกเครื่อง รวมถึงเครื่องนี้ด้วย?')) return;
    try {
      await logoutEverywhere();
    } catch (failure) {
      onMessage(failure.message);
    }
  };

  return (
    <Card className="rise-in py-2">
      <h2 className="m-0 px-5 py-3 font-display text-lg font-bold">บัญชีของฉัน</h2>
      {account && (
        <p className="m-0 border-t border-line px-5 py-4 text-sm text-muted">
          ล็อกอินเป็น <strong className="text-ink">{account.username}</strong> ({roleLabel[account.role] || account.role})
          {' · '}เปลี่ยนรหัสผ่านล่าสุด: {formatDate(account.password_changed_at)}
        </p>
      )}
      <form onSubmit={submit} className="grid gap-4 border-t border-line px-5 py-4 lg:grid-cols-3" noValidate>
        <Field label="รหัสผ่านปัจจุบัน">
          <input type="password" autoComplete="current-password" required value={form.current} onChange={update('current')} className={inputClass} />
        </Field>
        <Field label="รหัสผ่านใหม่" hint={`อย่างน้อย ${MIN_LENGTH} ตัวอักษร ใช้เป็นประโยคยาวๆ ก็ได้`}>
          <input type="password" autoComplete="new-password" required minLength={MIN_LENGTH} value={form.next} onChange={update('next')} className={inputClass} />
        </Field>
        <Field label="พิมพ์รหัสผ่านใหม่อีกครั้ง">
          <input type="password" autoComplete="new-password" required value={form.repeat} onChange={update('repeat')} className={inputClass} />
        </Field>
        {error && <p role="alert" className="m-0 rounded-[18px] bg-rose-100 px-4 py-3 text-sm text-low lg:col-span-3">{error}</p>}
        <div className="flex flex-wrap gap-3 lg:col-span-3">
          <button type="submit" disabled={busy || !form.current || !form.next} className={buttonClass.primary}>
            {busy ? 'กำลังบันทึก…' : 'เปลี่ยนรหัสผ่าน'}
          </button>
          <button type="button" onClick={endAll} className={buttonClass.secondary}>
            ออกจากระบบทุกเครื่อง
          </button>
        </div>
      </form>
      <p className="m-0 border-t border-line px-5 py-3 text-xs text-muted">
        เปลี่ยนมือถือหรือคอมเครื่องใหม่ ใช้ชื่อผู้ใช้กับรหัสผ่านเดิมล็อกอินได้เลย ถ้าลืมรหัสผ่าน ให้คนที่ดูแลเครื่อง Pi รีเซ็ตให้
      </p>
    </Card>
  );
}

export default AccountCard;
