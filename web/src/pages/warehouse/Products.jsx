import { useCallback, useEffect, useRef, useState } from 'react';
import { Lock, Search, Plus, Pencil, Trash2, Package, Scale, Sprout } from 'lucide-react';
import { api, getRole } from '../../lib/api';
import { fetchAll } from '../../lib/lookups';
import { Card, ChipGroup, PageHeader, buttonClass, inputClass } from '../../components/ui';
import Modal from '../../components/Modal';
import Toast from '../../components/Toast';
import { CATEGORIES, CATEGORY_LABELS, itemName } from '../../utils/itemCategories';
import { formatQuantity } from '../../utils/format';
import { useDialog } from '../../components/DialogProvider';

const PAGE_LIMIT = 50;

const emptyProductForm = {
  category: 'vegetable',
  name: '',
  unit: '',
  reorder_point: '',
  is_active: true,
};

const emptyAdjustForm = {
  counted_quantity: '',
  unit: '',
  note: '',
  occurred_at: '',
};

function getStockStatus(item) {
  if (item.is_negative) {
    return { label: 'ติดลบ', className: 'bg-rose-100 text-low' };
  }
  if (item.is_low) {
    return { label: 'ใกล้หมด', className: 'bg-warn text-warn-ink' };
  }
  return { label: 'ปกติ', className: 'bg-green-1 text-ink' };
}

/** Totals over every item (not just the page shown), for the KPI row. */
function useStockTotals(reloadKey) {
  const [totals, setTotals] = useState(null);
  useEffect(() => {
    let active = true;
    fetchAll('/products')
      .then((items) => {
        if (!active) return;
        const live = items.filter((item) => item.is_active !== false);
        setTotals({
          count: live.length,
          produceKg: live
            .filter((item) => item.category === 'vegetable' && ['kg', 'กก.', 'กิโลกรัม'].includes(item.unit))
            .reduce((sum, item) => sum + Number(item.on_hand || 0), 0),
          low: live.filter((item) => item.is_low && !item.is_negative).length,
          negative: live.filter((item) => item.is_negative).length,
        });
      })
      .catch(() => active && setTotals(null));
    return () => { active = false; };
  }, [reloadKey]);
  return totals;
}

