// Reading options: text size, contrast, how much detail a page shows. Kept in localStorage on this
// device (like the theme) and applied as data-size / data-contrast / data-density on <html>;
// styles/display.css does the rest. Importing this file applies the saved choice straight away, so
// the first paint is already right.
import { useSyncExternalStore } from 'react';
import { setThemeMode } from './theme';

const KEY = 'display';

export const SIZES = [['normal', 'ปกติ'], ['large', 'ใหญ่'], ['xlarge', 'ใหญ่มาก']];
export const CONTRASTS = [['normal', 'ปกติ'], ['clear', 'ชัด'], ['max', 'ชัดที่สุด']];
export const DENSITIES = [['detail', 'ละเอียด'], ['simple', 'เรียบง่าย']];

export const DEFAULT_DISPLAY = { size: 'normal', contrast: 'normal', density: 'detail' };

/** Ready-made looks to compare with the farm owner. `theme` null leaves the light/dark choice alone. */
export const PRESETS = [
  { id: 'default', name: 'แบบเดิม', note: 'หน้าตาปัจจุบัน', display: { size: 'normal', contrast: 'normal', density: 'detail' }, theme: null },
  { id: 'bigger', name: 'ตัวโตขึ้น', note: 'สีเหมือนเดิม ตัวอักษรและปุ่มใหญ่ขึ้น', display: { size: 'large', contrast: 'normal', density: 'detail' }, theme: null },
  { id: 'clear', name: 'ตัวโต ชัดเจน', note: 'ตัวใหญ่ ขอบและตัวหนังสือเข้มขึ้น ข้อมูลครบเท่าเดิม', display: { size: 'large', contrast: 'clear', density: 'detail' }, theme: 'light' },
  { id: 'calm', name: 'ชัดและเรียบง่าย', note: 'ตัวใหญ่ ชัด และแสดงเฉพาะข้อมูลสำคัญ กดดูรายละเอียดเอา', display: { size: 'large', contrast: 'clear', density: 'simple' }, theme: 'light' },
  { id: 'max', name: 'ใหญ่มาก ขาวดำ', note: 'ตัวใหญ่ที่สุด ขาว-ดำ ขอบหนา เรียบง่าย', display: { size: 'xlarge', contrast: 'max', density: 'simple' }, theme: 'light' },
  { id: 'night', name: 'กลางคืน ชัดเจน', note: 'พื้นมืด ตัวสว่าง ไม่แสบตาตอนค่ำ', display: { size: 'large', contrast: 'clear', density: 'simple' }, theme: 'dark' },
];

const pick = (value, options, fallback) => (options.some(([option]) => option === value) ? value : fallback);

export function readDisplay() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || '{}');
    return {
      size: pick(saved.size, SIZES, DEFAULT_DISPLAY.size),
      contrast: pick(saved.contrast, CONTRASTS, DEFAULT_DISPLAY.contrast),
      density: pick(saved.density, DENSITIES, DEFAULT_DISPLAY.density),
    };
  } catch {
    return { ...DEFAULT_DISPLAY };
  }
}

export function applyDisplay(display, root = document.documentElement) {
  root.dataset.size = display.size;
  root.dataset.contrast = display.contrast;
  root.dataset.density = display.density;
}

let current = readDisplay();
applyDisplay(current);
const listeners = new Set();

/** Change one or more of size / contrast / density. */
export function setDisplay(patch) {
  current = { ...current, ...patch };
  if (current.size === DEFAULT_DISPLAY.size && current.contrast === DEFAULT_DISPLAY.contrast && current.density === DEFAULT_DISPLAY.density) {
    localStorage.removeItem(KEY);
  } else {
    localStorage.setItem(KEY, JSON.stringify(current));
  }
  applyDisplay(current);
  listeners.forEach((listener) => listener());
}

export function applyPreset(preset) {
  setDisplay(preset.display);
  if (preset.theme) setThemeMode(preset.theme);
}

export const presetMatches = (preset, display) => preset.display.size === display.size
  && preset.display.contrast === display.contrast && preset.display.density === display.density;

const subscribe = (listener) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

/** The current { size, contrast, density }; re-renders when it changes. */
export function useDisplay() {
  return useSyncExternalStore(subscribe, () => current);
}
