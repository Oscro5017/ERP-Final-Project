// ผลผลิต: what the farm actually picked, month by month — totals, by crop, a six-month trend and every pick.
// Built from harvest entries (one per pick; a cycle may be picked over several days).
import { useEffect, useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowDownRight, ArrowUpRight, ChevronLeft, ChevronRight, Scale, Sprout } from 'lucide-react';
import { api } from '../../lib/api';
import { Card, ChipGroup, LegendDot, PageHeader, ShareBar, buttonClass } from '../../components/ui';
import { CountUp, stagger } from '../../components/motion';
import { formatQuantity } from '../../utils/format';
import { formatThaiDate, getLocalDateString } from '../../utils/dateUtils';

const monthLong = new Intl.DateTimeFormat('th-TH', { month: 'long', year: 'numeric' });
const monthShort = new Intl.DateTimeFormat('th-TH', { month: 'short' });
const CROP_COLORS = ['var(--accent)', 'var(--sand-bar)', 'var(--green-2)', 'var(--wx-partly-ink)', 'var(--low)', 'var(--green-1)'];

const monthKey = (iso) => iso.slice(0, 7);
const monthDate = (key) => new Date(`${key}-01T00:00:00`);
const shiftMonthKey = (key, by) => {
  const date = monthDate(key);
  date.setMonth(date.getMonth() + by);
  return getLocalDateString(date).slice(0, 7);
};
const kg = (value) => `${formatQuantity(Math.round(value * 10) / 10)} กก.`;
const sumKg = (rows) => rows.reduce((total, row) => total + row.quantity_kg, 0);

