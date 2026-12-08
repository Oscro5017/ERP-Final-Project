import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import CycleCountFields, { blankCounts, countsPayload } from './CycleCountFields';

describe('countsPayload', () => {
  it('sends whole numbers and empty as null', () => {
    expect(countsPayload({ seed_count: '120', plant_count: '', deduct_seeds: true }, null)).toEqual({ seed_count: 120, plant_count: null });
  });

  it('says whether to cut seeds only when the crop names its seed item', () => {
    expect(countsPayload({ seed_count: '60', plant_count: '50', deduct_seeds: false }, { seed_product_id: 4 })).toEqual({
      seed_count: 60, plant_count: 50, deduct_seeds: false,
    });
  });
});

describe('CycleCountFields', () => {
  it('warns when the plants do not fit the free space, and offers the seed cut', () => {
    render(<CycleCountFields counts={{ ...blankCounts, plant_count: '80' }} onChange={vi.fn()} crop={{ seed_product_id: 4 }} free={50} capacity={200} />);
    expect(screen.getByText('เกินที่ว่างของโต๊ะ (ว่าง 50 ต้น)')).toBeInTheDocument();
    expect(screen.getByRole('checkbox', { name: 'ตัดเมล็ดที่เพาะออกจากคลัง' })).toBeChecked();
  });

  it('explains that leaving both empty fills the table', () => {
    render(<CycleCountFields counts={blankCounts} onChange={vi.fn()} crop={null} free={null} capacity={null} />);
    expect(screen.getByText('ถ้าไม่ใส่ทั้งสองช่อง ระบบจะนับว่ารอบนี้ใช้เต็มโต๊ะ')).toBeInTheDocument();
    expect(screen.queryByRole('checkbox')).toBeNull();
  });
});
