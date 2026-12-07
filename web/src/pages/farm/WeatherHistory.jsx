import { useEffect, useState } from 'react';
import { CalendarDays, CloudRain, Droplets, RefreshCw, RotateCcw, Thermometer } from 'lucide-react';
import ThaiDateInput from '../../components/ThaiDateInput';
import { PageHeader } from '../../components/ui';
import { api } from '../../lib/api';
import { formatThaiDate } from '../../utils/dateUtils';
import { weatherMood } from '../../utils/weatherMood';

/** Weather actually recorded at the farm, one row per day, with a date range filter. */
function WeatherHistory() {
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const loadHistory = async (startDate = fromDate, endDate = toDate) => {
    try {
      setLoading(true);
      setError('');
      const params = new URLSearchParams();
      if (startDate) params.set('from', startDate);
      if (endDate) params.set('to', endDate);
      const query = params.toString();
      const data = await api(`/weather/history${query ? `?${query}` : ''}`);
      setLogs(data);
      return data;
    } catch (err) {
      setError(err.message || 'ไม่สามารถโหลดประวัติสภาพอากาศได้');
      return null;
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadHistory();
  }, []);

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  const handleSearch = (event) => {
    event.preventDefault();
    if (!invalidDateRange) loadHistory(fromDate, toDate);
  };

  const handleClearFilters = async () => {
    setFromDate('');
    setToDate('');
    await loadHistory('', '');
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="ดอยสะเก็ด เชียงใหม่" title="บันทึกสภาพอากาศย้อนหลัง" description="ข้อมูลจริงที่บันทึกไว้ แยกตามวัน" />

      <section className="rise-in overflow-hidden rounded-card border border-line bg-surface shadow-card">
        <div className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
          <h2 className="m-0 font-display text-lg font-bold">{loading ? 'กำลังโหลด…' : `${logs.length} วัน`}</h2>
          <button
            type="button"
            onClick={() => loadHistory()}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 border px-5 text-sm font-medium transition hover:bg-track disabled:opacity-50 rounded-full min-h-11 border-line bg-surface text-ink shadow-raised"
          >
            <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            รีเฟรชประวัติ
          </button>
        </div>

        <form onSubmit={handleSearch} className="flex flex-col gap-3 border-b border-line px-5 pb-5 sm:flex-row sm:items-end">
          <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-muted">
            ตั้งแต่วันที่
            <ThaiDateInput
              value={fromDate}
              onChange={setFromDate}
              label="วันที่เริ่มต้น"
            />
          </label>
          <label className="flex flex-1 flex-col gap-1.5 text-[13px] font-medium text-muted">
            ถึงวันที่
            <ThaiDateInput
              value={toDate}
              onChange={setToDate}
              label="วันที่สิ้นสุด"
            />
          </label>
          <button
            type="submit"
            disabled={loading || invalidDateRange}
            className="px-5 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 rounded-full min-h-11 inline-flex items-center justify-center bg-primary text-on-primary font-semibold shadow-raised hover:brightness-110"
          >
            ค้นหาประวัติ
          </button>
          <button
            type="button"
            onClick={handleClearFilters}
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 border px-5 text-sm font-medium transition hover:bg-track disabled:cursor-not-allowed disabled:opacity-50 rounded-full min-h-11 border-line bg-surface text-ink shadow-raised"
          >
            <RotateCcw size={15} />
            ล้างตัวกรอง
          </button>
          {invalidDateRange && <p className="text-sm text-low sm:basis-full">วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด</p>}
        </form>

        {error ? (
          <div className="m-5 bg-rose-50 p-4 text-sm text-low rounded-[18px]" role="alert">
            <p className="font-semibold">โหลดประวัติไม่สำเร็จ</p>
            <p>{error}</p>
          </div>
        ) : loading ? (
          <div className="p-10 text-center text-sm text-muted">กำลังโหลดบันทึกสภาพอากาศ...</div>
        ) : logs.length === 0 ? (
          <div className="p-10 text-center">
            <CalendarDays className="mx-auto mb-2 text-muted" size={24} />
            <p className="font-medium text-ink">ไม่พบข้อมูลในช่วงวันที่เลือก</p>
            <p className="mt-1 text-sm text-muted">ลองเลือกช่วงวันที่อื่น หรือรอให้ระบบบันทึกข้อมูลสภาพอากาศ</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left text-sm">
              <thead className="text-[13px] text-muted">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">วันที่</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">สภาพอากาศ</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">อุณหภูมิ</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">ความชื้น</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">ปริมาณฝน</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {logs.map((log) => {
                  const mood = weatherMood(log);
                  return (
                  <tr key={log.id} className={`transition-colors hover:bg-track/40 ${mood.className}`}>
                    <td className="whitespace-nowrap px-5 py-3 font-semibold">{formatThaiDate(log.log_date)}</td>
                    <td className="px-5 py-3">
                      <span className="inline-flex items-center gap-2.5">
                        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-tile bg-wx text-wx-ink">
                          <mood.Icon size={16} aria-hidden="true" />
                        </span>
                        {log.condition}
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span className="inline-flex items-center gap-1">
                        <Thermometer size={15} className="text-[var(--wx-sun-ink)]" aria-hidden="true" />
                        {log.temp_min}–{log.temp_max} °C
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span className="inline-flex items-center gap-1">
                        <Droplets size={15} className="text-[var(--wx-partly-ink)]" aria-hidden="true" />
                        {log.humidity}%
                      </span>
                    </td>
                    <td className="whitespace-nowrap px-5 py-3">
                      <span className="inline-flex items-center gap-1">
                        <CloudRain size={15} className="text-[var(--wx-rain-ink)]" aria-hidden="true" />
                        {log.rainfall} มม.
                      </span>
                    </td>
                  </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}

export default WeatherHistory;
