import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Bell, Check, Eye, Lightbulb, X } from 'lucide-react';
import { api } from '../../lib/api';
import { formatThaiDateTime } from '../../utils/dateUtils';
import { ChipGroup, PageHeader, buttonClass } from '../../components/ui';

const PAGE_LIMIT = 50;

const KIND_OPTIONS = [
  { value: '', label: 'ทั้งหมด' },
  { value: 'insight', label: 'ข้อมูลวิเคราะห์' },
  { value: 'recommendation', label: 'คำแนะนำ' },
  { value: 'alert', label: 'การแจ้งเตือน' },
];

const STATUS_OPTIONS = [
  { value: '', label: 'ทั้งหมด' },
  { value: 'new', label: 'ใหม่' },
  { value: 'seen', label: 'อ่านแล้ว' },
  { value: 'dismissed', label: 'ละเว้น' },
  { value: 'done', label: 'เสร็จสิ้น' },
];

const KIND_BADGE_MAP = {
  insight: {
    label: 'ข้อมูลวิเคราะห์',
    className: 'bg-green-1 text-ink',
  },
  recommendation: {
    label: 'คำแนะนำ',
    className: 'bg-pill text-pill-ink',
  },
  alert: {
    label: 'การแจ้งเตือน',
    className: 'bg-rose-100 text-low',
  },
};

const STATUS_BADGE_MAP = {
  new: {
    label: 'ใหม่',
    className: 'bg-green-1 text-ink',
  },
  seen: {
    label: 'อ่านแล้ว',
    className: 'bg-track text-muted',
  },
  dismissed: {
    label: 'ละเว้น',
    className: 'bg-track text-muted',
  },
  done: {
    label: 'เสร็จสิ้น',
    className: 'bg-pill text-pill-ink',
  },
};

const SEVERITY_MAP = {
  low: {
    label: 'ต่ำ',
    icon: Lightbulb,
    iconClassName: 'bg-green-1 text-accent border-transparent',
    badgeClassName: 'bg-green-1 text-ink',
  },
  medium: {
    label: 'ปานกลาง',
    icon: Bell,
    iconClassName: 'bg-warn text-warn-ink border-transparent',
    badgeClassName: 'bg-warn text-warn-ink',
  },
  high: {
    label: 'สูง',
    icon: AlertCircle,
    iconClassName: 'bg-rose-100 text-low border-transparent',
    badgeClassName: 'bg-rose-100 text-low',
  },
  critical: {
    label: 'วิกฤต',
    icon: AlertCircle,
    iconClassName: 'bg-low text-surface border-transparent',
    badgeClassName: 'bg-low text-surface',
  },
};

const SOURCE_LABELS = {
  rule: 'กฎระบบ',
  model: 'โมเดลวิเคราะห์',
  manual: 'บันทึกเอง',
};

function truncateBody(text, maxLength = 100) {
  if (!text) return '-';
  if (text.length <= maxLength) return text;
  return `${text.slice(0, maxLength).trimEnd()}…`;
}

