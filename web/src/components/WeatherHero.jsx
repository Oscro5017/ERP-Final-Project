// The one glass card (UI_GUIDE 6): today's weather on the hero background, 7-day strip below.
import { Cloud, CloudDrizzle, CloudLightning, CloudRain, CloudSun, RotateCw, Sun } from 'lucide-react';

const weekdays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

function WeatherIcon({ code, size = 18 }) {
  const Icon = code === 0 ? Sun
    : code <= 3 ? CloudSun
      : code >= 95 ? CloudLightning
        : code >= 61 ? CloudRain
          : code >= 51 ? CloudDrizzle
            : Cloud;
  return <Icon size={size} aria-hidden="true" />;
}

const dayOf = (iso) => new Date(`${iso.slice(0, 10)}T00:00:00`);

/** forecast: [{ date, temp_min, temp_max, humidity, rainfall, condition, weather_code }], today first. */
function WeatherHero({ forecast, loading, error, onRetry, place = 'ดอยสะเก็ด', className = '' }) {
  const today = forecast?.[0];
  const tomorrow = forecast?.[1];
  const rainTomorrow = tomorrow && tomorrow.rainfall >= 1;

  return (
    <section aria-label="สภาพอากาศวันนี้" className={`relative isolate min-h-[300px] overflow-hidden rounded-hero bg-hero text-hero-ink shadow-card ${className}`}>
      <span aria-hidden="true" className="absolute -top-[110px] -right-[60px] h-[300px] w-[300px] rounded-full bg-[var(--hero-c1)]" />
      <span aria-hidden="true" className="absolute -bottom-[230px] -left-[80px] h-[360px] w-[360px] rounded-full bg-[var(--hero-c2)]" />
      <div className="absolute inset-4 flex flex-col justify-between gap-4 rounded-[22px] border border-[var(--glass-border)] bg-[var(--glass-bg)] p-[22px] backdrop-blur-[20px]">
        {loading && !today ? (
          <p className="m-auto text-sm">กำลังโหลดพยากรณ์อากาศ…</p>
        ) : error && !today ? (
          <div className="m-auto flex flex-col items-center gap-3 text-center">
            <p className="m-0 text-sm">{error}</p>
            {onRetry && (
              <button type="button" onClick={onRetry} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-chip px-5 text-sm font-semibold text-chip-ink">
                <RotateCw size={15} aria-hidden="true" /> ลองอีกครั้ง
              </button>
            )}
          </div>
        ) : today ? (
          <>
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1">
                <span className="text-sm">{place} · {today.condition} · ความชื้น {Math.round(today.humidity)}%</span>
                <span className="font-display text-[64px] font-bold leading-none tracking-[-3px] sm:text-[76px]">{Math.round(today.temp_max)}°</span>
                <span className="text-sm opacity-90">ต่ำสุด {Math.round(today.temp_min)}° · ฝน {today.rainfall} มม.</span>
              </div>
              {rainTomorrow && (
                <span className="shrink-0 rounded-[14px] bg-chip px-3 py-1.5 text-[13px] font-semibold text-chip-ink">
                  พรุ่งนี้ฝน {tomorrow.rainfall} มม.
                </span>
              )}
            </div>
            <ol aria-label="พยากรณ์ 7 วัน" className="m-0 grid list-none gap-0 rounded-2xl bg-black/20 p-0 py-2.5 text-center text-[13px]" style={{ gridTemplateColumns: `repeat(${forecast.length}, minmax(0, 1fr))` }}>
              {forecast.map((day, index) => (
                <li key={day.date} className="flex flex-col items-center gap-1" aria-label={`${index === 0 ? 'วันนี้' : weekdays[dayOf(day.date).getDay()]} ${day.condition} สูงสุด ${Math.round(day.temp_max)} องศา`}>
                  <span>{index === 0 ? 'วันนี้' : weekdays[dayOf(day.date).getDay()]}</span>
                  <WeatherIcon code={day.weather_code} size={16} />
                  <b className="font-semibold">{Math.round(day.temp_max)}°</b>
                </li>
              ))}
            </ol>
          </>
        ) : (
          <p className="m-auto text-sm">ยังไม่มีข้อมูลพยากรณ์</p>
        )}
      </div>
    </section>
  );
}

export default WeatherHero;
