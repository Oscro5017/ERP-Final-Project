// Small C2 building blocks shared by pages. See docs/UI_GUIDE.md section 6.
import { Link } from 'react-router-dom';

/** Page title block: optional small line above, Anuphan 30px title, optional actions on the right. */
export function PageHeader({ eyebrow, title, description, children }) {
  return (
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        {eyebrow && <span className="text-sm text-muted">{eyebrow}</span>}
        <h1 className="m-0 font-display text-[26px] font-bold tracking-[-0.4px] sm:text-[30px]">{title}</h1>
        {description && <p className="m-0 text-sm text-muted">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2.5">{children}</div>}
    </header>
  );
}

/** Surface card: 24px corners, border, card shadow. `as` picks the element (section by default). */
export function Card({ as: Tag = 'section', className = '', children, ...props }) {
  return (
    <Tag className={`rounded-card border border-line bg-surface shadow-card ${className}`} {...props}>
      {children}
    </Tag>
  );
}

/** Card heading row: Anuphan title on the left, optional link on the right. */
export function CardTitle({ children, to, linkLabel, className = '' }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 ${className}`}>
      <h2 className="m-0 font-display text-lg font-bold">{children}</h2>
      {to && <Link to={to} className="shrink-0 text-sm font-semibold text-accent hover:underline">{linkLabel}</Link>}
    </div>
  );
}

const buttonBase = 'inline-flex min-h-11 items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold transition-[background-color,box-shadow,transform] duration-150 active:translate-y-px disabled:cursor-not-allowed disabled:opacity-55';

export const buttonClass = {
  primary: `${buttonBase} bg-primary text-on-primary shadow-raised hover:brightness-110`,
  secondary: `${buttonBase} border border-line bg-surface text-ink shadow-raised hover:bg-track`,
  pill: `${buttonBase} bg-pill text-pill-ink shadow-raised hover:brightness-105`,
  note: `${buttonBase} bg-note-chip text-note-chip-ink shadow-raised hover:brightness-110`,
  /** Secondary button that warns: same shape as secondary, `low` ink, for cancel/void/delete. */
  danger: `${buttonBase} border border-line bg-surface text-low shadow-raised hover:bg-low/10`,
  /** Smaller secondary for actions inside table rows and list cards (40px high). */
  compact: 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[13px] font-semibold text-ink shadow-raised transition-colors duration-150 hover:bg-track disabled:cursor-not-allowed disabled:opacity-55',
  /** Compact primary: the one main action of a list card (e.g. ส่งของ on an order). */
  compactPrimary: 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full bg-primary px-4 text-[13px] font-semibold text-on-primary shadow-raised transition-[filter] duration-150 hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-55',
  /** Compact and warning, for void/delete inside rows. */
  compactDanger: 'inline-flex min-h-10 items-center justify-center gap-1.5 rounded-full border border-line bg-surface px-3.5 text-[13px] font-semibold text-low shadow-raised transition-colors duration-150 hover:bg-low/10 disabled:cursor-not-allowed disabled:opacity-55',
  /** Round icon-only button (40px); give it an aria-label. */
  icon: 'inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-muted transition-colors duration-150 hover:bg-track hover:text-ink disabled:cursor-not-allowed disabled:opacity-55',
  ghost: `${buttonBase} border border-[var(--ghost-border)] bg-transparent text-insight-ink hover:bg-insight-ink/10`,
};

/** Segment bar for shares (crop stages, stock mix). parts: [{ label, value, color }] (color is a CSS colour). */
export function ShareBar({ parts, label, className = 'h-3.5' }) {
  const total = parts.reduce((sum, part) => sum + part.value, 0);
  const summary = parts.map((part) => `${part.label} ${part.value}`).join(', ');
  return (
    <div role="img" aria-label={`${label}: ${summary}`} className={`reveal-x flex gap-[3px] ${className}`}>
      {total === 0
        ? <span className="flex-1 rounded-[5px] bg-track" />
        : parts.filter((part) => part.value > 0).map((part) => (
          <span key={part.label} className="rounded-[5px] transition-[flex-grow] duration-500 ease-out" style={{ flexGrow: part.value, background: part.color }} />
        ))}
    </div>
  );
}

/** Small coloured square + text, for legends. */
export function LegendDot({ color, children }) {
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ background: color }} aria-hidden="true" />
      {children}
    </span>
  );
}

/** Text input / select look: 48px, 16px corners, sunken. Add w-full etc. as needed. */
export const inputClass = 'min-h-12 rounded-input border border-line bg-surface px-4 text-sm text-ink shadow-sunken outline-none transition-colors focus:border-accent disabled:opacity-60';

/** A real <label> around a form control with its caption above. */
export function Field({ label, hint, children, className = '' }) {
  return (
    <label className={`flex flex-col gap-1.5 text-[13px] font-medium text-muted ${className}`}>
      {label}
      {children}
      {hint && <span className="text-xs font-normal">{hint}</span>}
    </label>
  );
}

/** Filter chips (UI_GUIDE 6): options [[value, label]], selected is primary. */
export function ChipGroup({ label, options, value, onChange }) {
  return (
    <div role="group" aria-label={label} className="flex flex-wrap gap-2">
      {options.map(([optionValue, optionLabel]) => {
        const selected = value === optionValue;
        return (
          <button
            key={optionValue}
            type="button"
            aria-pressed={selected}
            onClick={() => onChange(optionValue)}
            className={`inline-flex min-h-[38px] items-center rounded-full px-4 text-sm transition-colors duration-200 ${selected ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'border border-line bg-surface text-ink hover:bg-track'}`}
          >
            {optionLabel}
          </button>
        );
      })}
    </div>
  );
}
