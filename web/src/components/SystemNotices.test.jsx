import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import SystemNotices from './SystemNotices';
import { SYSTEM_EVENT } from '../lib/api';
import { clearFreshAuto, markFreshAuto } from '../lib/freshAuto';

const undoable = { status: 'available', items: ['ยกเลิกรายรับที่ลงให้ 1 รายการ', 'เปิดออเดอร์กลับเป็นเปิดอยู่'], kept: [], reason: null };
const event = { id: 7, title: 'ระบบจัดการให้แล้ว', summary: ['ตัดสต็อกเมล็ด 2 ถุง', 'สร้างงาน 4 รายการ'], status: 'ok', link: '/tasks', undo: undoable };
const calls = [];

vi.mock('../lib/api', async (importOriginal) => {
  const actual = await importOriginal();
  return {
    ...actual,
    api: vi.fn(async (path, options) => {
      calls.push([options?.method || 'GET', path]);
      if (options?.method === 'POST') return { ...event, undo: { status: 'done', items: [], kept: [], reason: null } };
      return path.startsWith('/system-events/') ? event : [];
    }),
  };
});

const announce = async () => {
  await act(async () => { window.dispatchEvent(new CustomEvent(SYSTEM_EVENT, { detail: { id: 7 } })); });
};

const setup = () => render(<MemoryRouter><SystemNotices /></MemoryRouter>);

describe('SystemNotices', () => {
  beforeEach(() => { clearFreshAuto(); localStorage.clear(); calls.length = 0; event.undo = undoable; });

  it('shows a result dialog listing what the system did after a fresh auto choice', async () => {
    setup();
    markFreshAuto();
    await announce();
    const dialog = await screen.findByRole('dialog', { name: event.title });
    expect(dialog).toHaveTextContent('ตัดสต็อกเมล็ด 2 ถุง');
    expect(dialog).toHaveTextContent('สร้างงาน 4 รายการ');
    await userEvent.setup().click(screen.getByRole('button', { name: 'เข้าใจแล้ว' }));
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('keeps the small notice when the choice was remembered', async () => {
    setup();
    await announce();
    expect(await screen.findByRole('status')).toHaveTextContent('ตัดสต็อกเมล็ด 2 ถุง');
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('uses the dialog only once per fresh choice', async () => {
    setup();
    markFreshAuto();
    await announce();
    await screen.findByRole('dialog');
    await userEvent.setup().click(screen.getByRole('button', { name: 'เข้าใจแล้ว' }));
    await announce();
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('asks first, then takes back the extras and says so', async () => {
    const user = userEvent.setup();
    setup();
    markFreshAuto();
    await announce();
    await user.click(await screen.findByRole('button', { name: 'ย้อนกลับ' }));
    const confirm = screen.getByRole('alertdialog', { name: 'ยืนยันการย้อนกลับ' });
    expect(confirm).toHaveTextContent('ยกเลิกรายรับที่ลงให้ 1 รายการ');
    expect(calls).not.toContainEqual(['POST', '/system-events/7/undo']);
    await user.click(within(confirm).getByRole('button', { name: 'ย้อนกลับ' }));
    expect(await screen.findByRole('status')).toHaveTextContent('ย้อนกลับสิ่งที่ระบบทำเพิ่มให้แล้ว');
    expect(calls).toContainEqual(['POST', '/system-events/7/undo']);
    expect(screen.queryByRole('button', { name: 'ย้อนกลับ' })).toBeNull();
  });

  it('shows what stays and no undo button when nothing can be taken back', async () => {
    event.undo = { status: 'blocked', items: [], kept: ['งานที่เริ่มทำหรือเสร็จแล้ว 1 รายการ คงไว้'], reason: 'สิ่งที่ระบบทำให้ถูกใช้งานต่อไปแล้ว จึงย้อนกลับไม่ได้' };
    setup();
    markFreshAuto();
    await announce();
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('ย้อนกลับไม่ได้');
    expect(within(dialog).queryByRole('button', { name: /ย้อนกลับ/ })).toBeNull();
  });
});
