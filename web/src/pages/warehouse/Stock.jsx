import { useCallback, useEffect, useState } from 'react';
import { ArrowUpDown, Package } from 'lucide-react';
import { ChipGroup, PageHeader, buttonClass } from '../../components/ui';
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
  receipt: 'bg-green-1 text-accent',
  shipment: 'bg-sand text-sand-ink',
  application: 'bg-track text-ink',
  adjustment: 'bg-warn text-warn-ink',
};

const badge = 'inline-flex whitespace-nowrap rounded-[10px] px-2.5 py-0.5 text-xs font-semibold';
const filterLabel = 'flex flex-col gap-1.5 text-[13px] font-medium text-muted';
const selectClass = 'min-h-12 rounded-input border border-line bg-surface px-4 text-sm text-ink shadow-sunken outline-none focus:border-accent';

/** Movements entered without a time come back as midnight: show the date alone for those. */
function formatMovementTime(value) {
  if (!value) return '-';
  const date = new Date(value);
  if (!Number.isNaN(date.getTime()) && date.getHours() === 0 && date.getMinutes() === 0) {
    return formatThaiDate(value);
  }
  return formatThaiDateTime(value);
}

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
    <div className="flex flex-col gap-5">
      <PageHeader title="ประวัติคลัง" description="ดูการเคลื่อนไหวและยอดย้อนหลัง ณ วันที่">
        <ChipGroup
          label="มุมมอง"
          value={activeTab}
          onChange={setActiveTab}
          options={[['movements', 'ประวัติเคลื่อนไหว'], ['balances', 'ยอดย้อนหลัง']]}
        />
      </PageHeader>

      {activeTab === 'balances' && (
        <section className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="font-display text-lg font-bold">ยอดคงเหลือ</h2>
              <span className="text-sm text-muted">
                ณ วันที่ {formatThaiDate(displayedAsOf)}
              </span>
            </div>
            <span className="text-[13px] text-muted">
              ทั้งหมด {formatQuantity(balancesTotal)} รายการ
            </span>
          </div>

          <form
            onSubmit={handleBalanceFilterSubmit}
            className="grid gap-3 border-b border-line p-5 md:grid-cols-[1fr_220px_auto_auto] md:items-end"
          >
            <label className={filterLabel}>
              รายการ
              <select
                value={balanceProductId}
                onChange={(event) => {
                  setBalanceProductId(event.target.value);
                  setBalancesOffset(0);
                }}
                className={selectClass}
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

            <label className={filterLabel}>
              ยอดคงเหลือ ณ วันที่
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
              className={buttonClass.primary}
            >
              ค้นหา
            </button>

            <button
              type="button"
              onClick={handleClearBalanceFilters}
              disabled={balancesLoading}
              className={buttonClass.secondary}
            >
              ล้างตัวกรอง
            </button>
          </form>

          {balancesError ? (
            <div className="m-5 rounded-[18px] bg-rose-100 p-4 text-sm text-low" role="alert">
              {balancesError}
            </div>
          ) : balancesLoading ? (
            <div className="p-10 text-center text-sm text-muted">กำลังโหลดยอดคงเหลือ...</div>
          ) : balances.length === 0 ? (
            <div className="p-10 text-center">
              <Package className="mx-auto mb-2 text-muted" size={24} aria-hidden="true" />
              <p className="font-semibold">ไม่พบข้อมูลยอดคงเหลือ</p>
              <p className="mt-1 text-sm text-muted">ลองเปลี่ยนตัวกรองรายการหรือวันที่ตรวจสอบ</p>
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
                        <tr key={item.product_id} className="hover:bg-track/40">
                          <td className="px-4 py-3">
                            {item.is_masked ? (
                              <span className="font-mono text-muted">
                                {`รายการลำดับ ${item.product_id} (ปิดบัง)`}
                              </span>
                            ) : (
                              <span className="font-medium">{item.product_name}</span>
                            )}
                            {item.decrypt_failed && (
                              <span className={`ml-2 ${badge} bg-rose-100 text-low`}>
                                ถอดรหัสไม่สำเร็จ
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-3 text-muted">{item.unit || '-'}</td>
                          <td
                            className={`px-4 py-3 text-right tabular-nums font-semibold ${
                              isNegative ? 'text-low' : ''
                            }`}
                          >
                            {formatQuantity(item.quantity)}
                          </td>
                          <td className="px-4 py-3">
                            {isNegative ? (
                              <span className={`${badge} bg-rose-100 text-low`}>
                                ติดลบ
                              </span>
                            ) : isZero ? (
                              <span className={`${badge} bg-track text-muted`}>
                                หมด
                              </span>
                            ) : (
                              <span className={`${badge} bg-green-1 text-accent`}>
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
                <div className="flex flex-col gap-2 border-t border-line px-5 py-3 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    แสดง {balancesPageStart}–{balancesPageEnd} จาก {balancesTotal} รายการ
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={balancesOffset === 0 || balancesLoading}
                      onClick={() => setBalancesOffset((prev) => Math.max(0, prev - BALANCES_LIMIT))}
                      className={buttonClass.secondary}
                    >
                      ก่อนหน้า
                    </button>
                    <button
                      type="button"
                      disabled={balancesOffset + BALANCES_LIMIT >= balancesTotal || balancesLoading}
                      onClick={() => setBalancesOffset((prev) => prev + BALANCES_LIMIT)}
                      className={buttonClass.secondary}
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
        <section className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
          <div className="flex flex-col gap-3 border-b border-line p-5 sm:flex-row sm:items-center sm:justify-between">
            <h2 className="font-display text-lg font-bold">ประวัติการเคลื่อนไหว</h2>
            <span className="text-[13px] text-muted">
              ทั้งหมด {formatQuantity(movementsTotal)} รายการ
            </span>
          </div>

          <form
            onSubmit={handleMovementFilterSubmit}
            className="space-y-3 border-b border-line p-5"
          >
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-[1fr_1fr_1fr_1fr_auto_auto] xl:items-end">
              <label className={filterLabel}>
                ตั้งแต่วันที่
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

              <label className={filterLabel}>
                ถึงวันที่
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

              <label className={filterLabel}>
                ประเภทการเคลื่อนไหว
                <select
                  value={movementType}
                  onChange={(event) => {
                    setMovementType(event.target.value);
                    setMovementsOffset(0);
                  }}
                  className={selectClass}
                >
                  <option value="">ทุกประเภท</option>
                  {MOVEMENT_TYPE_OPTIONS.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </select>
              </label>

              <label className={filterLabel}>
                รายการ
                <select
                  value={movementProductId}
                  onChange={(event) => {
                    setMovementProductId(event.target.value);
                    setMovementsOffset(0);
                  }}
                  className={selectClass}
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
                className={buttonClass.primary}
              >
                กรองข้อมูล
              </button>

              <button
                type="button"
                onClick={handleClearMovementFilters}
                disabled={movementsLoading}
                className={buttonClass.secondary}
              >
                ล้างตัวกรอง
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="inline-flex min-h-11 cursor-pointer items-center gap-2.5 text-sm">
                <input
                  type="checkbox"
                  checked={includeVoid}
                  onChange={(event) => {
                    setIncludeVoid(event.target.checked);
                    setMovementsOffset(0);
                  }}
                />
                แสดงรายการที่ยกเลิกแล้ว
              </label>

              {invalidDateRange && (
                <p className="text-[13px] font-medium text-low">
                  วันที่เริ่มต้นต้องไม่อยู่หลังวันที่สิ้นสุด
                </p>
              )}
            </div>
          </form>

          {movementsError ? (
            <div className="m-5 rounded-[18px] bg-rose-100 p-4 text-sm text-low" role="alert">
              {movementsError}
            </div>
          ) : movementsLoading ? (
            <div className="p-10 text-center text-sm text-muted">กำลังโหลดประวัติเคลื่อนไหว...</div>
          ) : movements.length === 0 ? (
            <div className="p-10 text-center">
              <ArrowUpDown className="mx-auto mb-2 text-muted" size={24} aria-hidden="true" />
              <p className="font-semibold">ไม่พบประวัติการเคลื่อนไหว</p>
              <p className="mt-1 text-sm text-muted">ลองปรับช่วงวันที่หรือประเภทการเคลื่อนไหว</p>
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
                      const typeStyle = MOVEMENT_TYPE_STYLES[item.movement_type] || 'bg-track text-ink';
                      const product = productById[item.product_id];

                      const deltaColorClass = isVoided
                        ? 'line-through'
                        : isPositive
                          ? 'text-accent'
                          : isNegative
                            ? 'text-low'
                            : 'text-muted';

                      return (
                        <tr
                          key={item.id}
                          data-focus={`stock_movements-${item.id}`}
                          className={
                            isVoided
                              ? 'text-muted'
                              : 'hover:bg-track/40'
                          }
                        >
                          <td className="whitespace-nowrap px-4 py-3">
                            <div className={isVoided ? 'line-through' : 'font-medium'}>
                              {formatMovementTime(item.occurred_at)}
                            </div>
                            {product && (
                              <div className={`mt-0.5 text-xs text-muted ${product.is_masked ? 'font-mono' : ''}`}>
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
                                className={`${badge} ${isVoided ? 'bg-track text-muted line-through' : typeStyle}`}
                              >
                                {typeLabel}
                              </span>
                              {isVoided && (
                                <span className={`${badge} bg-rose-100 text-low`}>
                                  ยกเลิกแล้ว
                                </span>
                              )}
                            </div>
                          </td>

                          <td className={`px-4 py-3 ${isVoided ? 'line-through' : 'text-muted'}`}>
                            {formatSource(item)}
                          </td>

                          <td className="px-4 py-3">
                            {item.note ? (
                              <span
                                className={
                                  item.is_masked
                                    ? `font-mono text-muted ${isVoided ? 'line-through' : ''}`
                                    : isVoided
                                      ? 'line-through'
                                      : 'text-muted'
                                }
                              >
                                {item.note}
                              </span>
                            ) : (
                              <span className="text-muted">-</span>
                            )}
                            {item.decrypt_failed && (
                              <span className={`ml-2 ${badge} bg-rose-100 text-low`}>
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
                <div className="flex flex-col gap-2 border-t border-line px-5 py-3 text-[13px] text-muted sm:flex-row sm:items-center sm:justify-between">
                  <span>
                    แสดง {movementsPageStart}–{movementsPageEnd} จาก {movementsTotal} รายการ
                  </span>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      disabled={movementsOffset === 0 || movementsLoading}
                      onClick={() => setMovementsOffset((prev) => Math.max(0, prev - MOVEMENTS_LIMIT))}
                      className={buttonClass.secondary}
                    >
                      ก่อนหน้า
                    </button>
                    <button
                      type="button"
                      disabled={movementsOffset + MOVEMENTS_LIMIT >= movementsTotal || movementsLoading}
                      onClick={() => setMovementsOffset((prev) => prev + MOVEMENTS_LIMIT)}
                      className={buttonClass.secondary}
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
