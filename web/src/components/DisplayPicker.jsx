// Reading options for people who need larger, clearer screens: ready-made looks to compare, and
// each setting on its own. DisplayPanel sits on the Settings page; DisplayPicker is the "Aa" button
// that opens the same panel from any page (handy for showing the owner the choices side by side).
import { useEffect, useRef, useState } from 'react';
import { Check, Type, X } from 'lucide-react';
import { CONTRASTS, DENSITIES, PRESETS, SIZES, applyPreset, presetMatches, setDisplay, useDisplay } from '../lib/display';
import { useThemeMode } from '../lib/theme';

const themeOptions = [['system', 'ตามเครื่อง'], ['light', 'สว่าง'], ['dark', 'มืด']];

/** The mini sample on a preset: its own colours and size, whatever the page is using now. */
function PresetSample({ preset, resolvedTheme }) {
  const theme = preset.theme || resolvedTheme;
  const scale = { normal: 1, large: 1.19, xlarge: 1.375 }[preset.display.size];
  return (
    <span
      data-theme={theme}
      data-contrast={preset.display.contrast}
      className="flex items-center gap-2 rounded-[12px] border border-line bg-bg px-2.5 py-2 text-ink"
      style={{ fontSize: `${12 * scale}px`, lineHeight: 1.25 }}
      aria-hidden="true"
    >
      <span className="flex shrink-0 flex-col items-center rounded-[8px] px-1.5 py-1 font-bold" style={{ background: 'var(--stage-ready-bg)', color: 'var(--stage-ready-ink)', border: '2px solid color-mix(in srgb, var(--stage-ready-bg) 55%, var(--ink))' }}>
        <span style={{ fontSize: '0.8em' }}>โต๊ะ</span>
        <span style={{ fontSize: '1.35em' }}>12</span>
      </span>
      <span className="min-w-0">
        <span className="block font-bold">พร้อมเก็บ</span>
        {preset.display.density === 'detail' && <span className="block text-muted" style={{ fontSize: '0.85em' }}>เก็บได้อีก 3 วัน</span>}
      </span>
    </span>
  );
}

function Segments({ label, value, options, onChange }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <div role="group" aria-label={label} className="inline-flex flex-wrap gap-1 self-start rounded-full bg-track p-1 shadow-sunken">
        {options.map(([option, text]) => {
          const chosen = value === option;
          return (
            <button
              key={option}
              type="button"
              aria-pressed={chosen}
              onClick={() => onChange(option)}
              className={`min-h-10 rounded-full px-4 text-sm transition-colors duration-200 ${chosen ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'text-muted hover:text-ink'}`}
            >
              {text}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function DisplayPanel() {
  const display = useDisplay();
  const [themeMode, setThemeMode] = useThemeMode();
  const resolvedTheme = document.documentElement.dataset.theme === 'dark' ? 'dark' : 'light';

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-2.5 sm:grid-cols-2">
        {PRESETS.map((preset) => {
          const chosen = presetMatches(preset, display) && (!preset.theme || preset.theme === resolvedTheme);
          return (
            <button
              key={preset.id}
              type="button"
              aria-pressed={chosen}
              onClick={() => applyPreset(preset)}
              className={`flex flex-col gap-2 rounded-[18px] border p-3 text-left transition-colors duration-150 hover:bg-track ${chosen ? 'border-2 border-primary bg-surface' : 'border-line bg-surface'}`}
            >
              <span className="flex items-center justify-between gap-2">
                <span className="font-display text-base font-bold">{preset.name}</span>
                {chosen && <Check size={18} className="shrink-0 text-accent" aria-label="ใช้อยู่" />}
              </span>
              <PresetSample preset={preset} resolvedTheme={resolvedTheme} />
              <span className="text-[13px] text-muted">{preset.note}</span>
            </button>
          );
        })}
      </div>

      <div className="flex flex-col gap-4 border-t border-line pt-4">
        <h3 className="m-0 font-display text-base font-bold">ปรับเองทีละอย่าง</h3>
        <Segments label="ขนาดตัวอักษร" value={display.size} options={SIZES} onChange={(size) => setDisplay({ size })} />
        <Segments label="ความชัดของสีและเส้นขอบ" value={display.contrast} options={CONTRASTS} onChange={(contrast) => setDisplay({ contrast })} />
        <Segments label="ปริมาณข้อมูลบนหน้าจอ" value={display.density} options={DENSITIES} onChange={(density) => setDisplay({ density })} />
        <Segments label="ธีมสี" value={themeMode} options={themeOptions} onChange={setThemeMode} />
      </div>
    </div>
  );
}

/** Floating "Aa" button on every page; opens the panel above it. Esc or a click outside closes it. */
export default function DisplayPicker() {
  const [open, setOpen] = useState(false);
  const box = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (event) => { if (event.key === 'Escape') setOpen(false); };
    const onDown = (event) => { if (box.current && !box.current.contains(event.target)) setOpen(false); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('pointerdown', onDown);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('pointerdown', onDown);
    };
  }, [open]);

  return (
    <div ref={box} className="fixed right-4 bottom-4 z-40 flex flex-col items-end gap-3">
      {open && (
        <section
          role="dialog"
          aria-label="ปรับการแสดงผล"
          className="max-h-[78vh] w-[min(94vw,520px)] overflow-y-auto rounded-card border border-line bg-surface p-4 shadow-lift sm:p-5"
        >
          <div className="mb-3 flex items-start justify-between gap-3">
            <div>
              <h2 className="m-0 font-display text-lg font-bold">ปรับการแสดงผล</h2>
              <p className="m-0 text-sm text-muted">เลือกแบบที่อ่านสบายที่สุด ใช้เฉพาะเครื่องนี้</p>
            </div>
            <button type="button" onClick={() => setOpen(false)} aria-label="ปิด" className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted hover:bg-track hover:text-ink">
              <X size={18} aria-hidden="true" />
            </button>
          </div>
          <DisplayPanel />
        </section>
      )}
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        className="inline-flex min-h-12 items-center gap-2 rounded-[14px] border-2 border-line bg-surface px-4 text-[15px] font-semibold text-ink shadow-raised transition-colors duration-150 hover:bg-track"
      >
        <Type size={18} aria-hidden="true" />ปรับตัวอักษรและสี
      </button>
    </div>
  );
}