function Harvests() {
  const [searchParams, setSearchParams] = useSearchParams();
  const thisMonth = getLocalDateString().slice(0, 7);
  const month = /^\d{4}-\d{2}$/.test(searchParams.get('month') || '') ? searchParams.get('month') : thisMonth;
  const crop = searchParams.get('crop') || 'all';
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const update = (changes) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(changes).forEach(([key, value]) => (value ? next.set(key, value) : next.delete(key)));
    setSearchParams(next, { replace: true });
  };

  useEffect(() => {
    api('/crop-cycles/harvests')
      .then(setRecords)
      .catch((failure) => setError(failure.message || 'โหลดข้อมูลผลผลิตไม่สำเร็จ'))
      .finally(() => setLoading(false));
  }, []);

  const view = useMemo(() => {
    const inMonth = records.filter((row) => monthKey(row.harvested_on) === month);
    const previous = records.filter((row) => monthKey(row.harvested_on) === shiftMonthKey(month, -1));
    const byCrop = [...inMonth.reduce((map, row) => {
      const item = map.get(row.crop_type_id) || { id: row.crop_type_id, name: row.crop_name, kg: 0, picks: 0 };
      item.kg += row.quantity_kg;
      item.picks += 1;
      return map.set(row.crop_type_id, item);
    }, new Map()).values()].sort((a, b) => b.kg - a.kg).map((item, index) => ({ ...item, color: CROP_COLORS[index % CROP_COLORS.length] }));
    const trend = Array.from({ length: 6 }, (_, index) => {
      const key = shiftMonthKey(month, index - 5);
      return { key, kg: sumKg(records.filter((row) => monthKey(row.harvested_on) === key)) };
    });
    const latestWithHarvest = records[0] ? monthKey(records[0].harvested_on) : null; // records come newest first
    return {
      inMonth,
      total: sumKg(inMonth),
      previousTotal: sumKg(previous),
      cycles: new Set(inMonth.map((row) => row.crop_cycle_id)).size,
      byCrop,
      trend,
      latestWithHarvest,
    };
  }, [records, month]);

  const shown = crop === 'all' ? view.inMonth : view.inMonth.filter((row) => String(row.crop_type_id) === crop);
  const cropOptions = [['all', 'ทุกพืช'], ...view.byCrop.map((item) => [String(item.id), item.name])];
  const change = view.previousTotal > 0 ? ((view.total - view.previousTotal) / view.previousTotal) * 100 : null;
  const trendMax = Math.max(...view.trend.map((item) => item.kg), 1);
  const goMonth = (by) => update({ month: shiftMonthKey(month, by) === thisMonth ? null : shiftMonthKey(month, by), crop: null });

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="ผลผลิต" description="น้ำหนักที่เก็บได้จริงจากการเก็บเกี่ยวทุกครั้ง รวมการทยอยเก็บหลายวันของรอบเดียวกัน" />

      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => goMonth(-1)} aria-label="เดือนก่อน" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track">
          <ChevronLeft size={18} aria-hidden="true" />
        </button>
        <h2 className="m-0 min-w-[9.5rem] text-center font-display text-xl font-bold" aria-live="polite">{monthLong.format(monthDate(month))}</h2>
        <button type="button" onClick={() => goMonth(1)} disabled={month >= thisMonth} aria-label="เดือนถัดไป" className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-line bg-surface shadow-raised transition-colors hover:bg-track disabled:opacity-40">
          <ChevronRight size={18} aria-hidden="true" />
        </button>
        {month !== thisMonth && (
          <button type="button" onClick={() => update({ month: null, crop: null })} className="ml-1 text-sm font-semibold text-accent hover:underline">กลับเดือนนี้</button>
        )}
      </div>

      {error ? (
        <Card className="p-8 text-center text-sm text-low">{error}</Card>
      ) : (
        <>
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            <Card className="rise-in flex flex-col gap-3 p-5">
              <span className="text-sm text-muted">เก็บได้รวม{month === thisMonth ? 'เดือนนี้ (ถึงวันนี้)' : 'ทั้งเดือน'}</span>
              <span className="flex items-baseline gap-2">
                <CountUp value={Math.round(view.total * 10) / 10} format={(value) => formatQuantity(Math.round(value * 10) / 10)} className="font-display text-[52px] font-bold leading-none tracking-[-1.5px] text-accent" />
                <span className="text-lg text-muted">กก.</span>
              </span>
              <span className="text-sm text-muted">
                {view.inMonth.length} ครั้ง จาก {view.cycles} รอบปลูก
                {view.cycles > 0 && <> · เฉลี่ย {kg(view.total / view.cycles)} ต่อรอบ</>}
              </span>
              {month === thisMonth ? (
                // The month is not over, so a % against a whole month would mislead; show last month as a figure.
                <span className="text-[13px] text-muted">เดือนก่อนทั้งเดือน {kg(view.previousTotal)}</span>
              ) : change !== null ? (
                <span className={`inline-flex w-fit items-center gap-1 rounded-full px-3 py-1 text-[13px] font-semibold ${change >= 0 ? 'bg-green-1 text-ink' : 'bg-warn text-warn-ink'}`}>
                  {change >= 0 ? <ArrowUpRight size={15} aria-hidden="true" /> : <ArrowDownRight size={15} aria-hidden="true" />}
                  {change >= 0 ? 'มากกว่า' : 'น้อยกว่า'}เดือนก่อน {Math.abs(Math.round(change))}% ({kg(view.previousTotal)})
                </span>
              ) : (
                <span className="text-[13px] text-muted">เดือนก่อนไม่มีการเก็บเกี่ยว</span>
              )}
            </Card>

            <Card className="rise-in flex flex-col gap-3 p-5" style={stagger(1, 45)}>
              <span className="text-sm text-muted">แยกตามพืช</span>
              {view.byCrop.length === 0 ? (
                <>
                  <ShareBar label="สัดส่วนผลผลิตตามพืช" parts={[]} />
                  <p className="m-0 text-sm text-muted">ยังไม่มีผลผลิตในเดือนนี้ เมื่อบันทึกเก็บเกี่ยว สัดส่วนของแต่ละพืชจะแสดงที่นี่</p>
                </>
              ) : (
                <>
                  <ShareBar label="สัดส่วนผลผลิตตามพืช" parts={view.byCrop.map((item) => ({ label: item.name, value: item.kg, color: item.color }))} />
                  <ul className="m-0 flex list-none flex-col gap-2 p-0 text-sm">
                    {view.byCrop.map((item) => (
                      <li key={item.id} className="flex items-center justify-between gap-3">
                        <span className="min-w-0 truncate"><LegendDot color={item.color}>{item.name}</LegendDot></span>
                        <span className="shrink-0 text-muted">
                          <b className="font-display text-base text-ink">{kg(item.kg)}</b> · {Math.round((item.kg / view.total) * 100)}%
                        </span>
                      </li>
                    ))}
                  </ul>
                </>
              )}
            </Card>

            <Card className="rise-in flex flex-col gap-3 p-5 md:col-span-2 xl:col-span-1" style={stagger(2, 45)}>
              <span className="text-sm text-muted">6 เดือนล่าสุด <span className="text-xs">(กดแท่งเพื่อดูเดือนนั้น)</span></span>
              <div className="flex h-36 items-end gap-2" role="group" aria-label="ผลผลิต 6 เดือนล่าสุด">
                {view.trend.map((item) => {
                  const selected = item.key === month;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => update({ month: item.key === thisMonth ? null : item.key, crop: null })}
                      aria-pressed={selected}
                      aria-label={`${monthLong.format(monthDate(item.key))} ${kg(item.kg)}`}
                      className="group flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-1"
                    >
                      <span className={`text-[11px] ${selected ? 'font-semibold text-ink' : 'text-muted'}`}>{item.kg ? formatQuantity(Math.round(item.kg)) : ''}</span>
                      <span
                        className={`grow-y w-full rounded-t-[8px] rounded-b-[3px] transition-colors ${selected ? 'bg-accent' : 'bg-green-2/60 group-hover:bg-green-2'}`}
                        style={{ height: item.kg ? `${Math.max((item.kg / trendMax) * 100, 6)}%` : '3px' }}
                      />
                      <span className={`text-xs ${selected ? 'font-semibold text-ink' : 'text-muted'}`}>{monthShort.format(monthDate(item.key))}</span>
                    </button>
                  );
                })}
              </div>
            </Card>
          </div>

          <Card className="rise-in flex flex-col" style={stagger(3, 45)}>
            <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
              <h2 className="m-0 font-display text-lg font-bold">
                รายการเก็บเกี่ยว <span className="font-body text-sm font-normal text-muted">{shown.length} ครั้ง · {kg(sumKg(shown))}</span>
              </h2>
              {view.byCrop.length > 1 && <ChipGroup label="กรองตามพืช" options={cropOptions} value={crop} onChange={(value) => update({ crop: value === 'all' ? null : value })} />}
            </div>
            {loading ? (
              <p className="m-0 border-t border-line px-5 py-10 text-center text-sm text-muted">กำลังโหลดผลผลิต…</p>
            ) : shown.length === 0 ? (
              <div className="flex flex-col items-center gap-3 border-t border-line px-5 py-10 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-green-1 text-accent"><Sprout size={22} aria-hidden="true" /></span>
                <p className="m-0 text-sm text-muted">ยังไม่มีการเก็บเกี่ยวใน{monthLong.format(monthDate(month))}</p>
                {view.latestWithHarvest && view.latestWithHarvest !== month && (
                  <button type="button" onClick={() => update({ month: view.latestWithHarvest, crop: null })} className={buttonClass.secondary}>
                    ดูเดือนล่าสุดที่มีผลผลิต ({monthLong.format(monthDate(view.latestWithHarvest))})
                  </button>
                )}
              </div>
            ) : (
              <ul className="m-0 list-none p-0">
                {shown.map((row, index) => (
                  <li key={row.id} className="rise-in flex items-center gap-3 border-t border-line px-5 py-3" style={stagger(index, 30, 300)}>
                    <span className="flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-tile bg-green-1 text-accent">
                      <Scale size={18} aria-hidden="true" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">{row.crop_name}</span>
                      <span className="block text-[13px] text-muted">
                        {formatThaiDate(row.harvested_on)} · <Link to={`/plots/${row.crop_cycle_id}`} className="hover:text-accent hover:underline">โต๊ะ {row.table_number} · รอบ {row.cycle_code}</Link>
                      </span>
                    </span>
                    <span className="flex shrink-0 flex-col items-end gap-1">
                      <b className="font-display text-lg leading-none">{kg(row.quantity_kg)}</b>
                      <span className={`rounded-[10px] px-2 py-0.5 text-xs font-semibold ${row.final ? 'bg-accent/15 text-accent' : 'bg-sand text-sand-ink'}`}>
                        {row.final ? 'เก็บหมด ปิดรอบ' : 'เก็บบางส่วน'}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}
    </div>
  );
}

export default Harvests;