function Insights() {
  const [items, setItems] = useState([]);
  const [total, setTotal] = useState(0);
  const [kindFilter, setKindFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [offset, setOffset] = useState(0);
  const [expandedIds, setExpandedIds] = useState(() => new Set());
  const [isLoading, setIsLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [error, setError] = useState('');

  const loadInsights = useCallback(async () => {
    setIsLoading(true);
    setError('');
    try {
      const params = new URLSearchParams({
        kind: kindFilter,
        status: statusFilter,
        limit: String(PAGE_LIMIT),
        offset: String(offset),
      });
      const data = await api(`/insights?${params.toString()}`);
      setItems(Array.isArray(data?.items) ? data.items : []);
      setTotal(typeof data?.total === 'number' ? data.total : 0);
    } catch (err) {
      setError(err.message || 'ไม่สามารถโหลดข้อมูลเชิงลึกได้');
    } finally {
      setIsLoading(false);
    }
  }, [kindFilter, statusFilter, offset]);

  useEffect(() => {
    loadInsights();
  }, [loadInsights]);

  const handleKindChange = (value) => {
    setKindFilter(value);
    setOffset(0);
  };

  const handleStatusChange = (value) => {
    setStatusFilter(value);
    setOffset(0);
  };

  const toggleExpand = (id) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        next.add(id);
      }
      return next;
    });
  };

  const handleStatusUpdate = async (event, item, nextStatus) => {
    event.stopPropagation();
    if (updatingId === item.id || item.status === nextStatus) return;

    setUpdatingId(item.id);
    setError('');
    try {
      const updated = await api(`/insights/${item.id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: nextStatus }),
      });
      setItems((current) =>
        current.map((entry) =>
          entry.id === item.id
            ? updated && updated.id
              ? updated
              : { ...entry, status: nextStatus }
            : entry
        )
      );
    } catch (err) {
      setError(err.message || 'ไม่สามารถอัปเดตสถานะได้');
    } finally {
      setUpdatingId(null);
    }
  };

  const currentPageStart = total === 0 ? 0 : offset + 1;
  const currentPageEnd = Math.min(offset + items.length, total);
  const hasPrev = offset > 0;
  const hasNext = offset + PAGE_LIMIT < total;

  return (
    <div className="flex flex-col gap-5">
      <PageHeader title="ข้อมูลเชิงลึก" description="คำแนะนำ การแจ้งเตือน และข้อมูลวิเคราะห์">
        {!isLoading && <span className="text-sm text-muted">ทั้งหมด {total} รายการ</span>}
      </PageHeader>

      <section className="flex flex-col gap-4 rounded-card border border-line bg-surface p-5 shadow-card lg:flex-row lg:flex-wrap lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px] font-medium text-muted">ประเภท</span>
          <ChipGroup label="กรองตามประเภท" value={kindFilter} onChange={handleKindChange} options={KIND_OPTIONS.map((option) => [option.value, option.label])} />
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <span className="text-[13px] font-medium text-muted">สถานะ</span>
          <ChipGroup label="กรองตามสถานะ" value={statusFilter} onChange={handleStatusChange} options={STATUS_OPTIONS.map((option) => [option.value, option.label])} />
        </div>
      </section>

      {error && (
        <div role="alert" className="rounded-[18px] bg-rose-100 px-4 py-3 text-sm text-low">
          {error}
        </div>
      )}

      {isLoading ? (
        <div className="rounded-card border border-line bg-surface p-10 text-center text-sm text-muted shadow-card">
          กำลังโหลดข้อมูลเชิงลึก…
        </div>
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center gap-2 rounded-card border border-dashed border-line p-12 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-green-1 text-accent"><Lightbulb size={22} aria-hidden="true" /></span>
          <p className="m-0 font-display text-base font-bold">ยังไม่มีข้อมูลเชิงลึกในตัวกรองนี้</p>
          <p className="m-0 text-sm text-muted">ระบบจะเพิ่มคำแนะนำและการแจ้งเตือนให้เองเมื่อมีเรื่องที่ควรรู้</p>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {items.map((item) => {
            const severityInfo = SEVERITY_MAP[item.severity] || SEVERITY_MAP.low;
            const SeverityIcon = severityInfo.icon;
            const kindInfo = KIND_BADGE_MAP[item.kind] || {
              label: item.kind || '-',
              className: 'bg-track text-muted',
            };
            const statusInfo = STATUS_BADGE_MAP[item.status] || {
              label: item.status || '-',
              className: 'bg-track text-muted',
            };
            const isExpanded = expandedIds.has(item.id);
            const isUpdating = updatingId === item.id;
            const maskedClass = item.is_masked ? 'font-mono text-muted' : '';

            return (
              <article
                key={item.id}
                data-focus={`insights-${item.id}`}
                className="rounded-card border border-line bg-surface p-5 shadow-card"
              >
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="flex min-w-0 items-start gap-3">
                    <div
                      className={`mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-tile border ${severityInfo.iconClassName}`}
                      title={`ระดับความสำคัญ: ${severityInfo.label}`}
                    >
                      <SeverityIcon size={18} aria-hidden="true" />
                    </div>

                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <h2
                          className={`font-display text-lg font-bold ${
                            item.is_masked ? maskedClass : ''
                          }`}
                        >
                          {item.title || '-'}
                        </h2>
                        <span className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${kindInfo.className}`}>
                          {kindInfo.label}
                        </span>
                        <span className={`rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${statusInfo.className}`}>
                          {statusInfo.label}
                        </span>
                      </div>

                      <p
                        className={`text-sm leading-relaxed ${
                          item.is_masked ? maskedClass : 'text-muted'
                        } ${isExpanded ? 'whitespace-pre-wrap' : ''}`}
                      >
                        {isExpanded ? item.body || '-' : truncateBody(item.body, 100)}
                      </p>

                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-muted">
                        <span>สร้างเมื่อ {formatThaiDateTime(item.created_at)}</span>
                        <button type="button" onClick={() => toggleExpand(item.id)} aria-expanded={isExpanded} className="min-h-10 rounded-full font-semibold text-accent hover:underline">
                          {isExpanded ? 'ย่อรายละเอียด' : 'ดูรายละเอียด'}
                        </button>
                      </div>
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-wrap items-center gap-2 self-end sm:self-start">
                    <button
                      type="button"
                      onClick={(event) => handleStatusUpdate(event, item, 'seen')}
                      disabled={isUpdating || item.status === 'seen'}
                      title="ทำเครื่องหมายว่าอ่านแล้ว"
                      aria-label="ทำเครื่องหมายว่าอ่านแล้ว"
                      aria-pressed={item.status === 'seen'}
                      className={buttonClass.compact}
                    >
                      <Eye size={15} aria-hidden="true" />
                      <span>อ่านแล้ว</span>
                    </button>

                    <button
                      type="button"
                      onClick={(event) => handleStatusUpdate(event, item, 'done')}
                      disabled={isUpdating || item.status === 'done'}
                      title="ทำเครื่องหมายว่าเสร็จสิ้น"
                      aria-label="ทำเครื่องหมายว่าเสร็จสิ้น"
                      aria-pressed={item.status === 'done'}
                      className={buttonClass.compact}
                    >
                      <Check size={15} aria-hidden="true" />
                      <span>เสร็จสิ้น</span>
                    </button>

                    <button
                      type="button"
                      onClick={(event) => handleStatusUpdate(event, item, 'dismissed')}
                      disabled={isUpdating || item.status === 'dismissed'}
                      title="ละเว้นรายการนี้"
                      aria-label="ละเว้นรายการนี้"
                      aria-pressed={item.status === 'dismissed'}
                      className={buttonClass.compact}
                    >
                      <X size={15} aria-hidden="true" />
                      <span>ละเว้น</span>
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="mt-4 border-t border-line pt-3">
                    {item.decrypt_failed && (
                      <p className="mb-3 rounded-input bg-warn px-3 py-2 text-[13px] font-medium text-warn-ink">
                        ไม่สามารถถอดรหัสข้อมูลบางส่วนได้
                      </p>
                    )}
                    <dl className="m-0 grid gap-x-6 gap-y-2 text-[13px] sm:grid-cols-2 lg:grid-cols-3">
                      <div className="flex items-center gap-2">
                        <dt className="text-muted">ระดับความสำคัญ:</dt>
                        <dd className="m-0">
                          <span className={`rounded-[10px] px-2 py-0.5 font-semibold ${severityInfo.badgeClassName}`}>
                            {severityInfo.label}
                          </span>
                        </dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <dt className="text-muted">แหล่งที่มา:</dt>
                        <dd className="m-0 font-medium">
                          {SOURCE_LABELS[item.source] || item.source || '-'}
                        </dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <dt className="text-muted">อัปเดตล่าสุด:</dt>
                        <dd className="m-0">{formatThaiDateTime(item.updated_at)}</dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <dt className="text-muted">มีผลตั้งแต่:</dt>
                        <dd className="m-0">
                          {item.valid_from ? formatThaiDateTime(item.valid_from) : '-'}
                        </dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <dt className="text-muted">มีผลถึง:</dt>
                        <dd className="m-0">
                          {item.valid_until ? formatThaiDateTime(item.valid_until) : '-'}
                        </dd>
                      </div>
                      <div className="flex items-center gap-2">
                        <dt className="text-muted">รอบปลูก / งาน:</dt>
                        <dd className="m-0">
                          {item.crop_cycle_id ? `รอบ #${item.crop_cycle_id}` : '-'}
                          {item.task_id ? ` · งาน #${item.task_id}` : ''}
                        </dd>
                      </div>
                    </dl>
                  </div>
                )}
              </article>
            );
          })}

          {total > PAGE_LIMIT && (
            <div className="flex items-center justify-between rounded-card border border-line bg-surface px-5 py-3 text-[13px] text-muted shadow-card">
              <span>
                แสดง {currentPageStart}–{currentPageEnd} จาก {total} รายการ
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setOffset((prev) => Math.max(0, prev - PAGE_LIMIT))}
                  disabled={!hasPrev || isLoading}
                  className={buttonClass.secondary}
                >
                  ก่อนหน้า
                </button>
                <button
                  type="button"
                  onClick={() => setOffset((prev) => prev + PAGE_LIMIT)}
                  disabled={!hasNext || isLoading}
                  className={buttonClass.secondary}
                >
                  ถัดไป
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default Insights;
