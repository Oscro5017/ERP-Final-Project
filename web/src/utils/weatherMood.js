// One look per kind of weather, shared by every weather spot (hero card, forecast list, calendar, history).
// The colours live in styles/tokens.css: put `wx-<mood>` on a wrapper and use bg-wx / text-wx-ink / text-wx-icon.
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudRain, CloudSun, Sun } from 'lucide-react';

/** sun = clear sky (blue, yellow, orange) · partly = some cloud · cloud = overcast or fog (grey) · rain = drizzle or rain (grey-blue) · storm = thunder (violet). */
export const WEATHER_MOODS = ['sun', 'partly', 'cloud', 'rain', 'storm'];

const RAIN_MM = 1;

/** From an Open-Meteo (WMO) weather code, as the forecast gives it. */
function fromCode(code) {
  if (code === 0) return { mood: 'sun', Icon: Sun };
  if (code === 1 || code === 2) return { mood: 'partly', Icon: CloudSun };
  if (code === 45 || code === 48) return { mood: 'cloud', Icon: CloudFog };
  if (code >= 95) return { mood: 'storm', Icon: CloudLightning };
  if (code >= 51 && code <= 57) return { mood: 'rain', Icon: CloudDrizzle };
  if ((code >= 61 && code <= 67) || (code >= 80 && code <= 82)) return { mood: 'rain', Icon: CloudRain };
  return { mood: 'cloud', Icon: Cloud };
}

/** From the Thai condition text, as the saved history gives it (it has no code). */
function fromCondition(condition, rainfall) {
  if (condition.includes('พายุ')) return { mood: 'storm', Icon: CloudLightning };
  if (condition.includes('ปรอย') || condition.includes('ละออง')) return { mood: 'rain', Icon: CloudDrizzle };
  if (condition.includes('ฝน') || rainfall >= RAIN_MM) return { mood: 'rain', Icon: CloudRain };
  if (condition.includes('หมอก')) return { mood: 'cloud', Icon: CloudFog };
  if (condition.includes('แจ่มใส') && !condition.includes('ส่วนใหญ่')) return { mood: 'sun', Icon: Sun };
  if (condition.includes('โปร่ง') || condition.includes('บางส่วน')) return { mood: 'partly', Icon: CloudSun };
  return { mood: 'cloud', Icon: Cloud };
}

/**
 * Mood and icon for one day of weather: { weather_code?, condition?, rainfall? }.
 * Returns { mood, Icon, className } where className is the `wx-<mood>` class that sets the colours.
 */
export function weatherMood(day) {
  if (!day) return { mood: null, Icon: Cloud, className: '' };
  const found = Number.isInteger(day.weather_code)
    ? fromCode(day.weather_code)
    : fromCondition(day.condition || '', Number(day.rainfall) || 0);
  return { ...found, className: `wx-${found.mood}` };
}
