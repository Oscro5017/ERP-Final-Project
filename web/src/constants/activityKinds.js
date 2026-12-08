import { Droplets, FlaskConical, PackageOpen, Scissors, Shovel, Sparkles, Sprout, Wrench } from 'lucide-react';

// Kind tag and icon. Fertilizer/spray use sand (inputs), stock alerts use warn, the rest sage (UI_GUIDE 6).
export const ACTIVITY_KINDS = {
  nursery: { label: 'เพาะเมล็ด', icon: Sprout },
  transplant: { label: 'ย้ายปลูก', icon: Shovel },
  harvest: { label: 'เก็บเกี่ยว', icon: Scissors },
  fertilize: { label: 'ให้ปุ๋ย', icon: FlaskConical, tone: 'input' },
  spray: { label: 'พ่นยา', icon: Droplets, tone: 'input' },
  cleanup: { label: 'ทำความสะอาด', icon: Sparkles },
  stock_alert: { label: 'ของใกล้หมด', icon: PackageOpen, tone: 'alert' },
  order_planting: { label: 'ปลูกตามออเดอร์', icon: Sprout },
  general: { label: 'งานทั่วไป', icon: Wrench },
};

/** The kind entry of an activity (or of a bare kind string), falling back to general work. */
export const activityKindOf = (taskOrKind) => {
  const kind = typeof taskOrKind === 'string' ? taskOrKind : taskOrKind?.kind;
  return ACTIVITY_KINDS[kind] || ACTIVITY_KINDS.general;
};

export const activityToneClass = {
  input: 'bg-sand text-sand-ink',
  alert: 'bg-warn text-warn-ink',
  default: 'bg-green-1 text-accent',
};

/** Tag colours for a kind entry. */
export const toneOf = (kind) => activityToneClass[kind.tone || 'default'];
