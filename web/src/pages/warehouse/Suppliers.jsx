import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertTriangle, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import Modal from '../../components/Modal';
import Toast from '../../components/Toast';
import { api, getRole } from '../../lib/api';
import { useDialog } from '../../components/DialogProvider';
import { partnerName } from '../../utils/itemCategories';
import { PageHeader, buttonClass, inputClass } from '../../components/ui';

const PAGE_LIMIT = 50;

const emptyForm = {
  name: '',
  contact: '',
  area: '',
  note: '',
  is_active: true,
};

function Suppliers() {
  const { confirm } = useDialog();
  const [suppliers, setSuppliers] = useState([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [includeInactive, setIncludeInactive] = useState(false);
  const [offset, setOffset] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState(null);
  const [formData, setFormData] = useState(emptyForm);
  const [toast, setToast] = useState('');
  const toastTimerRef = useRef(null);

  const role = getRole();
  const isOwner = role === 'owner';

  const showToast = useCallback((message) => {
    setToast(message);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => setToast(''), 2500);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setOffset(0);
      setDebouncedSearch(search.trim());
    }, 250);
    return () => window.clearTimeout(timer);
  }, [search]);

  const loadSuppliers = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage('');
    try {
      const params = new URLSearchParams({
        include_inactive: String(includeInactive),
        limit: String(PAGE_LIMIT),
        offset: String(offset),
      });
      if (debouncedSearch) {
        params.set('q', debouncedSearch);
      }
      const data = await api(`/suppliers?${params.toString()}`);
      setSuppliers(Array.isArray(data?.items) ? data.items : []);
      setTotal(typeof data?.total === 'number' ? data.total : 0);
    } catch (error) {
      const message = error.message || 'ไม่สามารถโหลดข้อมูลซัพพลายเออร์ได้';
      setErrorMessage(message);
      showToast(message);
    } finally {
      setIsLoading(false);
    }
  }, [debouncedSearch, includeInactive, offset, showToast]);

  useEffect(() => {
    loadSuppliers();
  }, [loadSuppliers]);

  const handleToggleInactive = (event) => {
    setOffset(0);
    setIncludeInactive(event.target.checked);
  };

  const openCreateModal = () => {
    setEditingSupplier(null);
    setFormData(emptyForm);
    setIsModalOpen(true);
  };

  const openEditModal = (supplier) => {
    if (supplier.is_masked) {
      showToast('ไม่มีสิทธิ์แก้ไขข้อมูลที่ถูกเข้ารหัส');
      return;
    }
    setEditingSupplier(supplier);
    setFormData({
      name: supplier.name || '',
      contact: supplier.contact || '',
      area: supplier.area || '',
      note: supplier.note || '',
      is_active: Boolean(supplier.is_active),
    });
    setIsModalOpen(true);
  };

  const closeModal = () => {
    if (isSaving) return;
    setIsModalOpen(false);
    setEditingSupplier(null);
  };

  const handleSubmit = async (event) => {
    event.preventDefault();
    const trimmedName = formData.name.trim();
    if (!trimmedName) {
      showToast('กรุณาระบุชื่อซัพพลายเออร์');
      return;
    }

    const payload = {
      name: trimmedName,
      contact: formData.contact.trim() || null,
      area: formData.area.trim() || null,
      note: formData.note.trim() || null,
      is_active: formData.is_active,
    };

    setIsSaving(true);
    try {
      if (editingSupplier) {
        await api(`/suppliers/${editingSupplier.id}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        showToast('แก้ไขข้อมูลซัพพลายเออร์แล้ว');
      } else {
        await api('/suppliers', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        showToast('เพิ่มซัพพลายเออร์แล้ว');
      }
      setIsModalOpen(false);
      setEditingSupplier(null);
      await loadSuppliers();
    } catch (error) {
      showToast(error.message || 'ไม่สามารถบันทึกข้อมูลซัพพลายเออร์ได้');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (supplier) => {
    const displayName = partnerName(supplier, 'ซัพพลายเออร์');
    if (!await confirm(`ต้องการลบซัพพลายเออร์ "${displayName}" ใช่หรือไม่?`)) return;

    try {
      await api(`/suppliers/${supplier.id}`, { method: 'DELETE' });
      showToast('ลบซัพพลายเออร์แล้ว');
      if (suppliers.length === 1 && offset > 0) {
        setOffset((prev) => Math.max(0, prev - PAGE_LIMIT));
      } else {
        await loadSuppliers();
      }
    } catch (error) {
      showToast(error.message || 'ไม่สามารถลบซัพพลายเออร์ได้');
    }
  };

  const renderEncryptedField = (value, isMasked, fallback = '-') => {
    if (!value) {
      return <span className="text-muted">{fallback}</span>;
    }
    if (isMasked) {
      return (
        <span className="font-mono text-muted break-all" title={value}>
          {value}
        </span>
      );
    }
    return value;
  };

  const pageStart = total === 0 ? 0 : offset + 1;
  const pageEnd = Math.min(offset + suppliers.length, total);
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_LIMIT < total;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="ซัพพลายเออร์" description="จัดการข้อมูลผู้จำหน่ายวัตถุดิบ">
        <button type="button" onClick={openCreateModal} className={buttonClass.primary}>
          <Plus size={16} aria-hidden="true" />
          เพิ่มซัพพลายเออร์
        </button>
      </PageHeader>

      {role && !isOwner && (
        <div className="flex items-center gap-2.5 rounded-[18px] bg-warn px-4 py-3 text-[13px] text-warn-ink">
          ข้อมูลซัพพลายเออร์ถูกเข้ารหัสสำหรับสิทธิ์การใช้งานปัจจุบัน ({role})
        </div>
      )}

      <div className="flex flex-col gap-3 rounded-card border border-line bg-surface p-5 shadow-card md:flex-row md:items-center md:justify-between">
        <label className={`${inputClass} flex flex-1 items-center gap-2 focus-within:border-accent md:max-w-md`}>
          <Search size={16} className="shrink-0 text-muted" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            className="w-full bg-transparent text-sm text-ink outline-none placeholder:text-muted"
            placeholder="ค้นหาชื่อซัพพลายเออร์"
            aria-label="ค้นหาชื่อซัพพลายเออร์"
          />
        </label>

        <div className="flex flex-wrap items-center justify-between gap-3 md:justify-end">
          <label className="inline-flex min-h-11 cursor-pointer select-none items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={includeInactive}
              onChange={handleToggleInactive}
            />
            <span>แสดงรายการที่ปิดใช้งาน</span>
          </label>
          <span className="text-[13px] text-muted">
            ทั้งหมด {total} รายการ
          </span>
        </div>
      </div>

      {errorMessage && (
        <div role="alert" className="rounded-[18px] bg-rose-100 px-4 py-3 text-sm text-low">
          {errorMessage}
        </div>
      )}

      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="min-w-full text-left text-sm">
            <thead className="text-[13px] text-muted">
              <tr>
                <th className="px-4 py-3 font-semibold">ชื่อ</th>
                <th className="px-4 py-3 font-semibold">ติดต่อ</th>
                <th className="px-4 py-3 font-semibold">พื้นที่</th>
                <th className="px-4 py-3 font-semibold">หมายเหตุ</th>
                <th className="px-4 py-3 font-semibold">สถานะ</th>
                <th className="px-4 py-3 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={6} className="px-4 py-8 text-center text-muted">
                    กำลังโหลดข้อมูลซัพพลายเออร์...
                  </td>
                </tr>
              )}

              {!isLoading && suppliers.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-4 py-10 text-center text-muted">
                    ไม่พบข้อมูลซัพพลายเออร์
                  </td>
                </tr>
              )}

              {!isLoading && suppliers.map((supplier) => {
                const hasDuplicateName = Array.isArray(supplier.warnings)
                  && supplier.warnings.includes('duplicate_name');

                return (
                  <tr key={supplier.id} data-focus={`suppliers-${supplier.id}`} className="border-t border-line hover:bg-track/40">
                    <td className="px-4 py-3 font-medium text-ink">
                      <div className="flex flex-wrap items-center gap-2">
                        <span>{renderEncryptedField(supplier.name, supplier.is_masked)}</span>
                        {hasDuplicateName && (
                          <span className="inline-flex items-center gap-1 rounded-[10px] bg-warn px-2.5 py-0.5 text-xs font-semibold text-warn-ink">
                            <AlertTriangle size={12} />
                            ชื่อซ้ำ
                          </span>
                        )}
                        {supplier.decrypt_failed && (
                          <span className="inline-flex items-center gap-1 rounded-[10px] bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-low">
                            <AlertTriangle size={12} />
                            ถอดรหัสไม่สำเร็จ
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {renderEncryptedField(supplier.contact, supplier.is_masked)}
                    </td>
                    <td className="px-4 py-3 text-muted">
                      {renderEncryptedField(supplier.area, supplier.is_masked)}
                    </td>
                    <td className="max-w-xs px-4 py-3 text-muted">
                      {renderEncryptedField(supplier.note, supplier.is_masked)}
                    </td>
                    <td className="px-4 py-3">
                      {supplier.is_active ? (
                        <span className="inline-flex rounded-[10px] bg-green-1 px-2.5 py-0.5 text-xs font-semibold text-accent">
                          ใช้งาน
                        </span>
                      ) : (
                        <span className="inline-flex rounded-[10px] bg-track px-2.5 py-0.5 text-xs font-semibold text-muted">
                          ปิดใช้งาน
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => openEditModal(supplier)}
                          disabled={supplier.is_masked}
                          title={supplier.is_masked ? 'ไม่มีสิทธิ์แก้ไขข้อมูลที่ถูกเข้ารหัส' : 'แก้ไขซัพพลายเออร์'}
                          aria-label="แก้ไขซัพพลายเออร์"
                          className={buttonClass.icon}
                        >
                          <Pencil size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(supplier)}
                          title="ลบซัพพลายเออร์"
                          aria-label="ลบซัพพลายเออร์"
                          className={`${buttonClass.icon} hover:bg-low/10 hover:text-low`}
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {total > PAGE_LIMIT && (
          <div className="flex flex-col items-center justify-between gap-3 border-t border-line px-5 py-3 text-[13px] text-muted sm:flex-row">
            <span>
              แสดง {pageStart}–{pageEnd} จาก {total} รายการ
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={!hasPrev || isLoading}
                onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_LIMIT))}
                className={buttonClass.secondary}
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={!hasNext || isLoading}
                onClick={() => setOffset((prev) => prev + PAGE_LIMIT)}
                className={buttonClass.secondary}
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      <Modal
        isOpen={isModalOpen}
        title={editingSupplier ? 'แก้ไขซัพพลายเออร์' : 'เพิ่มซัพพลายเออร์'}
        onClose={closeModal}
      >
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="supplier-name" className="mb-1 block text-sm font-medium text-ink">
              ชื่อซัพพลายเออร์ <span className="text-low">*</span>
            </label>
            <input
              id="supplier-name"
              type="text"
              required
              maxLength={160}
              value={formData.name}
              onChange={(event) => setFormData((prev) => ({ ...prev, name: event.target.value }))}
              placeholder="เช่น ร้านเกษตรอินทรีย์รุ่งเรือง"
              className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor="supplier-contact" className="mb-1 block text-sm font-medium text-ink">
              ติดต่อ
            </label>
            <input
              id="supplier-contact"
              type="text"
              maxLength={240}
              value={formData.contact}
              onChange={(event) => setFormData((prev) => ({ ...prev, contact: event.target.value }))}
              placeholder="เบอร์โทร / Line / อีเมล"
              className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor="supplier-area" className="mb-1 block text-sm font-medium text-ink">
              พื้นที่
            </label>
            <input
              id="supplier-area"
              type="text"
              maxLength={500}
              value={formData.area}
              onChange={(event) => setFormData((prev) => ({ ...prev, area: event.target.value }))}
              placeholder="เช่น อำเภอเมือง จังหวัดเชียงใหม่"
              className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent"
            />
          </div>

          <div>
            <label htmlFor="supplier-note" className="mb-1 block text-sm font-medium text-ink">
              หมายเหตุ
            </label>
            <textarea
              id="supplier-note"
              rows={3}
              maxLength={500}
              value={formData.note}
              onChange={(event) => setFormData((prev) => ({ ...prev, note: event.target.value }))}
              placeholder="รายละเอียดเพิ่มเติม เช่น เงื่อนไขการจัดส่ง"
              className="w-full border text-sm outline-none min-h-12 border-line shadow-sunken bg-surface text-ink rounded-input px-4 focus:border-accent py-3"
            />
          </div>

          <label className="inline-flex cursor-pointer select-none items-center gap-2 text-sm text-ink">
            <input
              type="checkbox"
              checked={formData.is_active}
              onChange={(event) => setFormData((prev) => ({ ...prev, is_active: event.target.checked }))}
            />
            <span>เปิดใช้งานซัพพลายเออร์นี้</span>
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={closeModal}
              disabled={isSaving}
              className={buttonClass.secondary}
            >
              ยกเลิก
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className={buttonClass.primary}
            >
              {isSaving ? 'กำลังบันทึก...' : 'บันทึก'}
            </button>
          </div>
        </form>
      </Modal>

      <Toast message={toast} visible={Boolean(toast)} />
    </div>
  );
}

export default Suppliers;
