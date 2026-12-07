export const cropCycleStatuses = [
  { value: 'nursery', label: 'อนุบาล' },
  { value: 'bushed', label: 'สร้างพุ่ม' },
  { value: 'ready_to_harvest', label: 'พร้อมเก็บเกี่ยว' },
  { value: 'harvested', label: 'เก็บเกี่ยวแล้ว' },
  { value: 'empty', label: 'ว่าง' },
];

export const cropCycleStatusLabels = {
  ...Object.fromEntries(cropCycleStatuses.map(({ value, label }) => [value, label])),
  harvesting: 'กำลังเก็บเกี่ยว',
};

/** Statuses of a cycle that still occupies its table. */
export const ACTIVE_CYCLE_STATUSES = ['nursery', 'bushed', 'ready_to_harvest', 'harvesting'];

/** How far along a status is, so a table with several crops shows its most advanced one. */
export const stageRank = { nursery: 1, bushed: 2, ready_to_harvest: 3, harvesting: 3 };

/** Table tile colours (UI_GUIDE 2): background and text as CSS colours. Empty tables are dashed. */
export const stageColors = {
  nursery: { bg: 'var(--green-1)', ink: 'var(--ink)' },
  bushed: { bg: 'var(--green-2)', ink: 'var(--on-green-2)' },
  ready_to_harvest: { bg: 'var(--accent)', ink: 'var(--on-accent)' },
  harvesting: { bg: 'var(--accent)', ink: 'var(--on-accent)' },
};
