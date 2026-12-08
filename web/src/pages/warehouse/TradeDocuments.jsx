import { Fragment, useEffect, useRef, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowUpFromLine,
  Ban,
  ChevronDown,
  ChevronUp,
  Eye,
  Lock,
} from 'lucide-react';
import Modal from '../../components/Modal';
import StockDocumentForm from '../../components/StockDocumentForm';
import ThaiDateInput from '../../components/ThaiDateInput';
import Toast from '../../components/Toast';
import { formatStockWarning } from '../../utils/stockWarnings';
import { api, getRole } from '../../lib/api';
import { formatThaiDate, formatThaiDateTime } from '../../utils/dateUtils';
import MaskedText from '../../components/MaskedText';
import { formatNumber, formatQuantity } from '../../utils/format';
import { MASKED_NUMBER, readAmount } from '../../utils/masking';
import { ChipGroup, PageHeader, buttonClass } from '../../components/ui';

const PAGE_LIMIT = 50;

const PURPOSE_LABELS = { sale: 'ส่งขาย', order: 'ส่งตามออเดอร์', other: 'ส่งออกอื่น ๆ' };

/** Stock documents; salesOnly shows just the outbound ones that are sales. */
function TradeDocuments({ salesOnly = false }) {
  const role = getRole();
  const isOwner = role === 'owner';

  const [documents, setDocuments] = useState([]);
  const [total, setTotal] = useState(0);
  const [offset, setOffset] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState('');

  const [docTypeTab, setDocTypeTab] = useState('');
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [expandedIds, setExpandedIds] = useState({});

  const [createDocType, setCreateDocType] = useState(null);

  const [editTarget, setEditTarget] = useState(null);
  const [editForm, setEditForm] = useState({ reference_no: '', note: '' });
  const [isUpdating, setIsUpdating] = useState(false);

  const [voidTarget, setVoidTarget] = useState(null);
  const [voidReason, setVoidReason] = useState('');
  const [isVoiding, setIsVoiding] = useState(false);

  const [toast, setToast] = useState('');
  const toastTimerRef = useRef(null);

  const showToast = (message) => {
    setToast(message);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(''), 5000);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    };
  }, []);

  const loadDocuments = async (nextOffset = offset) => {
    if (fromDate && toDate && fromDate > toDate) {
      setError('วันที่เริ่มต้นต้องไม่มากกว่าวันที่สิ้นสุด');
      setIsLoading(false);
      return;
    }
    setIsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams();
      if (salesOnly) params.set('sales_only', 'true');
      if (docTypeTab) params.set('doc_type', docTypeTab);
      if (fromDate) params.set('from', fromDate);
      if (toDate) params.set('to', toDate);
      if (statusFilter) params.set('status', statusFilter);
      params.set('limit', String(PAGE_LIMIT));
      params.set('offset', String(nextOffset));

      const data = await api(`/trade/documents?${params.toString()}`);
      setDocuments(data?.items || []);
      setTotal(data?.total ?? 0);
    } catch (err) {
      setError(err.message);
      showToast(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setOffset(0);
    loadDocuments(0);
  }, [docTypeTab, fromDate, toDate, statusFilter]);

  const handlePageChange = (nextOffset) => {
    setOffset(nextOffset);
    loadDocuments(nextOffset);
  };

  const toggleExpand = (docId) => {
    setExpandedIds((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  const recordFinance = async (doc) => {
    try {
      const updated = await api(`/trade/documents/${doc.id}/finance`, { method: 'POST' });
      setDocuments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      showToast(`ลงบัญชีเอกสาร ${updated.doc_no} แล้ว`);
    } catch (err) {
      showToast(err.message);
    }
  };

  const openEditModal = (doc) => {
    setEditTarget(doc);
    setEditForm({
      reference_no: doc.reference_no || '',
      note: doc.is_masked ? '' : doc.note || '',
    });
  };

  const handleEditSubmit = async (event) => {
    event.preventDefault();
    if (!editTarget) return;

    const payload = {
      reference_no: editForm.reference_no.trim() || null,
    };
    if (!editTarget.is_masked || editForm.note.trim()) {
      payload.note = editForm.note.trim() || null;
    }

    setIsUpdating(true);
    try {
      const updated = await api(`/trade/documents/${editTarget.id}`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setDocuments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setEditTarget(null);
      showToast(`อัปเดตเอกสาร ${updated.doc_no} แล้ว`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setIsUpdating(false);
    }
  };

  const openVoidModal = (doc) => {
    setVoidTarget(doc);
    setVoidReason('');
  };

  const handleVoidSubmit = async (event) => {
    event.preventDefault();
    if (!voidTarget) return;
    setIsVoiding(true);
    try {
      const updated = await api(`/trade/documents/${voidTarget.id}/void`, {
        method: 'POST',
        body: JSON.stringify({
          reason: voidReason.trim() || null,
        }),
      });
      setDocuments((prev) => prev.map((item) => (item.id === updated.id ? updated : item)));
      setVoidTarget(null);
      showToast(`ยกเลิกเอกสาร ${updated.doc_no} แล้ว`);
    } catch (err) {
      showToast(err.message);
    } finally {
      setIsVoiding(false);
    }
  };

  const clearFilters = () => {
    setDocTypeTab('');
    setFromDate('');
    setToDate('');
    setStatusFilter('');
  };

  const getPartnerDisplay = (doc) => {
    const isVoid = doc.status === 'void';
    if (doc.doc_type === 'inbound') {
      if (doc.supplier_name) {
        return <MaskedText value={doc.supplier_name} isMasked={doc.is_masked} strikethrough={isVoid} />;
      }
      if (doc.supplier_id) {
        return <span className={isVoid ? 'line-through' : ''}>ซัพพลายเออร์ (ไม่พบชื่อ)</span>;
      }
      return <span className="text-muted">-</span>;
    }
    if (doc.customer_name) {
      return <MaskedText value={doc.customer_name} isMasked={doc.is_masked} strikethrough={isVoid} />;
    }
    if (doc.customer_id) {
      return <span className={isVoid ? 'line-through' : ''}>ลูกค้า (ไม่พบชื่อ)</span>;
    }
    return <span className="text-muted">-</span>;
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        title={salesOnly ? 'รายการขาย' : 'รับเข้า-ส่งออก'}
        description={salesOnly ? 'การส่งขายและส่งตามออเดอร์ พร้อมยอดและสถานะรายรับ' : 'รับของเข้าคลังและส่งของออก'}
      >
        {!salesOnly && (
          <button type="button" onClick={() => setCreateDocType('inbound')} className={buttonClass.primary}>
            <ArrowDownToLine size={16} aria-hidden="true" /> รับเข้า
          </button>
        )}
        <button type="button" onClick={() => setCreateDocType('outbound')} className={salesOnly ? buttonClass.primary : buttonClass.secondary}>
          <ArrowUpFromLine size={16} aria-hidden="true" /> {salesOnly ? 'บันทึกการขาย' : 'ส่งออก'}
        </button>
      </PageHeader>

      {!isOwner && role && (
        <div className="flex items-center gap-2.5 rounded-[18px] bg-warn px-4 py-3 text-[13px] text-warn-ink">
          <Lock size={15} aria-hidden="true" />
          สิทธิ์ผู้ใช้งาน ({role}): ข้อมูลราคา ยอดเงิน ชื่อคู่ค้า และหมายเหตุบางส่วนถูกเข้ารหัสแสดงผล (Masked)
        </div>
      )}

      {/* Filters */}
      <div className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {salesOnly ? <span /> : (
            <ChipGroup
              label="ประเภทเอกสาร"
              value={docTypeTab}
              onChange={setDocTypeTab}
              options={[['', 'ทั้งหมด'], ['inbound', 'รับเข้า'], ['outbound', 'ส่งออก']]}
            />
          )}
          <span className="text-[13px] text-muted">ทั้งหมด {formatQuantity(total)} รายการ</span>
        </div>

        <div className="grid gap-3 md:grid-cols-4">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">ตั้งแต่วันที่</label>
            <ThaiDateInput value={fromDate} onChange={setFromDate} label="ตั้งแต่วันที่" />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">ถึงวันที่</label>
            <ThaiDateInput value={toDate} onChange={setToDate} label="ถึงวันที่" />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">สถานะ</label>
            <select
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              className="w-full border text-sm min-h-12 border-line shadow-sunken outline-none bg-surface text-ink rounded-input px-4 focus:border-accent"
              aria-label="กรองสถานะเอกสาร"
            >
              <option value="">ทุกสถานะ</option>
              <option value="posted">บันทึกแล้ว (Posted)</option>
              <option value="void">ยกเลิกแล้ว (Void)</option>
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="button"
              onClick={clearFilters}
              className={`${buttonClass.secondary} w-full`}
            >
              ล้างตัวกรอง
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div role="alert" className="rounded-[18px] bg-rose-100 px-4 py-3 text-sm text-low">
          {error}
        </div>
      )}

      {/* Documents Table */}
      <div className="overflow-hidden rounded-card border border-line bg-surface shadow-card">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left text-sm">
            <thead className="text-[13px] text-muted">
              <tr>
                <th className="w-10 px-3 py-3" aria-label="ขยายแถว" />
                <th className="px-4 py-3 font-semibold">เลขที่</th>
                <th className="px-4 py-3 font-semibold">ประเภท</th>
                <th className="px-4 py-3 font-semibold">วันที่</th>
                <th className="px-4 py-3 font-semibold">คู่ค้า</th>
                <th className="px-4 py-3 text-right font-semibold">ยอดรวม</th>
                <th className="px-4 py-3 font-semibold">สถานะ</th>
                <th className="px-4 py-3 text-right font-semibold">จัดการ</th>
              </tr>
            </thead>
            <tbody>
              {isLoading && (
                <tr>
                  <td colSpan={8} className="px-4 py-10 text-center text-muted">
                    กำลังโหลดข้อมูลเอกสาร...
                  </td>
                </tr>
              )}
              {!isLoading && documents.length === 0 && (
                <tr>
                  <td colSpan={8} className="px-4 py-12 text-center text-muted">
                    ไม่พบเอกสารตามเงื่อนไขที่เลือก
                  </td>
                </tr>
              )}
              {!isLoading &&
                documents.map((doc) => {
                  const isExpanded = Boolean(expandedIds[doc.id]);
                  const isVoid = doc.status === 'void';
                  const isInbound = doc.doc_type === 'inbound';
                  const totalMeta = readAmount(doc.total_amount, doc);

                  return (
                    <Fragment key={doc.id}>
                      <tr
                        data-focus={`stock_documents-${doc.id}`}
                        onClick={() => toggleExpand(doc.id)}
                        className={`cursor-pointer border-t border-line transition-colors hover:bg-track/40 ${
                          isVoid ? 'text-muted' : ''
                        }`}
                      >
                        <td className="px-3 py-3 text-muted">
                          {isExpanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
                        </td>
                        <td className="px-4 py-3 font-medium">
                          <div className={`whitespace-nowrap ${isVoid ? 'line-through' : ''}`}>
                            {doc.doc_no}
                          </div>
                          {doc.reference_no && (
                            <div className={`whitespace-nowrap text-xs font-normal text-muted ${isVoid ? 'line-through' : ''}`}>
                              อ้างอิง {doc.reference_no}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {isInbound ? (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] bg-green-1 px-2.5 py-0.5 text-xs font-semibold text-accent">
                              <ArrowDownToLine size={12} aria-hidden="true" />
                              รับเข้า
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] bg-sand px-2.5 py-0.5 text-xs font-semibold text-sand-ink">
                              <ArrowUpFromLine size={12} aria-hidden="true" />
                              {PURPOSE_LABELS[doc.purpose] || 'ส่งออก (ไม่ระบุ)'}
                            </span>
                          )}
                          {doc.order_no && <div className="mt-1 whitespace-nowrap text-xs text-muted">{doc.order_no}</div>}
                        </td>
                        <td className={`whitespace-nowrap px-4 py-3 ${isVoid ? 'line-through' : ''}`}>
                          {formatThaiDate(doc.doc_date)}
                        </td>
                        <td className="px-4 py-3">
                          {getPartnerDisplay(doc)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 text-right">
                          {totalMeta.value === null ? '-' : totalMeta.isMasked ? MASKED_NUMBER : formatNumber(totalMeta.value)}
                          {totalMeta.value !== null && !isVoid && (
                            <div className={`text-xs ${doc.finance_recorded ? 'text-muted' : 'font-semibold text-warn-ink'}`}>
                              {doc.finance_recorded ? 'ลงบัญชีแล้ว' : 'ยังไม่ลงบัญชี'}
                            </div>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          <div className="space-y-1">
                            {isVoid ? (
                              <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-[10px] bg-rose-100 px-2.5 py-0.5 text-xs font-semibold text-low">
                                ยกเลิกแล้ว
                              </span>
                            ) : (
                              <span className="inline-flex items-center whitespace-nowrap rounded-[10px] bg-track px-2.5 py-0.5 text-xs font-semibold text-muted">
                                บันทึกแล้ว
                              </span>
                            )}
                            {isVoid && (
                              <div className="text-xs text-low">
                                เหตุผล:{' '}
                                {doc.void_reason ? (
                                  <MaskedText value={doc.void_reason} isMasked={doc.is_masked} />
                                ) : (
                                  '-'
                                )}
                              </div>
                            )}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5" onClick={(e) => e.stopPropagation()}>
                            <button
                              type="button"
                              onClick={() => toggleExpand(doc.id)}
                              className={`${buttonClass.compact} whitespace-nowrap`}
                              title="ดูรายละเอียด"
                              aria-label={`ดูรายละเอียด ${doc.doc_no}`}
                            >
                              <Eye size={15} aria-hidden="true" />
                              <span className="hidden sm:inline">{isExpanded ? 'ซ่อน' : 'ดูรายการ'}</span>
                            </button>
                            {!isVoid && !doc.finance_recorded && totalMeta.value !== null && (
                              <button type="button" onClick={() => recordFinance(doc)} className={`${buttonClass.compact} whitespace-nowrap text-accent`}>
                                {isInbound ? 'ลงรายจ่าย' : 'ลงรายรับ'}
                              </button>
                            )}
                            {!isVoid && (
                              <button
                                type="button"
                                onClick={() => openVoidModal(doc)}
                                className={`${buttonClass.compactDanger} whitespace-nowrap`}
                                title="ยกเลิกเอกสาร"
                                aria-label={`ยกเลิกเอกสาร ${doc.doc_no}`}
                              >
                                <Ban size={15} aria-hidden="true" />
                                <span className="hidden sm:inline">ยกเลิก</span>
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>

                      {isExpanded && (
                        <tr className="border-t border-line bg-track/40">
                          <td colSpan={8} className="px-6 py-4">
                            <div className="space-y-4">
                              {/* Metadata & Actions */}
                              <div className="flex flex-col gap-3 rounded-[18px] border border-line bg-surface p-4 sm:flex-row sm:items-start sm:justify-between">
                                <div className="grid flex-1 gap-2 text-[13px] sm:grid-cols-2 lg:grid-cols-4">
                                  <div>
                                    <span className="text-muted">เลขที่อ้างอิง: </span>
                                    <span className={isVoid ? 'line-through' : 'font-medium'}>
                                      {doc.reference_no || '-'}
                                    </span>
                                  </div>
                                  <div>
                                    <span className="text-muted">รอบปลูก: </span>
                                    <span className="font-medium">{doc.crop_cycle_label || '-'}</span>
                                  </div>
                                  <div>
                                    <span className="text-muted">ยอดรวม: </span>
                                    {totalMeta.value !== null ? (
                                      totalMeta.isMasked ? (
                                        <MaskedText value={totalMeta.value} isMasked strikethrough={isVoid} />
                                      ) : (
                                        <span className={`font-semibold ${isVoid ? 'line-through' : ''}`}>
                                          {formatNumber(totalMeta.value)} บาท
                                        </span>
                                      )
                                    ) : (
                                      <span>-</span>
                                    )}
                                  </div>
                                  <div>
                                    <span className="text-muted">สร้างเมื่อ: </span>
                                    <span>{formatThaiDateTime(doc.created_at)}</span>
                                  </div>
                                  <div className="sm:col-span-2 lg:col-span-4">
                                    <span className="text-muted">หมายเหตุ: </span>
                                    {doc.note ? (
                                      <MaskedText value={doc.note} isMasked={doc.is_masked} strikethrough={isVoid} />
                                    ) : (
                                      <span>-</span>
                                    )}
                                  </div>
                                  {isVoid && (
                                    <div className="text-low sm:col-span-2 lg:col-span-4">
                                      <span className="font-medium">ยกเลิกเมื่อ {formatThaiDateTime(doc.voided_at)}</span>
                                      {' · '}
                                      <span>เหตุผล: </span>
                                      {doc.void_reason ? (
                                        <MaskedText value={doc.void_reason} isMasked={doc.is_masked} />
                                      ) : (
                                        <span>ไม่ได้ระบุ</span>
                                      )}
                                    </div>
                                  )}
                                  {doc.warnings?.length > 0 && (
                                    <div className="rounded-tile bg-warn px-3 py-1.5 text-warn-ink sm:col-span-2 lg:col-span-4">
                                      คำเตือน: {doc.warnings.map((warning) => formatStockWarning(warning, doc.is_masked ? {} : Object.fromEntries(doc.lines.map((line) => [line.product_id, line.product_name])))).join(', ')}
                                    </div>
                                  )}
                                </div>

                                {!isVoid && (
                                  <div className="flex shrink-0 items-center gap-2">
                                    <button
                                      type="button"
                                      onClick={() => openEditModal(doc)}
                                      className={buttonClass.compact}
                                    >
                                      แก้ไขอ้างอิง/หมายเหตุ
                                    </button>
                                  </div>
                                )}
                              </div>

                              {/* Line Items Table */}
                              <div className="overflow-hidden rounded-[18px] border border-line bg-surface">
                                <table className="min-w-full text-left text-[13px]">
                                  <thead className="text-muted">
                                    <tr>
                                      <th className="px-3 py-2 font-semibold">#</th>
                                      <th className="px-3 py-2 font-semibold">รายการ</th>
                                      <th className="px-3 py-2 text-right font-semibold">จำนวน</th>
                                      <th className="px-3 py-2 font-semibold">หน่วย</th>
                                      <th className="px-3 py-2 text-right font-semibold">ราคา/หน่วย</th>
                                      <th className="px-3 py-2 text-right font-semibold">รวมเป็นเงิน</th>
                                    </tr>
                                  </thead>
                                  <tbody>
                                    {(!doc.lines || doc.lines.length === 0) && (
                                      <tr>
                                        <td colSpan={6} className="px-3 py-4 text-center text-muted">
                                          ไม่มีรายการ
                                        </td>
                                      </tr>
                                    )}
                                    {(doc.lines || []).map((line) => {
                                      const lineMasked = Boolean(line.is_masked || doc.is_masked);
                                      return (
                                        <tr
                                          key={line.id || line.line_no}
                                          className={`border-t border-line ${isVoid ? 'text-muted line-through' : ''}`}
                                        >
                                          <td className="px-3 py-2">{line.line_no}</td>
                                          <td className="px-3 py-2">
                                            <MaskedText
                                              value={line.product_name}
                                              isMasked={lineMasked}
                                              strikethrough={isVoid}
                                            />
                                          </td>
                                          <td className="px-3 py-2 text-right">{formatQuantity(line.quantity)}</td>
                                          <td className="px-3 py-2">{line.unit || '-'}</td>
                                          <td className="px-3 py-2 text-right">
                                            {line.unit_price !== null && line.unit_price !== undefined ? (
                                              lineMasked ? (
                                                <MaskedText value={line.unit_price} isMasked strikethrough={isVoid} />
                                              ) : (
                                                formatNumber(line.unit_price)
                                              )
                                            ) : (
                                              '-'
                                            )}
                                          </td>
                                          <td className="px-3 py-2 text-right font-medium">
                                            {line.line_amount !== null && line.line_amount !== undefined ? (
                                              lineMasked ? (
                                                <MaskedText value={line.line_amount} isMasked strikethrough={isVoid} />
                                              ) : (
                                                formatNumber(line.line_amount)
                                              )
                                            ) : (
                                              '-'
                                            )}
                                          </td>
                                        </tr>
                                      );
                                    })}
                                  </tbody>
                                </table>
                              </div>
                            </div>
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  );
                })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {total > PAGE_LIMIT && (
          <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[13px] text-muted">
            <span>
              แสดง {offset + 1} - {Math.min(offset + documents.length, total)} จาก {total} รายการ
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={offset === 0 || isLoading}
                onClick={() => handlePageChange(Math.max(0, offset - PAGE_LIMIT))}
                className={buttonClass.secondary}
              >
                ก่อนหน้า
              </button>
              <button
                type="button"
                disabled={offset + PAGE_LIMIT >= total || isLoading}
                onClick={() => handlePageChange(offset + PAGE_LIMIT)}
                className={buttonClass.secondary}
              >
                ถัดไป
              </button>
            </div>
          </div>
        )}
      </div>

      <StockDocumentForm
        docType={createDocType}
        onClose={() => setCreateDocType(null)}
        onSaved={(text) => { setCreateDocType(null); showToast(text); setOffset(0); loadDocuments(0); }}
      />

      {/* Edit Reference / Note Modal */}
      <Modal
        isOpen={Boolean(editTarget)}
        title={`แก้ไขเอกสาร ${editTarget?.doc_no || ''}`}
        onClose={() => !isUpdating && setEditTarget(null)}
      >
        <form onSubmit={handleEditSubmit} className="space-y-4 text-sm">
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">เลขที่อ้างอิง</label>
            <input
              type="text"
              maxLength={120}
              value={editForm.reference_no}
              onChange={(event) => setEditForm((prev) => ({ ...prev, reference_no: event.target.value }))}
              className="w-full border text-sm min-h-12 border-line shadow-sunken outline-none bg-surface text-ink rounded-input px-4 focus:border-accent"
            />
          </div>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">หมายเหตุ</label>
            <textarea
              rows={3}
              maxLength={500}
              value={editForm.note}
              onChange={(event) => setEditForm((prev) => ({ ...prev, note: event.target.value }))}
              placeholder={editTarget?.is_masked ? 'กรอกหมายเหตุใหม่เพื่อแทนที่ค่าเดิม (ไม่กรอกจะคงค่าเดิม)' : ''}
              className="w-full border text-sm min-h-12 border-line shadow-sunken outline-none bg-surface text-ink rounded-input px-4 focus:border-accent py-3"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditTarget(null)}
              disabled={isUpdating}
              className={buttonClass.secondary}
            >
              ปิด
            </button>
            <button
              type="submit"
              disabled={isUpdating}
              className={buttonClass.primary}
            >
              {isUpdating ? 'กำลังบันทึก...' : 'บันทึกการแก้ไข'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Void Confirmation Modal */}
      <Modal
        isOpen={Boolean(voidTarget)}
        title={`ยืนยันการยกเลิกเอกสาร ${voidTarget?.doc_no || ''}`}
        onClose={() => !isVoiding && setVoidTarget(null)}
      >
        <form onSubmit={handleVoidSubmit} className="space-y-4 text-sm">
          <p className="rounded-[18px] bg-rose-100 px-4 py-3 text-[13px] text-low">
            การยกเลิกเอกสารจะเปลี่ยนสถานะเป็นยกเลิก (Void) และกลับยอดคลังและการเงินที่เกี่ยวข้อง ไม่สามารถย้อนกลับได้
          </p>
          <div>
            <label className="mb-1.5 block text-[13px] font-medium text-muted">เหตุผลการยกเลิก</label>
            <textarea
              rows={3}
              maxLength={500}
              value={voidReason}
              onChange={(event) => setVoidReason(event.target.value)}
              placeholder="ระบุเหตุผลการยกเลิกเอกสาร (ไม่บังคับ)"
              className="w-full border text-sm min-h-12 border-line shadow-sunken outline-none bg-surface text-ink rounded-input px-4 focus:border-accent py-3"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setVoidTarget(null)}
              disabled={isVoiding}
              className={buttonClass.secondary}
            >
              กลับ
            </button>
            <button
              type="submit"
              disabled={isVoiding}
              className="inline-flex items-center gap-1.5 px-5 text-sm font-semibold disabled:opacity-50 rounded-full min-h-11 justify-center bg-low text-surface shadow-raised hover:brightness-110"
            >
              <Ban size={15} />
              {isVoiding ? 'กำลังยกเลิก...' : 'ยืนยันการยกเลิก'}
            </button>
          </div>
        </form>
      </Modal>

      <Toast message={toast} visible={Boolean(toast)} />
    </div>
  );
}

export default TradeDocuments;
