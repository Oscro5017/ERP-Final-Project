import { describe, expect, it } from 'vitest';
import { activityFormSections, needsActualsConfirm } from './activityFormSections';

describe('activityFormSections', () => {
  it('farm work covers crop cycles and stock it uses, with no money', () => {
    for (const kind of ['water', 'fertilize', 'spray', 'cleanup']) {
      expect(activityFormSections(kind)).toMatchObject({ cycles: 'work', items: 'use', costs: false, prices: false, supplier: false, customer: false });
    }
  });

  it('general work may use every part', () => {
    expect(activityFormSections('general')).toMatchObject({ cycles: 'work', items: 'use', costs: true, supplier: true, prices: false });
  });

  it('purchases and sales show stock and money, with their own partner', () => {
    expect(activityFormSections('purchase')).toMatchObject({ items: 'in', stockOnly: true, prices: true, supplier: true, customer: false, costs: false });
    expect(activityFormSections('sale')).toMatchObject({ items: 'out', stockOnly: true, prices: true, supplier: false, customer: true, costs: false });
  });

  it('waste only takes stock out, with a reason', () => {
    expect(activityFormSections('waste')).toMatchObject({ cycles: false, items: 'out', stockOnly: true, wasteReason: true, prices: false, costs: false });
  });
});

describe('needsActualsConfirm', () => {
  const planned = { kind: 'purchase', status: 'pending', is_masked: false, items: [{ item_name: 'ปุ๋ย' }] };

  it('asks for planned work that has figures to confirm', () => {
    expect(needsActualsConfirm(planned)).toBe(true);
    expect(needsActualsConfirm({ ...planned, kind: 'general', items: [], labor_cost: '300' })).toBe(true);
  });

  it('skips finished, masked, system-made or figure-free work', () => {
    expect(needsActualsConfirm({ ...planned, status: 'done' })).toBe(false);
    expect(needsActualsConfirm({ ...planned, is_masked: true })).toBe(false);
    expect(needsActualsConfirm({ ...planned, kind: 'harvest' })).toBe(false);
    expect(needsActualsConfirm({ ...planned, kind: 'water', items: [], labor_cost: null })).toBe(false);
  });
});
