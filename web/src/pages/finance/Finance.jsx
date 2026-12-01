import { useCallback, useEffect, useRef, useState } from 'react';
import { Ban, Calendar, Lock, Pencil, Plus } from 'lucide-react';
import { Card, Field, LegendDot, PageHeader, ShareBar, buttonClass, inputClass } from '../../components/ui';
import Modal from '../../components/Modal';
import ThaiDateInput from '../../components/ThaiDateInput';
import Toast from '../../components/Toast';
import { api, getRole } from '../../lib/api';
import { formatThaiDate, getLocalDateString } from '../../utils/dateUtils';
import { formatMoney } from '../../utils/format';
import { MASKED_NUMBER, MASKED_TEXT, readAmount } from '../../utils/masking';

const PAGE_LIMIT = 50;

const CATEGORIES = [
  'sale',
  'purchase',
  'labor',
  'utilities',
  'equipment',
  'transport',
  'other',
];

const CATEGORY_LABELS = {
  sale: 'ขาย',
  purchase: 'ซื้อวัตถุดิบ',
  labor: 'ค่าแรง',
  utilities: 'สาธารณูปโภค',
  equipment: 'อุปกรณ์',
  transport: 'ค่าขนส่ง',
  other: 'อื่นๆ',
};

const DIRECTION_LABELS = {
  income: 'รายรับ',
  expense: 'รายจ่าย',
};

function getDefaultDateRange() {
  const now = new Date();
  const firstOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  return {
    from: getLocalDateString(firstOfMonth),
    to: getLocalDateString(now),
  };
}

function createEmptyForm() {
  return {
    entry_date: getLocalDateString(),
    direction: 'expense',
    category: 'other',
    amount: '',
    description: '',
  };
}

function MaskedIndicator({ label = MASKED_NUMBER }) {
  return <span title="ปิดไว้สำหรับนักพัฒนา">{label}</span>;
}

// Period chips: each sets the date range; 'custom' is shown when the range matches none of them.
const PERIODS = [['month', 'เดือนนี้'], ['quarter', '3 เดือน'], ['year', 'ปีนี้']];

function periodRange(key, now = new Date()) {
  const today = getLocalDateString(now);
  if (key === 'quarter') return { from: getLocalDateString(new Date(now.getFullYear(), now.getMonth() - 2, 1)), to: today };
  if (key === 'year') return { from: getLocalDateString(new Date(now.getFullYear(), 0, 1)), to: today };
  return { from: getLocalDateString(new Date(now.getFullYear(), now.getMonth(), 1)), to: today };
}

const thaiMonthShort = new Intl.DateTimeFormat('th-TH', { month: 'short' });

// Expense categories in the share bar: greens and sands from the tokens, biggest first.
const COST_COLORS = ['var(--accent)', 'var(--green-2)', 'var(--sand-bar)', 'var(--green-1)', 'var(--sand)', 'var(--track)', 'var(--muted)'];

/** Six months of income/expense as paired bars (UI_GUIDE 8: income accent, expense sand-bar). */
function MonthlyBars({ months }) {
  const peak = Math.max(1, ...months.flatMap((month) => [month.income, month.expense]));
  return (
    <div className="flex flex-col gap-2">
      <div role="img" aria-label={months.map((m) => `${m.label} รายรับ ${formatMoney(m.income)} รายจ่าย ${formatMoney(m.expense)}`).join(', ')} className="grid h-44 items-end gap-3" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
        {months.map((month) => (
          <div key={month.key} className="flex h-full items-end justify-center gap-1">
            <span className="w-full max-w-5 rounded-t-md bg-accent transition-[height] duration-700 ease-out" style={{ height: `${(month.income / peak) * 100}%`, minHeight: month.income ? 3 : 0 }} title={`รายรับ ${formatMoney(month.income)}`} />
            <span className="w-full max-w-5 rounded-t-md bg-sand-bar transition-[height] duration-700 ease-out" style={{ height: `${(month.expense / peak) * 100}%`, minHeight: month.expense ? 3 : 0 }} title={`รายจ่าย ${formatMoney(month.expense)}`} />
          </div>
        ))}
      </div>
      <div className="grid gap-3 border-t border-line pt-2 text-center text-xs text-muted" style={{ gridTemplateColumns: `repeat(${months.length}, minmax(0, 1fr))` }}>
        {months.map((month) => <span key={month.key}>{month.label}</span>)}
      </div>
    </div>
  );
}

