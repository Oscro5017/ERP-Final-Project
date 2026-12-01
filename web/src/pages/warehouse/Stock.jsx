import { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, Calendar, Filter, Package } from 'lucide-react';
import ThaiDateInput from '../../components/ThaiDateInput';
import { api } from '../../lib/api';
import { formatThaiDate, formatThaiDateTime, getLocalDateString } from '../../utils/dateUtils';
import { formatQuantity } from '../../utils/format';

const BALANCES_LIMIT = 200;
const MOVEMENTS_LIMIT = 50;

const MOVEMENT_TYPE_LABELS = {
  receipt: 'รับเข้า',
  shipment: 'ส่งออก',
  application: 'ใช้ในแปลง',
  adjustment: 'ปรับยอด',
};

const MOVEMENT_TYPE_STYLES = {
  receipt: 'bg-emerald-100 text-emerald-700',
  shipment: 'bg-rose-100 text-rose-700',
  application: 'bg-sky-100 text-sky-700',
  adjustment: 'bg-amber-100 text-amber-700',
};

const MOVEMENT_TYPE_OPTIONS = Object.entries(MOVEMENT_TYPE_LABELS);

const SOURCE_TYPE_LABELS = {
  stock_document: 'เอกสาร',
  crop_cycle_harvest: 'เก็บเกี่ยว',
  harvest_entry: 'เก็บเกี่ยว',
  input_application: 'ใช้ปุ๋ย/ยา',
  activity: 'กิจกรรม',
  task: 'งาน',
  stock_waste: 'ของเสีย',
};

function formatSource(item) {
  if (!item.source_type) return '-';
  return [SOURCE_TYPE_LABELS[item.source_type] || item.source_type, item.source_label].filter(Boolean).join(' ');
}

