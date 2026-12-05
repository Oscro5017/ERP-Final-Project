// Day arithmetic on local YYYY-MM-DD strings (no time zone drift: every day is read at local midnight).
import { getLocalDateString } from './dateUtils';

export const ISO_DAY = /^\d{4}-\d{2}-\d{2}$/;

export const parseDay = (iso) => new Date(`${iso}T00:00:00`);

export const addDays = (iso, days) => {
  const date = parseDay(iso);
  date.setDate(date.getDate() + days);
  return getLocalDateString(date);
};

/** Monday of the week that contains iso. */
export const weekStart = (iso) => addDays(iso, -((parseDay(iso).getDay() + 6) % 7));

/** First day of the month that contains iso. */
export const monthStart = (iso) => `${iso.slice(0, 7)}-01`;

/** First day of the month `months` away from the month of iso. */
export const shiftMonth = (iso, months) => {
  const date = parseDay(monthStart(iso));
  date.setMonth(date.getMonth() + months);
  return getLocalDateString(date);
};

/** Every day shown on a Monday-first month grid: whole weeks covering the month of iso. */
export function monthGridDays(iso) {
  const first = monthStart(iso);
  const last = addDays(shiftMonth(first, 1), -1);
  const end = addDays(weekStart(last), 6);
  const days = [];
  for (let day = weekStart(first); day <= end; day = addDays(day, 1)) days.push(day);
  return days;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export const daysBetween = (from, to) => Math.round((parseDay(to) - parseDay(from)) / 86_400_000);

/** วันนี้ / เมื่อวาน / 3 วันก่อน / อีก 2 วัน, counted from `today`. */
export function relativeDayLabel(iso, today) {
  const diff = daysBetween(today, iso);
  if (diff === 0) return 'วันนี้';
  if (diff === -1) return 'เมื่อวาน';
  if (diff === 1) return 'พรุ่งนี้';
  return diff < 0 ? `${-diff} วันก่อน` : `อีก ${diff} วัน`;
}
