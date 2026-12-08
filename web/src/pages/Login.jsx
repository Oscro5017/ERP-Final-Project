import { useState } from 'react';
import { LockKeyhole, UserRound } from 'lucide-react';
import { login } from '../lib/api';
import { buttonClass, inputClass } from '../components/ui';

function Login({ onLogin, initialError = '' }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState(initialError);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleSubmit = async (event) => {
    event.preventDefault();
    setError('');
    setIsSubmitting(true);
    try {
      const data = await login(username, password);
      onLogin(data);
    } catch (loginError) {
      setError(loginError.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-8">
      <section className="rise-in w-full max-w-md rounded-hero border border-line bg-surface p-7 shadow-card sm:p-9">
        <div className="mb-8 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-primary font-display text-xl font-bold text-on-primary" aria-hidden="true">บ</span>
          <div>
            <p className="m-0 font-display text-lg font-bold">บ้านผักสดฟาร์ม</p>
            <p className="m-0 text-sm text-muted">ระบบจัดการฟาร์ม</p>
          </div>
        </div>
        <h1 className="m-0 font-display text-[30px] font-bold tracking-[-0.4px]">เข้าสู่ระบบ</h1>
        <p className="mt-1 mb-0 text-sm text-muted">จัดการข้อมูลฟาร์มของคุณในที่เดียว</p>
        <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            ชื่อผู้ใช้
            <span className={`${inputClass} flex items-center gap-2 focus-within:border-accent`}>
              <UserRound size={17} className="shrink-0 text-muted" aria-hidden="true" />
              <input value={username} onChange={(event) => setUsername(event.target.value)} className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none" autoComplete="username" required />
            </span>
          </label>
          <label className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            รหัสผ่าน
            <span className={`${inputClass} flex items-center gap-2 focus-within:border-accent`}>
              <LockKeyhole size={17} className="shrink-0 text-muted" aria-hidden="true" />
              <input value={password} onChange={(event) => setPassword(event.target.value)} className="min-w-0 flex-1 bg-transparent text-[15px] text-ink outline-none" type="password" autoComplete="current-password" required />
            </span>
          </label>
          {error && <p role="alert" className="m-0 rounded-[14px] bg-rose-50 px-3 py-2 text-sm text-low">{error}</p>}
          <button disabled={isSubmitting} className={`${buttonClass.primary} mt-1 min-h-12 w-full text-[15px]`}>
            {isSubmitting ? 'กำลังเข้าสู่ระบบ…' : 'เข้าสู่ระบบ'}
          </button>
        </form>
      </section>
    </main>
  );
}

export default Login;
