import { useEffect, useState } from 'react';
import { CloudRain, Droplets, RotateCw, ShieldCheck } from 'lucide-react';
import { api } from '../lib/api';
import { formatThaiWeekdayDate } from '../utils/dateUtils';
import { weatherMood } from '../utils/weatherMood';
import { useTokens } from '../lib/useTokens';
import LineChart from './charts/LineChart';
import WeatherHero from './WeatherHero';
import { Card, LegendDot, buttonClass } from './ui';

/** Forecast section of the weather page: hero for today, the week as rows, and a temperature trend. */
export default function WeatherWidget({ onToast, onSyncSuccess }) {
  const tokens = useTokens();
  const [forecast, setForecast] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);
  const [error, setError] = useState('');

  const loadForecast = async () => {
    try {
      setLoading(true);
      setError('');
      setForecast(await api('/weather/forecast?days=7'));
    } catch (err) {
      setError(err.message || 'โหลดพยากรณ์อากาศไม่สำเร็จ');
    } finally {
      setLoading(false);
    }
  };

  const handleSyncYesterday = async () => {
    try {
      setSyncing(true);
      const res = await api('/weather/sync-yesterday', { method: 'POST' });
      onToast?.(res.message || 'บันทึกข้อมูลเมื่อวานแล้ว');
      if (onSyncSuccess) await onSyncSuccess();
    } catch (err) {
      onToast?.(err.message);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    loadForecast();
  }, []);

  // Round the axis out to whole 5° steps around the week's temperatures, so the lines use the height.
  const temps = forecast.flatMap((day) => [day.temp_min, day.temp_max]).filter(Number.isFinite);
  const tempRange = temps.length ? { min: Math.floor((Math.min(...temps) - 1) / 5) * 5, max: Math.ceil((Math.max(...temps) + 1) / 5) * 5 } : undefined;

  const chartData = {
    labels: forecast.map((day) => formatThaiWeekdayDate(day.date)),
    datasets: [
      { label: 'สูงสุด', data: forecast.map((day) => day.temp_max), borderColor: tokens.wxSunC2, backgroundColor: tokens.wxSunC2, pointRadius: 3, tension: 0.35 },
      { label: 'ต่ำสุด', data: forecast.map((day) => day.temp_min), borderColor: tokens.wxPartlyInk, backgroundColor: tokens.wxPartlyInk, pointRadius: 3, tension: 0.35 },
    ],
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="m-0 font-display text-lg font-bold">พยากรณ์ 7 วัน <span className="font-body text-sm font-normal text-muted">จาก Open-Meteo ไม่ใช่ข้อมูลเซนเซอร์</span></h2>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={handleSyncYesterday} disabled={syncing} title="บันทึกสภาพอากาศเมื่อวานลงประวัติฟาร์ม" className={buttonClass.secondary}>
            <ShieldCheck size={16} aria-hidden="true" />
            {syncing ? 'กำลังบันทึก…' : 'บันทึกเมื่อวาน'}
          </button>
          <button type="button" onClick={loadForecast} disabled={loading} className={buttonClass.secondary}>
            <RotateCw size={15} className={loading ? 'animate-spin' : ''} aria-hidden="true" />
            รีเฟรช
          </button>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <WeatherHero forecast={forecast} loading={loading} error={error} onRetry={loadForecast} showStrip={false} className="rise-in" />

        <Card className="rise-in flex flex-col py-2" style={{ animationDelay: '45ms' }}>
          {forecast.length === 0 ? (
            <p className="m-auto p-8 text-sm text-muted">{loading ? 'กำลังโหลดพยากรณ์…' : 'ยังไม่มีข้อมูลพยากรณ์'}</p>
          ) : (
            <ul className="m-0 list-none p-0">
              {forecast.map((day, index) => {
                const rainy = day.rainfall >= 1;
                const mood = weatherMood(day);
                return (
                  <li key={day.date} className={`flex items-center gap-3 px-5 py-2.5 fit:py-1.5 ${mood.className} ${index ? 'border-t border-line' : ''}`}>
                    <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-tile bg-wx text-wx-ink">
                      <mood.Icon size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{index === 0 ? 'วันนี้' : formatThaiWeekdayDate(day.date)}</span>
                      <span className="block text-[13px] text-muted">{day.condition}</span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end text-[13px]">
                      <span className={`inline-flex items-center gap-1 ${rainy ? 'font-semibold text-[var(--wx-rain-ink)]' : 'text-muted'}`}><CloudRain size={13} aria-hidden="true" />{day.rainfall} มม.</span>
                      <span className="inline-flex items-center gap-1 text-muted"><Droplets size={13} aria-hidden="true" />{Math.round(day.humidity)}%</span>
                    </span>
                    <span className="w-16 shrink-0 text-right">
                      <b className="font-display text-lg">{Math.round(day.temp_max)}°</b>
                      <span className="text-[13px] text-muted"> {Math.round(day.temp_min)}°</span>
                    </span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {forecast.length > 0 && (
        <Card as="section" aria-label="กราฟอุณหภูมิพยากรณ์ 7 วัน" className="rise-in flex flex-col gap-3 p-5" style={{ animationDelay: '90ms' }}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h3 className="m-0 font-display text-lg font-bold">แนวโน้มอุณหภูมิ</h3>
            <div className="flex gap-4 text-[13px] text-muted">
              <LegendDot color="var(--wx-sun-c2)">สูงสุด</LegendDot>
              <LegendDot color="var(--wx-partly-ink)">ต่ำสุด</LegendDot>
            </div>
          </div>
          <div className="h-60 fit:h-[clamp(7rem,calc(100dvh-48.25rem),15rem)]">
            <LineChart data={chartData} beginAtZero={false} yRange={tempRange} />
          </div>
        </Card>
      )}
    </div>
  );
}
