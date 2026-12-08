// The one glass card (UI_GUIDE 6): today's weather on a sky that follows it (sunny blue with a
// yellow sun, grey-blue rain, violet storm...), 7-day strip below. No forecast yet = the green brand hero.
import { RotateCw } from 'lucide-react';
import { weatherMood } from '../utils/weatherMood';

const weekdays = ['อา', 'จ', 'อ', 'พ', 'พฤ', 'ศ', 'ส'];

const dayOf = (iso) => new Date(`${iso.slice(0, 10)}T00:00:00`);

/**
 * forecast: [{ date, temp_min, temp_max, humidity, rainfall, condition, weather_code }], today first.
 * showStrip=false drops the 7-day strip, for pages that list the week next to the hero (the weather page).
 */
function WeatherHero({ forecast, loading, error, onRetry, place = 'ดอยสะเก็ด', className = '', showStrip = true }) {
  const today = forecast?.[0];
  const tomorrow = forecast?.[1];
  const rainTomorrow = tomorrow && tomorrow.rainfall >= 1;
  const mood = weatherMood(today);
  // With a mood the wx-* tokens paint the sky; without one the brand hero colours stay.
  const sky = mood.mood ? 'var(--wx-sky)' : 'var(--hero-bg)';
  const c1 = mood.mood ? 'var(--wx-c1)' : 'var(--hero-c1)';
  const c2 = mood.mood ? 'var(--wx-c2)' : 'var(--hero-c2)';
  // Circles glow out to a soft edge instead of a hard rim.
  const glow = (color) => `radial-gradient(circle closest-side, ${color} 0%, ${color} 58%, color-mix(in oklab, ${color} 0%, transparent) 100%)`;

  return (
    <section
      aria-label="สภาพอากาศวันนี้"
      className={`relative isolate min-h-[300px] overflow-hidden rounded-hero text-hero-ink shadow-card ${mood.className} ${className}`}
      style={{ background: sky }}
    >
      {/* c1 stays in the top-right corner, clear of the text (the text column keeps right padding), so it can be bright. */}
      <span aria-hidden="true" className="absolute -top-[96px] -right-[70px] h-[220px] w-[220px] rounded-full sm:-top-[110px] sm:-right-[60px] sm:h-[260px] sm:w-[260px]" style={{ background: glow(c1) }} />
      <span aria-hidden="true" className="absolute -bottom-[230px] -left-[80px] h-[360px] w-[360px] rounded-full" style={{ background: glow(c2) }} />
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
              <div className={`flex min-w-0 flex-col gap-1 ${rainTomorrow ? '' : 'pr-24 sm:pr-32'}`}>
                <span className="text-sm">{place} · {today.condition} · ความชื้น {Math.round(today.humidity)}%</span>
                <span className="font-display text-[64px] font-bold leading-none tracking-[-3px] sm:text-[76px]">{Math.round(today.temp_max)}°</span>
                <span className="text-sm">ต่ำสุด {Math.round(today.temp_min)}° · ฝน {today.rainfall} มม.</span>
              </div>
              {rainTomorrow && (
                <span className="shrink-0 rounded-[14px] bg-chip px-3 py-1.5 text-[13px] font-semibold text-chip-ink">
                  พรุ่งนี้ฝน {tomorrow.rainfall} มม.
                </span>
              )}
            </div>
            {showStrip ? (
            <ol aria-label="พยากรณ์ 7 วัน" className="m-0 grid list-none gap-0 rounded-2xl bg-black/30 p-0 py-2.5 text-center text-[13px]" style={{ gridTemplateColumns: `repeat(${forecast.length}, minmax(0, 1fr))` }}>
              {forecast.map((day, index) => {
                const dayMood = weatherMood(day);
                return (
                <li key={day.date} className={`flex flex-col items-center gap-1 ${dayMood.className}`} aria-label={`${index === 0 ? 'วันนี้' : weekdays[dayOf(day.date).getDay()]} ${day.condition} สูงสุด ${Math.round(day.temp_max)} องศา`}>
                  <span>{index === 0 ? 'วันนี้' : weekdays[dayOf(day.date).getDay()]}</span>
                  <dayMood.Icon size={16} aria-hidden="true" className="text-wx-icon" />
                  <b className="font-semibold">{Math.round(day.temp_max)}°</b>
                </li>
                );
              })}
            </ol>
            ) : tomorrow && (
              <p className="m-0 rounded-2xl bg-black/30 px-4 py-3 text-sm">
                พรุ่งนี้ {tomorrow.condition} · สูงสุด {Math.round(tomorrow.temp_max)}° ต่ำสุด {Math.round(tomorrow.temp_min)}° · ฝน {tomorrow.rainfall} มม.
              </p>
            )}
          </>
        ) : (
          <p className="m-auto text-sm">ยังไม่มีข้อมูลพยากรณ์</p>
        )}
      </div>
    </section>
  );
}

export default WeatherHero;
