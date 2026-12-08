// Which parts of the activity form each kind uses, and when "done" should ask for actual figures.

// Kinds the owner records by hand, in the order the form offers them; the rest the system makes.
export const EDITABLE_KINDS = ['general', 'water', 'fertilize', 'spray', 'cleanup', 'purchase', 'sale', 'waste'];
export const TRADE_KINDS = ['purchase', 'sale'];
const FARM_WORK = ['water', 'fertilize', 'spray', 'cleanup'];

export const WASTE_REASONS = [
  ['spoiled', 'เน่า/เสีย'],
  ['expired', 'หมดอายุ'],
  ['damaged', 'เสียหาย'],
  ['pest', 'แมลง/โรค'],
  ['other', 'อื่น ๆ'],
];

/**
 * Sections of the form for a kind.
 * - cycles: false | 'work' (crop cycles the work covers) | 'source' (optional, where the produce came from or goes)
 * - items: 'use' (taken from stock) | 'in' (received) | 'out' (sold or thrown away)
 * - stockOnly: every row must be a stock item
 * - prices, costs, supplier, customer, wasteReason: show that part
 */
export function activityFormSections(kind) {
  const base = { cycles: 'work', items: 'use', stockOnly: false, prices: false, costs: false, supplier: false, customer: false, wasteReason: false };
  if (FARM_WORK.includes(kind)) return base;
  if (kind === 'purchase') return { ...base, cycles: 'source', items: 'in', stockOnly: true, prices: true, supplier: true };
  if (kind === 'sale') return { ...base, cycles: 'source', items: 'out', stockOnly: true, prices: true, customer: true };
  if (kind === 'waste') return { ...base, cycles: false, items: 'out', stockOnly: true, wasteReason: true };
  // General work may use every part: farm, stock, money and who was paid.
  return { ...base, costs: true, supplier: true };
}

const hasValue = (value) => value !== null && value !== undefined && value !== '';

/** True when marking this planned activity done should first ask for the real figures. */
export function needsActualsConfirm(activity) {
  if (!activity || activity.status === 'done' || activity.is_masked) return false;
  if (!EDITABLE_KINDS.includes(activity.kind)) return false;
  return activity.items.length > 0 || ['labor_cost', 'worker_count', 'extra_cost'].some((field) => hasValue(activity[field]));
}
