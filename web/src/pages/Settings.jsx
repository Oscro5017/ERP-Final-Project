import { useEffect, useState } from 'react';
import AccountCard from '../components/AccountCard';
import { useAutomation } from '../components/AutomationPrompt';
import { Card, PageHeader } from '../components/ui';
import { AUTOMATIONS } from '../utils/automation';

const modes = [['', 'ถามทุกครั้ง'], ['auto', 'ให้ระบบจัดการ'], ['manual', 'จัดการเอง']];

function Settings() {
  const { preferences, save } = useAutomation();
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!message) return undefined;
    const timer = setTimeout(() => setMessage(''), 3000);
    return () => clearTimeout(timer);
  }, [message]);

  const change = async (key, mode) => {
    try {
      await save(key, mode);
      setMessage('บันทึกการตั้งค่าแล้ว');
    } catch (error) {
      setMessage(error.message);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="ตั้งค่า" description="เลือกว่าเรื่องไหนให้ระบบจัดการ เรื่องไหนจัดการเอง และจัดการรหัสผ่านของบัญชีคุณ" />
      <Card className="rise-in py-2">
        <h2 className="m-0 px-5 py-3 font-display text-lg font-bold">การทำงานอัตโนมัติ</h2>
        {Object.entries(AUTOMATIONS).map(([key, info]) => (
          <div key={key} className="flex flex-col gap-3 border-t border-line px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="text-sm">
              <h3 className="m-0 font-display text-base font-bold">{info.title}</h3>
              <p className="m-0 text-muted">ระบบจัดการ: {info.auto}</p>
              <p className="m-0 text-muted">จัดการเอง: {info.manual}</p>
            </div>
            <div role="group" aria-label={info.title} className="inline-flex shrink-0 gap-1 self-start rounded-full bg-track p-1 shadow-sunken lg:self-center">
              {modes.map(([mode, label]) => {
                const isChosen = (preferences[key] || '') === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    aria-pressed={isChosen}
                    onClick={() => change(key, mode)}
                    className={`min-h-10 rounded-full px-4 text-sm transition-colors duration-200 ${isChosen ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'text-muted hover:text-ink'}`}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>
        ))}
      </Card>
      <AccountCard onMessage={setMessage} />
      {message && (
        <p role="status" className="rise-in fixed right-6 bottom-6 z-[60] m-0 rounded-[18px] bg-insight px-4 py-3 text-sm font-medium text-insight-ink shadow-card">{message}</p>
      )}
    </div>
  );
}

export default Settings;
