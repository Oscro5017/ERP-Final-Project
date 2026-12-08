import { Lock } from 'lucide-react';

/** Shows a value, or a lock chip with a shortened token when it is ciphertext the current user may not read (UI_GUIDE 7). */
function MaskedText({ value, isMasked, fallback = '-', className = '', strikethrough = false }) {
  if (value === null || value === undefined || value === '') {
    return <span className={className}>{fallback}</span>;
  }
  const text = String(value);
  if (!isMasked) {
    return (
      <span className={`${strikethrough ? 'line-through' : ''} ${className}`}>
        {text}
      </span>
    );
  }
  const shortened = text.length > 12 ? `${text.slice(0, 6)}…${text.slice(-4)}` : text;
  return (
    <span
      title="ข้อมูลถูกปิดไว้สำหรับนักพัฒนา"
      className={`inline-flex max-w-56 items-center gap-1 rounded-lg bg-track px-2 py-0.5 font-mono text-xs text-muted select-none ${strikethrough ? 'line-through' : ''} ${className}`}
    >
      <Lock size={12} aria-hidden="true" className="shrink-0" />
      <span className="sr-only">ข้อมูลถูกปิด</span>
      <span className="truncate" aria-hidden="true">{shortened}</span>
    </span>
  );
}

export default MaskedText;