/** Blur over a chart built from money the viewer may not see (UI_GUIDE 7). */
function MaskVeil() {
  return (
    <div className="absolute inset-0 flex items-center justify-center gap-2 bg-[var(--veil)] text-sm font-semibold text-muted backdrop-blur-[10px]">
      <Lock size={16} aria-hidden="true" />ปิดไว้สำหรับนักพัฒนา
    </div>
  );
}

function Finance() {
  const defaultRange = getDefaultDateRange();
  const role = getRole();
  const isOwner = role === 'owner';

  const [fromDate, setFromDate] = useState(defaultRange.from);
  const [toDate, setToDate] = useState(defaultRange.to);
  const [directionFilter, setDirectionFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [offset, setOffset] = useState(0);

  const [entries, setEntries] = useState([]);
  const [total, setTotal] = useState(0);
  const [summary, setSummary] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState(null);
  const [formData, setFormData] = useState(createEmptyForm);
  const [formError, setFormError] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const [voidingEntry, setVoidingEntry] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [isVoiding, setIsVoiding] = useState(false);

  const [toast, setToast] = useState({ message: '', visible: false });
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    setToast({ message, visible: true });
    toastTimerRef.current = window.setTimeout(() => {
      setToast({ message: '', visible: false });
    }, 2600);
  }, []);

  useEffect(() => () => {
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
  }, []);

  const [chartData, setChartData] = useState({ months: [], costs: [], masked: false });
  const activePeriod = PERIODS.find(([key]) => {
    const range = periodRange(key);
    return range.from === fromDate && range.to === toDate;
  })?.[0] || 'custom';

  const pickPeriod = (key) => {
    const range = periodRange(key);
    setOffset(0);
    setFromDate(range.from);
    setToDate(range.to);
  };

  useEffect(() => {
    if (!fromDate || !toDate || fromDate > toDate) return undefined;
    let active = true;
    const end = new Date(`${toDate}T00:00:00`);
    const sixMonthsFrom = getLocalDateString(new Date(end.getFullYear(), end.getMonth() - 5, 1));
    Promise.all([
      api(`/finance/summary?from=${sixMonthsFrom}&to=${toDate}&group_by=month`),
      api(`/finance/summary?from=${fromDate}&to=${toDate}&group_by=category`),
    ]).then(([byMonth, byCategory]) => {
      if (!active) return;
      const monthRows = new Map((byMonth.items || []).map((row) => [row.key, row]));
      let masked = false;
      const months = Array.from({ length: 6 }, (_, index) => {
        const date = new Date(end.getFullYear(), end.getMonth() - 5 + index, 1);
        const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
        const row = monthRows.get(key);
        const income = readAmount(row?.income);
        const expense = readAmount(row?.expense);
        masked ||= income.isMasked || expense.isMasked;
        return { key, label: thaiMonthShort.format(date), income: Number(income.value || 0), expense: Number(expense.value || 0) };
      });
      const costRows = (byCategory.items || [])
        .map((row) => ({ key: row.key, amount: readAmount(row.expense) }))
        .filter((row) => row.amount.isMasked || Number(row.amount.value) > 0);
      masked ||= costRows.some((row) => row.amount.isMasked);
      const totalCost = costRows.reduce((sum, row) => sum + Number(row.amount.value || 0), 0);
      const costs = costRows
        .sort((a, b) => Number(b.amount.value || 0) - Number(a.amount.value || 0))
        .map((row, index) => ({
          label: CATEGORY_LABELS[row.key] || row.key,
          value: Number(row.amount.value || 0) || 1,
          color: COST_COLORS[index % COST_COLORS.length],
          percent: totalCost ? Math.round((Number(row.amount.value || 0) / totalCost) * 100) : 0,
        }));
      setChartData({ months, costs, masked });
    }).catch(() => active && setChartData({ months: [], costs: [], masked: false }));
    return () => { active = false; };
  }, [fromDate, toDate, total]);

  const loadFinanceData = useCallback(async () => {
    if (!fromDate || !toDate) return;
    if (fromDate > toDate) {
      setError('วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด');
      setIsLoading(false);
      return;
    }

    setIsLoading(true);
    setError('');
    try {
      const entryParams = new URLSearchParams({
        from: fromDate,
        to: toDate,
        limit: String(PAGE_LIMIT),
        offset: String(offset),
      });
      if (directionFilter) entryParams.set('direction', directionFilter);
      if (categoryFilter) entryParams.set('category', categoryFilter);
      if (statusFilter) entryParams.set('status', statusFilter);

      const summaryParams = new URLSearchParams({
        from: fromDate,
        to: toDate,
        group_by: 'none',
      });

      const [entriesData, summaryData] = await Promise.all([
        api(`/finance/entries?${entryParams.toString()}`),
        api(`/finance/summary?${summaryParams.toString()}`),
      ]);

      setEntries(Array.isArray(entriesData?.items) ? entriesData.items : []);
      setTotal(typeof entriesData?.total === 'number' ? entriesData.total : 0);
      setSummary(summaryData || null);
    } catch (err) {
      setError(err.message || 'ไม่สามารถโหลดข้อมูลการเงินได้');
    } finally {
      setIsLoading(false);
    }
  }, [fromDate, toDate, directionFilter, categoryFilter, statusFilter, offset]);

  useEffect(() => {
    loadFinanceData();
  }, [loadFinanceData]);

  const handleDateChange = (setter) => (event) => {
    setOffset(0);
    setter(event.target.value);
  };

  const handleFilterChange = (setter) => (event) => {
    setOffset(0);
    setter(event.target.value);
  };

  const openCreateModal = () => {
    setEditingEntry(null);
    setFormData(createEmptyForm());
    setFormError('');
    setIsFormModalOpen(true);
  };

  const openEditModal = (entry) => {
    if (entry.is_auto || entry.status === 'void' || entry.is_masked) return;
    setEditingEntry(entry);
    setFormData({
      entry_date: entry.entry_date || getLocalDateString(),
      direction: entry.direction,
      category: entry.category || 'other',
      amount: entry.amount !== null && entry.amount !== undefined ? String(entry.amount) : '',
      description: entry.description || '',
    });
    setFormError('');
    setIsFormModalOpen(true);
  };

  const closeFormModal = () => {
    if (isSaving) return;
    setIsFormModalOpen(false);
    setEditingEntry(null);
    setFormError('');
  };

  const handleFormSubmit = async (event) => {
    event.preventDefault();
    const numericAmount = Number(formData.amount);
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setFormError('กรุณากรอกจำนวนเงินที่มากกว่า 0');
      return;
    }

    setIsSaving(true);
    setFormError('');
    try {
      if (editingEntry) {
        await api(`/finance/entries/${editingEntry.id}`, {
          method: 'PATCH',
          body: JSON.stringify({
            entry_date: formData.entry_date || undefined,
            category: formData.category,
            amount: numericAmount,
            description: formData.description.trim() || null,
          }),
        });
        showToast('แก้ไขรายการสำเร็จ');
      } else {
        await api('/finance/entries', {
          method: 'POST',
          body: JSON.stringify({
            entry_date: formData.entry_date || undefined,
            direction: formData.direction,
            category: formData.category,
            amount: numericAmount,
            description: formData.description.trim() || null,
          }),
        });
        showToast('เพิ่มรายการสำเร็จ');
      }
      setIsFormModalOpen(false);
      setEditingEntry(null);
      await loadFinanceData();
    } catch (err) {
      setFormError(err.message || 'ไม่สามารถบันทึกรายการได้');
      showToast(err.message || 'ไม่สามารถบันทึกรายการได้');
    } finally {
      setIsSaving(false);
    }
  };

  const openVoidModal = (entry) => {
    if (entry.is_auto || entry.status === 'void') return;
    setVoidingEntry(entry);
    setVoidReason('');
  };

  const closeVoidModal = () => {
    if (isVoiding) return;
    setVoidingEntry(null);
    setVoidReason('');
  };

  const handleVoidSubmit = async (event) => {
    event.preventDefault();
    if (!voidingEntry) return;

    setIsVoiding(true);
    try {
      await api(`/finance/entries/${voidingEntry.id}/void`, {
        method: 'POST',
        body: JSON.stringify({
          reason: voidReason.trim() || null,
        }),
      });
      setVoidingEntry(null);
      setVoidReason('');
      showToast('ยกเลิกรายการแล้ว');
      await loadFinanceData();
    } catch (err) {
      showToast(err.message || 'ไม่สามารถยกเลิกรายการได้');
    } finally {
      setIsVoiding(false);
    }
  };

  const summaryRow = summary?.items?.[0] || null;
  const fallbackMasked = Boolean(
    readAmount(summary?.unallocated_expense).isMasked || (role && !isOwner),
  );
  const incomeMetric = summaryRow
    ? readAmount(summaryRow.income)
    : { value: 0, isMasked: fallbackMasked };
  const expenseMetric = summaryRow
    ? readAmount(summaryRow.expense)
    : { value: 0, isMasked: fallbackMasked };
  const profitMetric = summaryRow
    ? readAmount(summaryRow.profit)
    : { value: 0, isMasked: fallbackMasked };

  const currentPage = Math.floor(offset / PAGE_LIMIT) + 1;
  const totalPages = Math.max(1, Math.ceil(total / PAGE_LIMIT));

  return (
    <div className="flex flex-col gap-5">
      <PageHeader eyebrow="รายรับ รายจ่าย และกำไร" title="การเงิน">
        <div role="group" aria-label="ช่วงเวลา" className="flex flex-wrap gap-2">
          {PERIODS.map(([key, label]) => (
            <button
              key={key}
              type="button"
              aria-pressed={activePeriod === key}
              onClick={() => pickPeriod(key)}
              className={`inline-flex min-h-11 items-center rounded-full px-4 text-sm transition-colors duration-200 ${activePeriod === key ? 'bg-primary font-semibold text-on-primary shadow-raised' : 'border border-line bg-surface hover:bg-track'}`}
            >
              {label}
            </button>
          ))}
        </div>
        <button type="button" onClick={openCreateModal} className={buttonClass.primary}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
          เพิ่มรายการ
        </button>
      </PageHeader>

      {!isOwner && (
        <p className="m-0 flex items-center gap-2 rounded-[18px] bg-warn px-4 py-3 text-sm text-warn-ink">
          <Lock size={16} aria-hidden="true" />
          กำลังดูในสิทธิ์นักพัฒนา จำนวนเงินทุกชนิดและกราฟที่คำนวณจากเงินถูกปิดไว้
        </p>
      )}

      {error && (
        <div role="alert" className="rounded-[18px] bg-rose-50 px-4 py-3 text-sm text-low">
          {error}
        </div>
      )}

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['รายรับ', incomeMetric, 'text-accent', 'รวมรายการปกติในช่วงที่เลือก'],
          ['รายจ่าย', expenseMetric, '', 'รวมค่าแรงจากกิจกรรมที่กรอกค่าใช้จ่าย'],
          ['กำไร', profitMetric, profitMetric.value < 0 ? 'text-low' : 'text-accent', profitMetric.value < 0 ? 'ขาดทุนในช่วงนี้' : 'รายรับหักรายจ่าย'],
        ].map(([label, metric, tone, note], index) => (
          <Card key={label} className="rise-in flex flex-col gap-1.5 p-5" style={{ animationDelay: `${index * 45}ms` }}>
            <span className="text-sm text-muted">{label}</span>
            <span className={`font-display text-[28px] leading-tight font-bold sm:text-[32px] ${metric.isMasked ? '' : tone}`}>
              {metric.isMasked ? <MaskedIndicator /> : formatMoney(metric.value)}
            </span>
            <span className="text-[13px] text-muted">{note}</span>
          </Card>
        ))}
        <Card className="rise-in flex flex-col gap-1.5 p-5" style={{ animationDelay: '135ms' }}>
          <span className="text-sm text-muted">จำนวนรายการ</span>
          <span className="font-display text-[28px] leading-tight font-bold sm:text-[32px]">{summaryRow ? summaryRow.entry_count : 0}</span>
          <span className="text-[13px] text-muted">{formatThaiDate(fromDate)} – {formatThaiDate(toDate)}</span>
        </Card>
      </div>

      {(summary?.truncated || summary?.skipped_decrypt_failed > 0) && (
        <p className="m-0 rounded-[18px] bg-warn px-4 py-2.5 text-[13px] text-warn-ink">
          {summary.truncated && 'สรุปยอดถูกจำกัดจำนวนแถวสูงสุดของระบบ '}
          {summary.skipped_decrypt_failed > 0 && `มี ${summary.skipped_decrypt_failed} รายการที่ถอดรหัสยอดเงินไม่ได้`}
        </p>
      )}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <Card className="rise-in relative flex flex-col gap-4 overflow-hidden p-5" style={{ animationDelay: '180ms' }}>
          <div className="flex flex-wrap items-baseline justify-between gap-3">
            <h2 className="m-0 font-display text-lg font-bold">รายรับ – รายจ่าย 6 เดือน</h2>
            <div className="flex gap-4 text-[13px] text-muted">
              <LegendDot color="var(--accent)">รายรับ</LegendDot>
              <LegendDot color="var(--sand-bar)">รายจ่าย</LegendDot>
            </div>
          </div>
          <MonthlyBars months={chartData.months} />
          {(chartData.masked || !isOwner) && <MaskVeil />}
        </Card>

        <Card className="rise-in relative flex flex-col gap-4 overflow-hidden p-5" style={{ animationDelay: '225ms' }}>
          <h2 className="m-0 font-display text-lg font-bold">รายจ่ายแยกหมวด</h2>
          {chartData.costs.length === 0 ? (
            <p className="m-0 text-sm text-muted">ไม่มีรายจ่ายในช่วงที่เลือก</p>
          ) : (
            <>
              <ShareBar parts={chartData.costs} label="สัดส่วนรายจ่าย" className="h-4" />
              <ul className="m-0 flex list-none flex-col gap-2 p-0">
                {chartData.costs.map((part) => (
                  <li key={part.label} className="flex items-center justify-between gap-3 text-sm">
                    <LegendDot color={part.color}>{part.label}</LegendDot>
                    <span className="font-semibold">{part.percent}%</span>
                  </li>
                ))}
              </ul>
            </>
          )}
          <span className="mt-auto text-[13px] text-muted">ค่าแรงดึงมาจากกิจกรรมที่กรอกค่าใช้จ่ายไว้</span>
          {(chartData.masked || !isOwner) && <MaskVeil />}
        </Card>
      </div>

      <section className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4 shadow-card sm:p-5">
        <div className="grid gap-3 md:grid-cols-2 lg:grid-cols-5">
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            <span aria-hidden="true">ตั้งแต่วันที่</span>
            <ThaiDateInput value={fromDate} onChange={(value) => handleDateChange(setFromDate)({ target: { value } })} label="ตั้งแต่วันที่" className="text-sm" />
          </div>
          <div className="flex flex-col gap-1.5 text-[13px] font-medium text-muted">
            <span aria-hidden="true">ถึงวันที่</span>
            <ThaiDateInput value={toDate} onChange={(value) => handleDateChange(setToDate)({ target: { value } })} label="ถึงวันที่" className="text-sm" />
          </div>
          <Field label="รายรับ/รายจ่าย">
            <select value={directionFilter} onChange={handleFilterChange(setDirectionFilter)} className={inputClass}>
              <option value="">ทั้งหมด</option>
              <option value="income">รายรับ</option>
              <option value="expense">รายจ่าย</option>
            </select>
          </Field>
          <Field label="หมวดหมู่">
            <select value={categoryFilter} onChange={handleFilterChange(setCategoryFilter)} className={inputClass}>
              <option value="">ทั้งหมด</option>
              {CATEGORIES.map((category) => (
                <option key={category} value={category}>{CATEGORY_LABELS[category]}</option>
              ))}
            </select>
          </Field>
          <Field label="สถานะ">
            <select value={statusFilter} onChange={handleFilterChange(setStatusFilter)} className={inputClass}>
              <option value="">ทั้งหมด</option>
              <option value="posted">ปกติ</option>
              <option value="void">ยกเลิก</option>
            </select>
          </Field>
        </div>
      </section>

      {/* Entries Table */}
      <section className="overflow-hidden rounded-card border border-slate-200 bg-white shadow-card">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <h2 className="font-display text-lg font-bold">รายการรายรับ-รายจ่าย</h2>
          <span className="text-xs text-slate-500">ทั้งหมด {total} รายการ</span>
        </div>

        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-[13px] text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">วันที่</th>
                <th className="px-4 py-3 font-semibold">ประเภท</th>
                <th className="px-4 py-3 font-semibold">หมวดหมู่</th>
                <th className="px-4 py-3 text-right font-semibold">จำนวนเงิน</th>
                <th className="px-4 py-3 font-semibold">รายละเอียด</th>
                <th className="px-4 py-3 font-semibold">สถานะ</th>
                <th className="px-4 py-3 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-500">
                    กำลังโหลดข้อมูลการเงิน...
                  </td>
                </tr>
              )}

              {!isLoading && entries.length === 0 && (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-500">
                    ไม่พบรายการในช่วงเวลาที่เลือก
                  </td>
                </tr>
              )}

              {!isLoading &&
                entries.map((entry) => {
                  const isVoid = entry.status === 'void';
                  const isIncome = entry.direction === 'income';
                  const canModify = !entry.is_auto && !isVoid && !entry.is_masked;
                  const directionColorClass = isIncome
                    ? 'text-green-600'
                    : 'text-red-600';

                  return (
                    <tr
                      key={entry.id}
                      className={`border-t border-line ${
                        isVoid ? 'bg-slate-50/70 text-slate-400' : 'hover:bg-slate-50'
                      }`}
                    >
                      <td className={`whitespace-nowrap px-4 py-3 ${isVoid ? 'line-through' : 'text-slate-700'}`}>
                        {formatThaiDate(entry.entry_date)}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        <span
                          className={`font-medium ${directionColorClass} ${
                            isVoid ? 'line-through opacity-60' : ''
                          }`}
                        >
                          {DIRECTION_LABELS[entry.direction] || entry.direction}
                        </span>
                      </td>

                      <td className={`whitespace-nowrap px-4 py-3 ${isVoid ? 'line-through' : 'text-slate-700'}`}>
                        {CATEGORY_LABELS[entry.category] || entry.category}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {entry.is_masked ? (
                          <MaskedIndicator />
                        ) : (
                          <span
                            className={`font-semibold ${directionColorClass} ${
                              isVoid ? 'line-through opacity-60' : ''
                            }`}
                          >
                            {formatMoney(entry.amount)}
                          </span>
                        )}
                      </td>

                      <td className="max-w-xs px-4 py-3">
                        {entry.is_masked && entry.description ? (
                          <MaskedIndicator label="ปกปิดรายละเอียด" />
                        ) : (
                          <div className={isVoid ? 'line-through text-slate-400' : 'text-slate-700'}>
                            {entry.description || '-'}
                          </div>
                        )}
                        {isVoid && entry.void_reason && (
                          <div className="mt-1 text-xs text-rose-500">
                            เหตุผลยกเลิก:{' '}
                            {entry.is_masked ? MASKED_TEXT : entry.void_reason}
                          </div>
                        )}
                      </td>

                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-medium ${
                              isVoid
                                ? 'bg-rose-100 text-rose-700'
                                : 'bg-emerald-100 text-emerald-700'
                            }`}
                          >
                            {isVoid ? 'ยกเลิก' : 'ปกติ'}
                          </span>
                          {entry.is_auto && (
                            <span className="inline-flex rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-700">
                              อัตโนมัติ
                            </span>
                          )}
                          {entry.decrypt_failed && (
                            <span className="inline-flex rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-medium text-amber-800">
                              ถอดรหัสไม่สำเร็จ
                            </span>
                          )}
                        </div>
                      </td>

                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        {canModify ? (
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => openEditModal(entry)}
                              className="border border-slate-200 text-slate-600 transition hover:bg-slate-100 rounded-full inline-flex h-11 w-11 items-center justify-center"
                              title="แก้ไขรายการ"
                              aria-label="แก้ไขรายการ"
                            >
                              <Pencil size={15} />
                            </button>
                            <button
                              type="button"
                              onClick={() => openVoidModal(entry)}
                              className="border border-slate-200 text-rose-600 transition hover:bg-rose-50 rounded-full inline-flex h-11 w-11 items-center justify-center"
                              title="ยกเลิกรายการ"
                              aria-label="ยกเลิกรายการ"
                            >
                              <Ban size={15} />
                            </button>
                          </div>
                        ) : (
                          <span className="text-xs text-slate-400">
                            {entry.is_auto ? 'แก้ไขไม่ได้' : '-'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
            </tbody>
          </table>
        </div>

        {total > PAGE_LIMIT && (
          <div className="flex items-center justify-between border-t border-line px-4 py-3 text-sm text-slate-600">
            <span>
              หน้า {currentPage} จาก {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0}
                onClick={() => setOffset((current) => Math.max(0, current - PAGE_LIMIT))}
                className="border px-3 text-xs font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 rounded-full min-h-9 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={offset + PAGE_LIMIT >= total}
                onClick={() => setOffset((current) => current + PAGE_LIMIT)}
                className="border px-3 text-xs font-medium hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 rounded-full min-h-9 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Create / Edit Modal */}
      <Modal
        isOpen={isFormModalOpen}
        title={editingEntry ? 'แก้ไขรายการการเงิน' : 'เพิ่มรายการ'}
        onClose={closeFormModal}
      >
        <form onSubmit={handleFormSubmit} className="space-y-4">
          {formError && (
            <p className="rounded-xl bg-rose-50 px-3 py-2 text-sm text-rose-600">
              {formError}
            </p>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              <span>ประเภท</span>
              <select
                value={formData.direction}
                disabled={Boolean(editingEntry)}
                onChange={(event) =>
                  setFormData((current) => ({ ...current, direction: event.target.value }))
                }
                className="border text-sm outline-none disabled:bg-slate-100 disabled:text-slate-500 min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink"
              >
                <option value="income">รายรับ</option>
                <option value="expense">รายจ่าย</option>
              </select>
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              <span>หมวดหมู่</span>
              <select
                value={formData.category}
                onChange={(event) =>
                  setFormData((current) => ({ ...current, category: event.target.value }))
                }
                className="border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink"
              >
                {CATEGORIES.map((category) => (
                  <option key={category} value={category}>
                    {CATEGORY_LABELS[category]}
                  </option>
                ))}
              </select>
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              <span>จำนวนเงิน (บาท)</span>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                value={formData.amount}
                onChange={(event) =>
                  setFormData((current) => ({ ...current, amount: event.target.value }))
                }
                placeholder="0.00"
                className="border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink"
              />
            </label>

            <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
              <span className="inline-flex items-center gap-1.5">
                <Calendar size={14} className="text-slate-400" />
                วันที่รายการ
              </span>
              <input
                type="date"
                required
                value={formData.entry_date}
                onChange={(event) =>
                  setFormData((current) => ({ ...current, entry_date: event.target.value }))
                }
                className="border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink"
              />
            </label>
          </div>

          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            <span>รายละเอียด</span>
            <textarea
              rows={3}
              maxLength={500}
              value={formData.description}
              onChange={(event) =>
                setFormData((current) => ({ ...current, description: event.target.value }))
              }
              placeholder="ระบุรายละเอียดเพิ่มเติม (ถ้ามี)"
              className="border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink py-3"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeFormModal}
              disabled={isSaving}
              className="border px-5 text-sm font-medium hover:bg-slate-50 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-5 text-sm font-semibold disabled:opacity-60 rounded-full min-h-11 inline-flex items-center justify-center bg-primary text-on-primary shadow-raised hover:brightness-110"
            >
              {isSaving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Void Reason Modal */}
      <Modal
        isOpen={Boolean(voidingEntry)}
        title="ยืนยันการยกเลิกรายการ"
        onClose={closeVoidModal}
      >
        <form onSubmit={handleVoidSubmit} className="space-y-4">
          {voidingEntry && (
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm text-slate-600">
              <p>
                วันที่: <span className="font-medium text-slate-800">{formatThaiDate(voidingEntry.entry_date)}</span>
              </p>
              <p className="mt-1">
                รายการ:{' '}
                <span className="font-medium text-slate-800">
                  {DIRECTION_LABELS[voidingEntry.direction]} ·{' '}
                  {CATEGORY_LABELS[voidingEntry.category] || voidingEntry.category}
                </span>
              </p>
              <p className="mt-1">
                จำนวนเงิน:{' '}
                <span className="font-semibold text-slate-800">
                  {voidingEntry.is_masked ? MASKED_NUMBER : formatMoney(voidingEntry.amount)}
                </span>
              </p>
            </div>
          )}

          <label className="flex flex-col gap-1 text-sm font-medium text-slate-700">
            <span>เหตุผลการยกเลิก</span>
            <input
              type="text"
              maxLength={500}
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="ระบุเหตุผลการยกเลิก (ถ้ามี)"
              className="border text-sm outline-none min-h-12 rounded-input border-line px-4 shadow-sunken focus:border-accent bg-surface text-ink"
            />
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeVoidModal}
              disabled={isVoiding}
              className="border px-5 text-sm font-medium hover:bg-slate-50 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
            >
              ปิด
            </button>
            <button
              type="submit"
              disabled={isVoiding}
              className="inline-flex items-center gap-1.5 px-5 text-sm font-semibold disabled:opacity-60 rounded-full min-h-11 justify-center bg-low text-surface shadow-raised hover:brightness-110"
            >
              <Ban size={15} />
              {isVoiding ? 'กำลังยกเลิก...' : 'ยืนยันยกเลิกรายการ'}
            </button>
          </div>
        </form>
      </Modal>

      <Toast message={toast.message} visible={toast.visible} />
    </div>
  );
}

export default Finance;
