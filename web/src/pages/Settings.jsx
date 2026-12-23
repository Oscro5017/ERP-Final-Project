import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import AccountCard from '../components/AccountCard';
import { useAutomation } from '../components/AutomationPrompt';
import { Card, PageHeader } from '../components/ui';
import { AUTOMATIONS } from '../utils/automation';
import { useThemeMode } from '../lib/theme';
import { DisplayPanel } from '../components/DisplayPicker';
import TableSettings from './TableSettings';

const modes = [['', 'ถามทุกครั้ง'], ['auto', 'ให้ระบบจัดการ'], ['manual', 'จัดการเอง']];

const themeModes = [
  ['system', 'ตามเครื่อง', Monitor],
  ['light', 'สว่าง', Sun],
  ['dark', 'มืด', Moon],
];

/** Light / dark / follow the device. Kept on this device only (localStorage), not in the account. */
function ThemeSetting() {
  const [themeMode, setThemeMode] = useThemeMode();
  return (
    <Card className="rise-in flex flex-col gap-3 px-5 py-4 lg:flex-row lg:items-center lg:justify-between">
      <div className="text-sm">
        <h2 className="m-0 font-display text-lg font-bold">ธีมสี</h2>
        <p className="m-0 text-muted">เลือกโหมดสว่างหรือมืด หรือให้เปลี่ยนตามการตั้งค่าของเครื่อง ใช้เฉพาะเครื่องนี้</p>
      </div>
      <div role="group" aria-label="ธีมสี" className="inline-flex shrink-0 gap-1 self-start rounded-full bg-track p-1 shadow-sunken lg:self-center">
        {themeModes.map(([mode, label, Icon]) => {
          const isChosen = themeMode === mode;
          return (
            <button
              key={mode}
              type="button"
              aria-pressed={isChosen}
              onClick={() => setThemeMode(mode)}
              className={`inline-flex min-h-10 items-center gap-1.5 rounded-full px-4 text-sm transition-colors duration-200 ${isChosen ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'text-muted hover:text-ink'}`}
            >
              <Icon size={15} aria-hidden="true" />
              {label}
            </button>
          );
        })}
      </div>
    </Card>
  );
}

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
      <PageHeader title="ตั้งค่า" description="หน้าตาของแอป โต๊ะปลูกของฟาร์ม เรื่องที่ให้ระบบจัดการหรือจัดการเอง และรหัสผ่านของบัญชีคุณ" />
      <ThemeSetting />
      <Card className="rise-in flex flex-col gap-4 px-5 py-4">
        <div className="text-sm">
          <h2 className="m-0 font-display text-lg font-bold">ตัวอักษรและความชัด</h2>
          <p className="m-0 text-muted">ปรับให้อ่านง่ายขึ้นโดยไม่ต้องเพ่ง ลองเลือกแบบตัวอย่างด้านล่าง ใช้เฉพาะเครื่องนี้</p>
        </div>
        <DisplayPanel />
      </Card>
      <TableSettings onMessage={setMessage} />
      <Card className="rise-in py-2" style={{ animationDelay: '90ms' }}>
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