function Stock() {
  const [activeTab, setActiveTab] = useState('movements');

  // Balances state
  const [balances, setBalances] = useState([]);
  const [balancesTotal, setBalancesTotal] = useState(0);
  const [balancesOffset, setBalancesOffset] = useState(0);
  const [balanceProductId, setBalanceProductId] = useState('');
  const [asOfDate, setAsOfDate] = useState('');
  const [balancesLoading, setBalancesLoading] = useState(true);
  const [balancesError, setBalancesError] = useState('');

  // Product lookup for dropdown & movement display
  const [productOptions, setProductOptions] = useState([]);

  // Movements state
  const [movements, setMovements] = useState([]);
  const [movementsTotal, setMovementsTotal] = useState(0);
  const [movementsOffset, setMovementsOffset] = useState(0);
  const [movementProductId, setMovementProductId] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [movementType, setMovementType] = useState('');
  const [includeVoid, setIncludeVoid] = useState(false);
  const [movementsLoading, setMovementsLoading] = useState(false);
  const [movementsError, setMovementsError] = useState('');

  const invalidDateRange = Boolean(fromDate && toDate && fromDate > toDate);

  const loadBalances = useCallback(async ({
    productId = balanceProductId,
    asOf = asOfDate,
    offset = balancesOffset,
  } = {}) => {
    setBalancesLoading(true);
    setBalancesError('');
    try {
      const params = new URLSearchParams({
        limit: String(BALANCES_LIMIT),
        offset: String(offset),
      });
      if (productId) params.set('product_id', String(productId));
      if (asOf) params.set('as_of', asOf);

      const data = await api(`/stock/balances?${params.toString()}`);
      const items = data?.items || [];
      setBalances(items);
      setBalancesTotal(Number(data?.total ?? items.length));

      if (!productId && offset === 0) {
        setProductOptions(items);
      }
    } catch (error) {
      setBalancesError(error.message || 'ไม่สามารถโหลดยอดคงเหลือได้');
    } finally {
      setBalancesLoading(false);
    }
  }, [asOfDate, balanceProductId, balancesOffset]);

  const loadMovements = useCallback(async ({
    productId = movementProductId,
    from = fromDate,
    to = toDate,
    type = movementType,
    voided = includeVoid,
    offset = movementsOffset,
  } = {}) => {
    if (from && to && from > to) {
      setMovementsError('วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด');
      return;
    }

    setMovementsLoading(true);
    setMovementsError('');
    try {
      const params = new URLSearchParams({
        include_void: String(Boolean(voided)),
        limit: String(MOVEMENTS_LIMIT),
        offset: String(offset),
      });
      if (productId) params.set('product_id', String(productId));
      if (from) params.set('from', from);
      if (to) params.set('to', to);
      if (type) params.set('movement_type', type);

      const data = await api(`/stock/movements?${params.toString()}`);
      const items = data?.items || [];
      setMovements(items);
      setMovementsTotal(Number(data?.total ?? items.length));
    } catch (error) {
      setMovementsError(error.message || 'ไม่สามารถโหลดประวัติเคลื่อนไหวได้');
    } finally {
      setMovementsLoading(false);
    }
  }, [fromDate, includeVoid, movementProductId, movementType, movementsOffset, toDate]);

  useEffect(() => {
    if (activeTab === 'balances') {
      loadBalances();
    } else {
      loadMovements();
    }
  }, [activeTab, loadBalances, loadMovements]);

  const handleBalanceFilterSubmit = (event) => {
    event.preventDefault();
    if (balancesOffset !== 0) {
      setBalancesOffset(0);
    } else {
      loadBalances({ offset: 0 });
    }
  };

  const handleClearBalanceFilters = () => {
    setBalanceProductId('');
    setAsOfDate('');
    setBalancesOffset(0);
  };

  const handleMovementFilterSubmit = (event) => {
    event.preventDefault();
    if (invalidDateRange) return;
    if (movementsOffset !== 0) {
      setMovementsOffset(0);
    } else {
      loadMovements({ offset: 0 });
    }
  };

  const handleClearMovementFilters = () => {
    setMovementProductId('');
    setFromDate('');
    setToDate('');
    setMovementType('');
    setIncludeVoid(false);
    setMovementsOffset(0);
  };

  const displayedAsOf = balances[0]?.as_of || asOfDate || getLocalDateString();

  const productById = productOptions.reduce((acc, item) => {
    acc[item.product_id] = item;
    return acc;
  }, {});

  const balancesPageStart = balancesTotal === 0 ? 0 : balancesOffset + 1;
  const balancesPageEnd = Math.min(balancesOffset + balances.length, balancesTotal);

  const movementsPageStart = movementsTotal === 0 ? 0 : movementsOffset + 1;
  const movementsPageEnd = Math.min(movementsOffset + movements.length, movementsTotal);

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-tile bg-farm-100 text-farm-700">
            <Package size={22} />
          </div>
          <div>
            <h1 className="font-display text-[26px] font-bold tracking-[-0.4px] sm:text-[30px]">ประวัติคลัง</h1>
            <p className="text-sm text-slate-500">ดูการเคลื่อนไหวและยอดย้อนหลัง ณ วันที่</p>
          </div>
        </div>

        <div className="inline-flex items-center gap-1 rounded-card border border-slate-200 bg-white p-1 shadow-card">
          <button
            type="button"
            onClick={() => setActiveTab('balances')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'balances'
                ? 'bg-farm-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <Package size={16} />
            ยอดย้อนหลัง
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('movements')}
            className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
              activeTab === 'movements'
                ? 'bg-farm-700 text-white shadow-sm'
                : 'text-slate-600 hover:bg-slate-100'
            }`}
          >
            <ArrowUpDown size={16} />
            ประวัติเคลื่อนไหว
          </button>
        </div>
      </div>

      {activeTab === 'balances' && (
        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-card">
          <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-display font-bold">ยอดคงเหลือ</h2>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-farm-50 px-3 py-1 text-xs font-medium text-farm-800">
                <Calendar size={14} />
                ณ วันที่ {formatThaiDate(displayedAsOf)}
              </span>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              ทั้งหมด {formatQuantity(balancesTotal)} รายการ
            </span>
          </div>

          <form
            onSubmit={handleBalanceFilterSubmit}
            className="grid gap-3 border-b border-line bg-slate-50/70 p-4 md:grid-cols-[1fr_220px_auto_auto] md:items-end"
          >
            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Filter size={13} />
                รายการ
              </span>
              <select
                value={balanceProductId}
                onChange={(event) => {
                  setBalanceProductId(event.target.value);
                  setBalancesOffset(0);
                }}
                className="border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
              >
                <option value="">ทุกรายการ</option>
                {productOptions.map((item) => (
                  <option key={item.product_id} value={String(item.product_id)}>
                    {item.is_masked
                      ? `รายการลำดับ ${item.product_id} (ปิดบัง)`
                      : `${item.product_name} (${item.unit})`}
                  </option>
                ))}
              </select>
            </label>

            <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
              <span className="inline-flex items-center gap-1">
                <Calendar size={13} />
                ยอดคงเหลือ ณ วันที่
              </span>
              <ThaiDateInput
                value={asOfDate}
                onChange={(value) => {
                  setAsOfDate(value);
                  setBalancesOffset(0);
                }}
                label="ยอดคงเหลือ ณ วันที่"
                className="text-sm"
              />
            </label>

            <button
              type="submit"
              disabled={balancesLoading}
              className="px-5 text-sm font-semibold transition disabled:opacity-50 rounded-full min-h-11 inline-flex items-center justify-center bg-primary text-on-primary shadow-raised hover:brightness-110"
            >
              ค้นหา
            </button>

            <button
              type="button"
              onClick={handleClearBalanceFilters}
              disabled={balancesLoading}
              className="border bg-white px-5 text-sm font-medium transition hover:bg-slate-100 disabled:opacity-50 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
            >
              ล้างตัวกรอง
            </button>
          </form>

          {balancesError ? (
            <div className="m-5 bg-rose-50 p-4 text-sm text-low rounded-[18px]" role="alert">
              {balancesError}
            </div>
          ) : balancesLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">กำลังโหลดยอดคงเหลือ...</div>
          ) : balances.length === 0 ? (
            <div className="p-10 text-center">
              <Package className="mx-auto mb-2 text-slate-400" size={24} />
              <p className="font-medium text-slate-700">ไม่พบข้อมูลยอดคงเหลือ</p>
              <p className="mt-1 text-sm text-slate-500">ลองเปลี่ยนตัวกรองรายการหรือวันที่ตรวจสอบ</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="text-[13px] text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">รายการ</th>
                      <th scope="col" className="px-4 py-3 font-semibold">หน่วย</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">จำนวน</th>
                      <th scope="col" className="px-4 py-3 font-semibold">สถานะ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {balances.map((item) => {
                      const isNegative = Boolean(item.negative || Number(item.quantity) < 0);
                      const isZero = !isNegative && Number(item.quantity) === 0;

                      return (
                        <tr key={item.product_id} className="hover:bg-slate-50/70">
                          <td className="px-4 py-3">
                            {item.is_masked ? (
                              <span className="font-mono text-slate-400">
                                {`รายการลำดับ ${item.product_id} (ปิดบัง)`}
                              </span>
                            ) : (
                              <span className="font-medium text-slate-800">{item.product_name}</span>
                            )}
                            {item.decrypt_failed && (
                              <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-xs font-medium text-rose-600">
                                ถอดรหัสไม่สำเร็จ
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-slate-600">{item.unit || '-'}</td>
                          <td
                            className={`px-4 py-3 text-right tabular-nums font-semibold ${
                              isNegative ? 'text-red-600' : 'text-slate-800'
                            }`}
                          >
                            {formatQuantity(item.quantity)}
                          </td>
                          <td className="px-4 py-3">
                            {isNegative ? (
                              <span className="inline-flex rounded-full bg-rose-100 px-3 py-1 text-xs font-semibold text-rose-700">
                                ติดลบ
                              </span>
                            ) : isZero ? (
                              <span className="inline-flex rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
                                หมด
                              </span>
                            ) : (
                              <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-700">
                                ปกติ
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {balancesTotal > BALANCES_LIMIT && (
                <div className="flex flex-col gap-2 border-t border-line px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    แสดง {balancesPageStart}–{balancesPageEnd} จาก {balancesTotal} รายการ
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={balancesOffset === 0 || balancesLoading}
                      onClick={() => setBalancesOffset((prev) => Math.max(0, prev - BALANCES_LIMIT))}
                      className="border px-5 font-medium hover:bg-slate-50 disabled:opacity-40 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
                    >
                      ก่อนหน้า
                    </button>
                    <button
                      type="button"
                      disabled={balancesOffset + BALANCES_LIMIT >= balancesTotal || balancesLoading}
                      onClick={() => setBalancesOffset((prev) => prev + BALANCES_LIMIT)}
                      className="border px-5 font-medium hover:bg-slate-50 disabled:opacity-40 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
                    >
                      ถัดไป
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}

      {activeTab === 'movements' && (
        <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-card">
          <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-2">
              <ArrowUpDown size={18} className="text-farm-700" />
              <h2 className="text-lg font-display font-bold">ประวัติการเคลื่อนไหว</h2>
            </div>
            <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-600">
              ทั้งหมด {formatQuantity(movementsTotal)} รายการ
            </span>
          </div>

          <form
            onSubmit={handleMovementFilterSubmit}
            className="space-y-3 border-b border-line bg-slate-50/70 p-4"
          >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto_auto] xl:items-end">
              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Calendar size={13} />
                  ตั้งแต่วันที่
                </span>
                <ThaiDateInput
                  value={fromDate}
                  onChange={(value) => {
                    setFromDate(value);
                    setMovementsOffset(0);
                  }}
                  label="ตั้งแต่วันที่"
                  className="text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Calendar size={13} />
                  ถึงวันที่
                </span>
                <ThaiDateInput
                  value={toDate}
                  onChange={(value) => {
                    setToDate(value);
                    setMovementsOffset(0);
                  }}
                  label="ถึงวันที่"
                  className="text-sm"
                />
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Filter size={13} />
                  ประเภทการเคลื่อนไหว
                </span>
                <select
                  value={movementType}
                  onChange={(event) => {
                    setMovementType(event.target.value);
                    setMovementsOffset(0);
                  }}
                  className="border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
                >
                  <option value="">ทุกประเภท</option>
                  {MOVEMENT_TYPE_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
                <span className="inline-flex items-center gap-1">
                  <Package size={13} />
                  รายการ
                </span>
                <select
                  value={movementProductId}
                  onChange={(event) => {
                    setMovementProductId(event.target.value);
                    setMovementsOffset(0);
                  }}
                  className="border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
                >
                  <option value="">ทุกรายการ</option>
                  {productOptions.map((item) => (
                    <option key={item.product_id} value={String(item.product_id)}>
                      {item.is_masked
                        ? `รายการลำดับ ${item.product_id} (ปิดบัง)`
                        : `${item.product_name} (${item.unit})`}
                    </option>
                  ))}
                </select>
              </label>

              <button
                type="submit"
                disabled={movementsLoading || invalidDateRange}
                className="px-5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50 rounded-full min-h-11 inline-flex items-center justify-center bg-primary text-on-primary shadow-raised hover:brightness-110"
              >
                กรองข้อมูล
              </button>

              <button
                type="button"
                onClick={handleClearMovementFilters}
                disabled={movementsLoading}
                className="border bg-white px-5 text-sm font-medium transition hover:bg-slate-100 disabled:opacity-50 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
              >
                ล้างตัวกรอง
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={includeVoid}
                  onChange={(event) => {
                    setIncludeVoid(event.target.checked);
                    setMovementsOffset(0);
                  }}
                  className="h-4 w-4 rounded border-slate-300 text-farm-700 focus:ring-farm-600"
                />
                แสดงรายการที่ยกเลิกแล้ว
              </label>

              {invalidDateRange && (
                <p className="text-xs font-medium text-rose-600">
                  วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด
                </p>
              )}
            </div>
          </form>

          {movementsError ? (
            <div className="m-5 bg-rose-50 p-4 text-sm text-low rounded-[18px]" role="alert">
              {movementsError}
            </div>
          ) : movementsLoading ? (
            <div className="p-10 text-center text-sm text-slate-500">กำลังโหลดประวัติเคลื่อนไหว...</div>
          ) : movements.length === 0 ? (
            <div className="p-10 text-center">
              <ArrowUpDown className="mx-auto mb-2 text-slate-400" size={24} />
              <p className="font-medium text-slate-700">ไม่พบประวัติการเคลื่อนไหว</p>
              <p className="mt-1 text-sm text-slate-500">ลองปรับช่วงวันที่หรือประเภทการเคลื่อนไหว</p>
            </div>
          ) : (
            <>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-sm">
                  <thead className="text-[13px] text-muted">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">วันที่</th>
                      <th scope="col" className="px-4 py-3 text-right font-semibold">จำนวน</th>
                      <th scope="col" className="px-4 py-3 font-semibold">ประเภท</th>
                      <th scope="col" className="px-4 py-3 font-semibold">ที่มา</th>
                      <th scope="col" className="px-4 py-3 font-semibold">หมายเหตุ</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line">
                    {movements.map((item) => {
                      const delta = Number(item.quantity_delta ?? 0);
                      const isPositive = delta > 0;
                      const isNegative = delta < 0;
                      const isVoided = Boolean(item.voided);
                      const typeLabel = MOVEMENT_TYPE_LABELS[item.movement_type] || item.movement_type;
                      const typeStyle = MOVEMENT_TYPE_STYLES[item.movement_type] || 'bg-slate-100 text-slate-700';
                      const product = productById[item.product_id];

                      const deltaColorClass = isVoided
                        ? 'text-slate-400 line-through'
                        : isPositive
                          ? 'text-green-600'
                          : isNegative
                            ? 'text-red-600'
                            : 'text-slate-600';

                      return (
                        <tr
                          key={item.id}
                          className={
                            isVoided
                              ? 'bg-slate-50/70 text-slate-400 line-through'
                              : 'hover:bg-slate-50/70'
                          }
                        >
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className={isVoided ? 'text-slate-400 line-through' : 'font-medium text-slate-700'}>
                              {formatThaiDateTime(item.occurred_at)}
                            </div>
                            {product && (
                              <div className={`mt-0.5 text-xs ${product.is_masked ? 'font-mono text-slate-400' : 'text-slate-500'}`}>
                                {product.is_masked ? `รายการลำดับ ${item.product_id} (ปิดบัง)` : `${product.product_name} (${product.unit})`}
                              </div>
                            )}
                          </td>

                          <td className={`whitespace-nowrap px-4 py-3 text-right tabular-nums font-semibold ${deltaColorClass}`}>
                            {isPositive ? `+${formatQuantity(delta)}` : formatQuantity(delta)}
                          </td>

                          <td className="whitespace-nowrap px-4 py-3">
                            <div className="inline-flex flex-wrap items-center gap-1.5">
                              <span
                                className={`inline-flex rounded-full px-3 py-1 text-xs font-semibold ${
                                  isVoided ? 'bg-slate-100 text-slate-400 line-through' : typeStyle
                                }`}
                              >
                                {typeLabel}
                              </span>
                              {isVoided && (
                                <span className="inline-flex rounded-full bg-slate-200/80 px-2 py-0.5 text-xs font-medium text-slate-500 no-underline">
                                  ยกเลิกแล้ว
                                </span>
                              )}
                            </div>
                          </td>

                          <td className={`px-4 py-3 ${isVoided ? 'text-slate-400 line-through' : 'text-slate-600'}`}>
                            {formatSource(item)}
                          </td>

                          <td className="px-4 py-3">
                            {item.note ? (
                              <span
                                className={
                                  item.is_masked
                                    ? `font-mono text-slate-400 ${isVoided ? 'line-through' : ''}`
                                    : isVoided
                                      ? 'text-slate-400 line-through'
                                      : 'text-slate-600'
                                }
                              >
                                {item.note}
                              </span>
                            ) : (
                              <span className="text-slate-400">-</span>
                            )}
                            {item.decrypt_failed && (
                              <span className="ml-2 rounded bg-rose-50 px-1.5 py-0.5 text-xs font-medium text-rose-600">
                                ถอดรหัสไม่สำเร็จ
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {movementsTotal > MOVEMENTS_LIMIT && (
                <div className="flex flex-col gap-2 border-t border-line px-4 py-3 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    แสดง {movementsPageStart}–{movementsPageEnd} จาก {movementsTotal} รายการ
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={movementsOffset === 0 || movementsLoading}
                      onClick={() => setMovementsOffset((prev) => Math.max(0, prev - MOVEMENTS_LIMIT))}
                      className="border px-5 font-medium hover:bg-slate-50 disabled:opacity-40 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
                    >
                      ก่อนหน้า
                    </button>
                    <button
                      type="button"
                      disabled={movementsOffset + MOVEMENTS_LIMIT >= movementsTotal || movementsLoading}
                      onClick={() => setMovementsOffset((prev) => prev + MOVEMENTS_LIMIT)}
                      className="border px-5 font-medium hover:bg-slate-50 disabled:opacity-40 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
                    >
                      ถัดไป
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </section>
      )}
    </div>
  );
}

export default Stock;