function Products() {
  const { confirm } = useDialog();
  const [totalsKey, setTotalsKey] = useState(0);
  const totals = useStockTotals(totalsKey);
  const role = getRole();
  const isOwner = role === 'owner';

  const [products, setProducts] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const [isProductModalOpen, setIsProductModalOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState(null);
  const [productForm, setProductForm] = useState(emptyProductForm);
  const [productFormError, setProductFormError] = useState('');
  const [isSavingProduct, setIsSavingProduct] = useState(false);

  const [adjustingProduct, setAdjustingProduct] = useState(null);
  const [adjustForm, setAdjustForm] = useState(emptyAdjustForm);
  const [adjustFormError, setAdjustFormError] = useState('');
  const [isSavingAdjust, setIsSavingAdjust] = useState(false);

  const [toastMessage, setToastMessage] = useState('');
  const toastTimerRef = useRef(null);

  const showToast = useCallback((message) => {
    setToastMessage(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
    }, 2400);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const loadProducts = useCallback(async (currentSearch = search, currentCategory = categoryFilter, currentOffset = offset) => {
    setIsLoading(true);
    setTotalsKey((key) => key + 1);
    setErrorMessage('');
    try {
      const params = new URLSearchParams({
        limit: String(PAGE_LIMIT),
        offset: String(currentOffset),
      });
      if (currentCategory) {
        params.set('category', currentCategory);
      }
      if (currentSearch.trim()) {
        params.set('q', currentSearch.trim());
      }
      const data = await api(`/products?${params.toString()}`);
      setProducts(Array.isArray(data?.items) ? data.items : []);
      setTotal(typeof data?.total === 'number' ? data.total : 0);
    } catch (error) {
      setErrorMessage(error.message || 'ไม่สามารถโหลดข้อมูลได้');
    } finally {
      setIsLoading(false);
    }
  }, [categoryFilter, offset, search]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadProducts(search, categoryFilter, offset);
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search, categoryFilter, offset, loadProducts]);

  const handleSearchChange = (event) => {
    setSearch(event.target.value);
    setOffset(0);
  };

  const handleCategoryChange = (event) => {
    setCategoryFilter(event.target.value);
    setOffset(0);
  };

  const openCreateModal = () => {
    setEditingProduct(null);
    setProductForm(emptyProductForm);
    setProductFormError('');
    setIsProductModalOpen(true);
  };

  const openEditModal = (product) => {
    setEditingProduct(product);
    setProductForm({
      category: product.category || 'other',
      name: product.is_masked ? '' : (product.name || ''),
      unit: product.unit || '',
      reorder_point: product.reorder_point !== null && product.reorder_point !== undefined ? String(product.reorder_point) : '',
      is_active: product.is_active ?? true,
    });
    setProductFormError('');
    setIsProductModalOpen(true);
  };

  const closeProductModal = () => {
    setIsProductModalOpen(false);
    setEditingProduct(null);
    setProductFormError('');
  };

  const handleProductSubmit = async (event) => {
    event.preventDefault();
    setProductFormError('');

    const trimmedName = productForm.name.trim();
    const trimmedUnit = productForm.unit.trim();
    const needsName = !editingProduct || !editingProduct.is_masked;

    if (needsName && !trimmedName) {
      setProductFormError('กรุณาระบุชื่อ');
      return;
    }
    if (!trimmedUnit) {
      setProductFormError('กรุณาระบุหน่วย');
      return;
    }

    let reorderPointValue = null;
    if (productForm.reorder_point !== '') {
      const parsed = Number(productForm.reorder_point);
      if (Number.isNaN(parsed) || parsed < 0) {
        setProductFormError('จุดสั่งซื้อต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
        return;
      }
      reorderPointValue = parsed;
    }

    setIsSavingProduct(true);
    try {
      if (editingProduct) {
        const payload = {
          category: productForm.category,
          unit: trimmedUnit,
          reorder_point: reorderPointValue,
          is_active: Boolean(productForm.is_active),
        };
        if (!editingProduct.is_masked) {
          payload.name = trimmedName;
        }
        await api(`/products/${editingProduct.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('บันทึกการแก้ไขรายการแล้ว');
      } else {
        const payload = {
          category: productForm.category,
          name: trimmedName,
          unit: trimmedUnit,
          reorder_point: reorderPointValue,
          is_active: Boolean(productForm.is_active),
        };
        await api('/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('เพิ่มรายการเรียบร้อยแล้ว');
      }
      closeProductModal();
      await loadProducts(search, categoryFilter, offset);
    } catch (error) {
      setProductFormError(error.message || 'ไม่สามารถบันทึกข้อมูลได้');
    } finally {
      setIsSavingProduct(false);
    }
  };

  const handleDeleteProduct = async (product) => {
    const displayName = itemName(product);
    if (!await confirm(`ต้องการลบรายการ "${displayName}" ใช่หรือไม่?`)) {
      return;
    }
    try {
      await api(`/products/${product.id}`, { method: 'DELETE' });
      showToast('ลบรายการแล้ว');
      const nextOffset = products.length === 1 && offset > 0 ? Math.max(0, offset - PAGE_LIMIT) : offset;
      if (nextOffset !== offset) {
        setOffset(nextOffset);
      } else {
        await loadProducts(search, categoryFilter, offset);
      }
    } catch (error) {
      showToast(error.message || 'ไม่สามารถลบรายการได้');
    }
  };

  const openAdjustModal = (product) => {
    setAdjustingProduct(product);
    setAdjustForm({
      counted_quantity: product.on_hand !== null && product.on_hand !== undefined ? String(Math.max(0, product.on_hand)) : '0',
      unit: product.unit || '',
      note: '',
      occurred_at: '',
    });
    setAdjustFormError('');
  };

  const closeAdjustModal = () => {
    setAdjustingProduct(null);
    setAdjustFormError('');
  };

  const handleAdjustSubmit = async (event) => {
    event.preventDefault();
    if (!adjustingProduct) return;
    setAdjustFormError('');

    const counted = Number(adjustForm.counted_quantity);
    if (adjustForm.counted_quantity === '' || Number.isNaN(counted) || counted < 0) {
      setAdjustFormError('จำนวนที่นับได้ต้องเป็นตัวเลขตั้งแต่ 0 ขึ้นไป');
      return;
    }

    const payload = {
      counted_quantity: counted,
    };
    if (adjustForm.unit.trim()) {
      payload.unit = adjustForm.unit.trim();
    }
    if (adjustForm.note.trim()) {
      payload.note = adjustForm.note.trim();
    }
    if (adjustForm.occurred_at) {
      payload.occurred_at = new Date(adjustForm.occurred_at).toISOString();
    }

    setIsSavingAdjust(true);
    try {
      await api(`/products/${adjustingProduct.id}/adjustments`, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      showToast('ปรับยอดสต็อกเรียบร้อยแล้ว');
      closeAdjustModal();
      await loadProducts(search, categoryFilter, offset);
    } catch (error) {
      setAdjustFormError(error.message || 'ไม่สามารถปรับยอดสต็อกได้');
    } finally {
      setIsSavingAdjust(false);
    }
  };

  const parsedCounted = Number(adjustForm.counted_quantity);
  const adjustDiff =
    adjustingProduct &&
    adjustForm.counted_quantity !== '' &&
    !Number.isNaN(parsedCounted) &&
    parsedCounted >= 0
      ? Number((parsedCounted - Number(adjustingProduct.on_hand || 0)).toFixed(3))
      : null;

  const canGoPrev = offset > 0;
  const canGoNext = offset + PAGE_LIMIT < total;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="รายการของ" description="ดูยอดคงเหลือ ปรับยอดตามที่นับได้ และเพิ่มรายการใหม่">
        <button type="button" onClick={openCreateModal} className={buttonClass.primary}>
          <Plus size={16} strokeWidth={2.4} aria-hidden="true" />
          เพิ่มรายการ
        </button>
      </PageHeader>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[
          ['รายการทั้งหมด', totals?.count, ''],
          ['ผลผลิตในคลัง', totals?.produceKg, ' กก.'],
          ['ใกล้หมด', totals?.low, ' รายการ', totals?.low ? 'text-warn-ink' : ''],
          ['ยอดติดลบ', totals?.negative, ' รายการ', totals?.negative ? 'text-low' : ''],
        ].map(([label, value, unit, tone = ''], index) => (
          <Card key={label} className="rise-in flex flex-col gap-1.5 p-5" style={{ animationDelay: `${index * 45}ms` }}>
            <span className="text-sm text-muted">{label}</span>
            <span className={`font-display text-[34px] leading-tight font-bold ${tone}`}>
              {value === undefined ? '—' : formatQuantity(value)}
              <span className="text-base font-medium text-muted">{unit}</span>
            </span>
          </Card>
        ))}
      </div>

      {errorMessage && (
        <div role="alert" className="rounded-[18px] bg-rose-50 px-4 py-3 text-sm text-low">
          {errorMessage}
        </div>
      )}

      <Card className="rise-in overflow-hidden" style={{ animationDelay: '180ms' }}>
        <div className="flex flex-col gap-3 px-5 pt-5 pb-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="m-0 font-display text-lg font-bold">
              รายการ <span className="font-body text-sm font-normal text-muted">{formatQuantity(total)} รายการ</span>
            </h2>
            <label className={`${inputClass} flex w-full items-center gap-2 sm:w-72`}>
              <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
              <input
                type="text"
                value={search}
                onChange={handleSearchChange}
                placeholder="ค้นหาชื่อ"
                aria-label="ค้นหาชื่อ"
                className="min-w-0 flex-1 bg-transparent outline-none"
              />
            </label>
          </div>
          <ChipGroup
            label="ประเภท"
            value={categoryFilter}
            onChange={(category) => handleCategoryChange({ target: { value: category } })}
            options={[['', 'ทั้งหมด'], ...CATEGORIES.map((category) => [category, CATEGORY_LABELS[category]])]}
          />
          {!isOwner && (
            <p className="m-0 inline-flex items-center gap-1.5 text-[13px] text-muted">
              <Lock size={13} aria-hidden="true" />ชื่อรายการถูกปิดไว้สำหรับนักพัฒนา ยอดคงเหลือยังดูได้
            </p>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-[13px] text-muted">
              <tr>
                <th className="border-t border-line px-5 py-2.5 font-medium">ชื่อ</th>
                <th className="border-t border-line px-4 py-2.5 font-medium">ประเภท</th>
                <th className="border-t border-line px-4 py-2.5 font-medium">หน่วย</th>
                <th className="border-t border-line px-4 py-2.5 text-right font-medium">คงเหลือ</th>
                <th className="border-t border-line px-4 py-2.5 text-right font-medium">จุดสั่งซื้อ</th>
                <th className="border-t border-line px-4 py-2.5 font-medium">สถานะ</th>
                <th className="border-t border-line px-5 py-2.5 text-right font-medium"><span className="sr-only">จัดการ</span></th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="7" className="px-4 py-8 text-center text-slate-500">
                    กำลังโหลดข้อมูล...
                  </td>
                </tr>
              ) : products.length === 0 ? (
                <tr>
                  <td colSpan="7" className="px-4 py-10 text-center text-slate-500">
                    ไม่พบรายการ
                  </td>
                </tr>
              ) : (
                products.map((item) => {
                  const status = getStockStatus(item);
                  return (
                    <tr key={item.id} className="border-t border-line transition-colors hover:bg-track/40">
                      <td className="px-5 py-2.5">
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span aria-hidden="true" className={`flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-tile ${item.category === 'vegetable' ? 'bg-green-1 text-accent' : 'bg-sand text-sand-ink'}`}>
                            {item.category === 'vegetable' ? <Sprout size={18} /> : <Package size={18} />}
                          </span>
                          {item.is_masked ? (
                            <span className="inline-flex items-center gap-1 rounded-lg bg-track px-2 py-0.5 font-mono text-xs text-muted" title="ชื่อถูกปิดไว้สำหรับนักพัฒนา">
                              <Lock size={12} aria-hidden="true" />{itemName(item)}
                            </span>
                          ) : (
                            <span className="font-semibold">{item.name}</span>
                          )}
                          {item.decrypt_failed && (
                            <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-700">
                              ถอดรหัสไม่สำเร็จ
                            </span>
                          )}
                          {item.is_active === false && (
                            <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-500">
                              ปิดใช้งาน
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-3 text-slate-700">
                        {CATEGORY_LABELS[item.category] || item.category}
                      </td>
                      <td className="px-4 py-3 text-slate-700">{item.unit}</td>
                      <td className={`px-4 py-3 text-right font-display text-base font-bold ${item.is_negative ? 'text-low' : ''}`}>
                        {formatQuantity(item.on_hand)}
                      </td>
                      <td className="px-4 py-3 text-right text-slate-600">
                        {formatQuantity(item.reorder_point)}
                      </td>
                      <td className="px-4 py-3">
                        <span className={`inline-flex rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${status.className}`}>
                          {status.label}
                        </span>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => openAdjustModal(item)}
                            className="inline-flex min-h-11 items-center gap-1.5 rounded-full px-3 text-sm font-semibold text-accent transition-colors hover:bg-green-1"
                            title="ปรับยอดสต็อก"
                            aria-label="ปรับยอดสต็อก"
                          >
                            <Scale size={15} />
                            <span>ปรับสต็อก</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-track hover:text-ink"
                            title="แก้ไขรายการ"
                            aria-label="แก้ไขรายการ"
                          >
                            <Pencil size={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteProduct(item)}
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-muted transition-colors hover:bg-rose-50 hover:text-low"
                            title="ลบรายการ"
                            aria-label="ลบรายการ"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {(canGoPrev || canGoNext) && (
          <div className="flex items-center justify-between border-t border-slate-200 px-4 py-3 text-sm text-slate-600">
            <span>
              แสดง {total === 0 ? 0 : offset + 1} - {Math.min(offset + PAGE_LIMIT, total)} จาก {total}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!canGoPrev}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_LIMIT))}
                className="border px-3 text-xs font-medium transition hover:bg-slate-50 disabled:opacity-40 rounded-full min-h-9 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={!canGoNext}
                onClick={() => setOffset((prev) => prev + PAGE_LIMIT)}
                className="border px-3 text-xs font-medium transition hover:bg-slate-50 disabled:opacity-40 rounded-full min-h-9 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </Card>

      <Modal
        isOpen={isProductModalOpen}
        title={editingProduct ? 'แก้ไขรายการ' : 'เพิ่มรายการ'}
        onClose={closeProductModal}
      >
        <form onSubmit={handleProductSubmit} className="space-y-4">
          {productFormError && (
            <div className="bg-rose-50 px-3 py-2 text-sm text-low rounded-[18px]">
              {productFormError}
            </div>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">ประเภท</label>
            <select
              value={productForm.category}
              onChange={(event) => setProductForm((prev) => ({ ...prev, category: event.target.value }))}
              className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
            >
              {CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {CATEGORY_LABELS[cat]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">ชื่อ</label>
            {editingProduct?.is_masked ? (
              <div className="space-y-1">
                <input
                  type="text"
                  value={editingProduct.name}
                  disabled
                  className="w-full border bg-slate-50 font-mono text-sm min-h-12 border-line shadow-sunken outline-none text-muted rounded-input px-4 focus:border-accent"
                />
                <p className="text-xs text-slate-400">
                  ข้อมูลชื่อถูกเข้ารหัส จึงไม่สามารถแก้ไขชื่อในสิทธิ์นี้ได้
                </p>
              </div>
            ) : (
              <input
                type="text"
                required
                maxLength={160}
                value={productForm.name}
                onChange={(event) => setProductForm((prev) => ({ ...prev, name: event.target.value }))}
                placeholder="เช่น ผักสลัดกรีนโอ๊ค หรือ ปุ๋ยอินทรีย์"
                className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
              />
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">หน่วยนับ</label>
              <input
                type="text"
                required
                maxLength={80}
                value={productForm.unit}
                onChange={(event) => setProductForm((prev) => ({ ...prev, unit: event.target.value }))}
                placeholder="เช่น กก., ถุง, ขวด"
                className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">จุดสั่งซื้อ</label>
              <input
                type="number"
                min="0"
                step="any"
                value={productForm.reorder_point}
                onChange={(event) => setProductForm((prev) => ({ ...prev, reorder_point: event.target.value }))}
                placeholder="ไม่ระบุ"
                className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
              />
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={productForm.is_active}
              onChange={(event) => setProductForm((prev) => ({ ...prev, is_active: event.target.checked }))}
              className="h-4 w-4 rounded border-slate-300 text-farm-700"
            />
            เปิดใช้งานรายการ
          </label>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeProductModal}
              className="border px-5 text-sm font-medium transition hover:bg-slate-50 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSavingProduct}
              className="px-5 text-sm font-semibold transition disabled:opacity-60 rounded-full min-h-11 inline-flex items-center justify-center bg-primary text-on-primary shadow-raised hover:brightness-110"
            >
              {isSavingProduct ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(adjustingProduct)}
        title="ปรับยอดสต็อก"
        onClose={closeAdjustModal}
      >
        {adjustingProduct && (
          <form onSubmit={handleAdjustSubmit} className="space-y-4">
            <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500">รายการ</span>
                <span
                  className={
                    adjustingProduct.is_masked
                      ? 'font-mono text-slate-400 break-all'
                      : 'font-semibold text-slate-800'
                  }
                >
                  {adjustingProduct.name}
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2">
                <span className="text-slate-500">คงเหลือในระบบ</span>
                <span className="font-semibold text-slate-800">
                  {formatQuantity(adjustingProduct.on_hand)} {adjustingProduct.unit}
                </span>
              </div>
            </div>

            {adjustFormError && (
              <div className="bg-rose-50 px-3 py-2 text-sm text-low rounded-[18px]">
                {adjustFormError}
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">จำนวนที่นับได้จริง</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  required
                  value={adjustForm.counted_quantity}
                  onChange={(event) => setAdjustForm((prev) => ({ ...prev, counted_quantity: event.target.value }))}
                  className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
                />
              </div>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">หน่วย</label>
                <input
                  type="text"
                  maxLength={80}
                  value={adjustForm.unit}
                  onChange={(event) => setAdjustForm((prev) => ({ ...prev, unit: event.target.value }))}
                  placeholder={adjustingProduct.unit}
                  className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
                />
              </div>
            </div>

            {adjustDiff !== null && (
              <p className="text-xs text-slate-500">
                ผลต่างจากยอดเดิม:{' '}
                <span className={adjustDiff < 0 ? 'font-semibold text-rose-600' : 'font-semibold text-farm-700'}>
                  {adjustDiff > 0 ? `+${formatQuantity(adjustDiff)}` : formatQuantity(adjustDiff)} {adjustingProduct.unit}
                </span>
              </p>
            )}

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">วันเวลาที่ตรวจนับ (ไม่บังคับ)</label>
              <input
                type="datetime-local"
                value={adjustForm.occurred_at}
                onChange={(event) => setAdjustForm((prev) => ({ ...prev, occurred_at: event.target.value }))}
                className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
              />
            </div>

            <div>
              <label className="mb-1 block text-sm font-medium text-slate-700">หมายเหตุ (ไม่บังคับ)</label>
              <textarea
                rows={2}
                maxLength={500}
                value={adjustForm.note}
                onChange={(event) => setAdjustForm((prev) => ({ ...prev, note: event.target.value }))}
                placeholder="ระบุเหตุผลการปรับยอดสต็อก"
                className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent py-3"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={closeAdjustModal}
                className="border px-5 text-sm font-medium transition hover:bg-slate-50 rounded-full min-h-11 inline-flex items-center justify-center border-line bg-surface text-ink shadow-raised"
              >
                ยกเลิก
              </button>
              <button
                type="submit"
                disabled={isSavingAdjust}
                className="inline-flex items-center gap-1.5 px-5 text-sm font-semibold transition disabled:opacity-60 rounded-full min-h-11 justify-center bg-primary text-on-primary shadow-raised hover:brightness-110"
              >
                <Scale size={15} />
                {isSavingAdjust ? 'กำลังบันทึก...' : 'ยืนยันปรับยอด'}
              </button>
            </div>
          </form>
        )}
      </Modal>

      <Toast message={toastMessage} visible={Boolean(toastMessage)} />
    </div>
  );
}

export default Products;
