import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ActivityForm from './ActivityForm';
import { api } from '../../lib/api';
import { fetchAll } from '../../lib/lookups';

vi.mock('../../lib/api', () => ({ api: vi.fn() }));
vi.mock('../../lib/lookups', () => ({ fetchAll: vi.fn() }));

const compost = { id: 3, name: 'ปุ๋ยหมัก', unit: 'kg', on_hand: 4 };
const cycles = [{ id: 1, status: 'nursery', cycle_code: '250101', table: { table_number: 1 }, crop_type: { name: 'กรีนโอ๊ค' } }];
const emptyPreview = { targets: [], stock: [], not_linked: [], unit_mismatch: [], expenses: [], expense_total: null, income: [], income_total: null };

beforeEach(() => {
  vi.clearAllMocks();
  fetchAll.mockResolvedValue([{ id: 5, name: 'ร้านปุ๋ยสมชาย', is_active: true }]);
  api.mockImplementation(async (path, options) => {
    if (path.startsWith('/products')) return { items: [compost] };
    if (path === '/customers') return [{ id: 8, name: 'ร้านอาหารประจำ' }];
    if (path === '/activities/preview') return emptyPreview;
    if (path === '/activities' && options?.method === 'POST') return { id: 1, status: 'done' };
    throw new Error(`unexpected ${path}`);
  });
});

const renderForm = () => {
  const onSaved = vi.fn();
  render(<ActivityForm editingId={null} initialDate="2026-12-08" cycles={cycles} onCancel={vi.fn()} onSaved={onSaved} />);
  return onSaved;
};

const posted = () => JSON.parse(api.mock.calls.find(([path, options]) => path === '/activities' && options?.method === 'POST')[1].body);

describe('ActivityForm sections by kind', () => {
  it('farm work shows crop cycles and stock, but no money', async () => {
    renderForm();
    await userEvent.click(await screen.findByRole('button', { name: 'รดน้ำ' }));
    expect(screen.getByText('รอบปลูกที่ทำงานนี้')).toBeInTheDocument();
    expect(screen.queryByLabelText('ค่าแรง (บาท)')).toBeNull();
    expect(screen.queryByLabelText(/ซื้อจาก|ลูกค้า/)).toBeNull();
  });

  it('general work shows labor and who was paid', async () => {
    renderForm();
    expect(await screen.findByLabelText('ค่าแรง (บาท)')).toBeInTheDocument();
    expect(screen.getByLabelText('จ่ายเงินให้ (ไม่บังคับ)')).toBeInTheDocument();
  });

  it('a purchase sends the supplier and unit prices, with no labor', async () => {
    const onSaved = renderForm();
    await userEvent.click(await screen.findByRole('button', { name: 'ซื้อของเข้า' }));
    expect(screen.queryByLabelText('ค่าแรง (บาท)')).toBeNull();
    await userEvent.selectOptions(screen.getByLabelText('ซื้อจาก (ผู้ขาย)'), '5');
    await userEvent.click(screen.getByRole('button', { name: /เพิ่มของที่ซื้อ/ }));
    const product = screen.getByRole('combobox', { name: 'ของที่ใช้' });
    expect(screen.queryByRole('option', { name: /พิมพ์ชื่อเอง/ })).toBeNull();
    await userEvent.selectOptions(product, '3');
    await userEvent.type(screen.getByLabelText('จำนวน'), '10');
    await userEvent.type(screen.getByLabelText('ราคาต่อหน่วย'), '25');
    await userEvent.click(screen.getByRole('checkbox', { name: /ทำเสร็จแล้ว/ }));
    await userEvent.click(screen.getByRole('button', { name: 'บันทึก' }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    expect(posted()).toMatchObject({
      kind: 'purchase', status: 'done', supplier_id: 5, customer_id: null, labor_cost: null,
      items: [{ item_name: 'ปุ๋ยหมัก', quantity: '10', unit: 'kg', product_id: 3, unit_price: '25' }],
    });
  });

  it('waste asks for a reason and has no crop cycles or money', async () => {
    renderForm();
    await userEvent.click(await screen.findByRole('button', { name: 'ทิ้ง/ของเสีย' }));
    expect(screen.getByRole('group', { name: 'เหตุผลที่ทิ้ง' })).toBeInTheDocument();
    expect(screen.queryByText('รอบปลูกที่ทำงานนี้')).toBeNull();
    expect(screen.queryByLabelText('ค่าแรง (บาท)')).toBeNull();
    expect(screen.queryByLabelText('ราคาต่อหน่วย')).toBeNull();
  });
});
