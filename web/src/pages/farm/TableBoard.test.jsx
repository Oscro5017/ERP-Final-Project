// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GroupedBoard, TableTile } from './TableBoard';

afterEach(cleanup);

const TODAY = '2026-12-19';
const table = (id, group, readyOn = null) => ({
  id,
  table_number: id,
  cycles: [],
  view: { group, stage: null, growing: readyOn ? [{ id: id * 10, expected_ready_on: readyOn }] : [] },
});

const tables = [
  table(1, 'nursery', '2026-12-25'),
  table(2, 'nursery', '2026-12-26'),
  table(16, 'ready', '2026-12-08'),
  table(30, 'empty'),
];
const workOf = (id) => (id === 1 ? { overdue: 2 } : undefined);

describe('GroupedBoard', () => {
  it('puts the tables that need a look first: ready to harvest, or with late work', () => {
    render(<GroupedBoard tables={tables} workOf={workOf} today={TODAY} order="number" onOpen={() => {}} />);
    const strip = within(screen.getByRole('region', { name: /ต้องดูก่อน/ }));
    expect(strip.getByRole('button', { name: /โต๊ะ 16 พร้อมเก็บ/ })).toBeTruthy();
    expect(strip.getByRole('button', { name: /โต๊ะ 1 ค้าง 2 งาน/ })).toBeTruthy();
    expect(strip.queryByRole('button', { name: /โต๊ะ 2/ })).toBeNull();
    expect(strip.queryByRole('button', { name: /โต๊ะ 30/ })).toBeNull();
  });

  it('shows one section per stage, ready first, and leaves out stages with no table', () => {
    render(<GroupedBoard tables={tables} workOf={workOf} today={TODAY} order="number" onOpen={() => {}} />);
    const headings = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent.replace(/\s+/g, ' ').trim());
    expect(headings).toEqual(['ต้องดูก่อน 2 โต๊ะ', 'พร้อมเก็บ 1 โต๊ะ', 'อนุบาล 2 โต๊ะ', 'ว่าง 1 โต๊ะ']);
  });

  it('opens a table from the first row or from its tile', () => {
    const onOpen = vi.fn();
    render(<GroupedBoard tables={tables} workOf={workOf} today={TODAY} order="number" onOpen={onOpen} />);
    // the same table is in the first row and in its stage section: either opens it
    const [fromRow, fromTile] = screen.getAllByRole('button', { name: /โต๊ะ 16 พร้อมเก็บ/ });
    fireEvent.click(fromRow);
    expect(onOpen).toHaveBeenLastCalledWith(16);
    onOpen.mockClear();
    fireEvent.click(fromTile);
    expect(onOpen).toHaveBeenLastCalledWith(16);
    fireEvent.click(screen.getByRole('button', { name: 'โต๊ะ 2 อนุบาล อีก 7 วัน' }));
    expect(onOpen).toHaveBeenLastCalledWith(2);
  });

  it('says nothing about attention when no table needs it', () => {
    render(<GroupedBoard tables={[table(2, 'nursery', '2026-12-26')]} workOf={() => undefined} today={TODAY} order="number" onOpen={() => {}} />);
    expect(screen.queryByRole('region', { name: /ต้องดูก่อน/ })).toBeNull();
  });
});

describe('TableTile', () => {
  it('is named by what it shows, so voice control and screen readers agree', () => {
    render(<TableTile table={tables[0]} work={{ overdue: 2 }} today={TODAY} onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: 'โต๊ะ 1 อนุบาล อีก 6 วัน ค้าง 2 งาน' })).toBeTruthy();
  });

  it('flags a harvest that is past due in words, not only colour', () => {
    render(<TableTile table={tables[2]} work={undefined} today={TODAY} onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: /โต๊ะ 16 พร้อมเก็บ เลยมา 11 วัน/ })).toBeTruthy();
  });

  it('an empty table says "ว่าง"', () => {
    render(<TableTile table={tables[3]} work={undefined} today={TODAY} onOpen={() => {}} />);
    expect(screen.getByRole('button', { name: 'โต๊ะ 30 ว่าง' })).toBeTruthy();
  });
});
