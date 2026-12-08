import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ConfirmActualsDialog from './ConfirmActualsDialog';
import { api } from '../../lib/api';

vi.mock('../../lib/api', () => ({ api: vi.fn() }));

const purchase = {
  id: 7, kind: 'purchase', status: 'pending', is_masked: false,
  items: [{ id: 1, item_name: 'ปุ๋ยหมัก', quantity: '10', unit: 'kg', product_id: 3, unit_price: '25' }],
  labor_cost: null, worker_count: null, extra_cost: null,
};

const sentBody = () => JSON.parse(api.mock.calls[0][1].body);

beforeEach(() => {
  vi.clearAllMocks();
  api.mockResolvedValue({ id: 7, status: 'done' });
});

describe('ConfirmActualsDialog', () => {
  it('keeps the plan when nothing is changed', async () => {
    const onDone = vi.fn();
    render(<ConfirmActualsDialog activity={purchase} onCancel={vi.fn()} onDone={onDone} />);
    expect(screen.getByLabelText('จำนวนจริง ปุ๋ยหมัก')).toHaveValue(10);
    expect(screen.getByLabelText('ราคาจริง ปุ๋ยหมัก')).toHaveValue(25);
    await userEvent.click(screen.getByRole('button', { name: 'ยืนยันว่าทำเสร็จ' }));

    expect(api.mock.calls[0][0]).toBe('/activities/7/status');
    const body = sentBody();
    expect(body.status).toBe('done');
    expect(body.items).toBeUndefined();
    expect(body.labor_cost).toBeUndefined();
    expect(onDone).toHaveBeenCalled();
  });

  it('sends the real quantity and price when they differ', async () => {
    render(<ConfirmActualsDialog activity={purchase} onCancel={vi.fn()} onDone={vi.fn()} />);
    const quantity = screen.getByLabelText('จำนวนจริง ปุ๋ยหมัก');
    await userEvent.clear(quantity);
    await userEvent.type(quantity, '12');
    const price = screen.getByLabelText('ราคาจริง ปุ๋ยหมัก');
    await userEvent.clear(price);
    await userEvent.type(price, '24');
    await userEvent.click(screen.getByRole('button', { name: 'ยืนยันว่าทำเสร็จ' }));

    expect(sentBody().items).toEqual([{ item_name: 'ปุ๋ยหมัก', quantity: '12', unit: 'kg', product_id: 3, unit_price: '24' }]);
  });

  it('asks general work for the real labor cost and sends only what changed', async () => {
    const general = { ...purchase, kind: 'general', items: [], labor_cost: '300', worker_count: 2 };
    render(<ConfirmActualsDialog activity={general} onCancel={vi.fn()} onDone={vi.fn()} />);
    expect(screen.queryByLabelText(/ราคาจริง/)).toBeNull();
    const labor = screen.getByLabelText('ค่าแรงจริง (บาท)');
    await userEvent.clear(labor);
    await userEvent.type(labor, '450');
    await userEvent.click(screen.getByRole('button', { name: 'ยืนยันว่าทำเสร็จ' }));

    expect(sentBody()).toMatchObject({ status: 'done', labor_cost: 450 });
    expect(sentBody().worker_count).toBeUndefined();
  });
});
