// Status pill (UI_GUIDE 6): 12px, 600, 10px corners, tinted with the status colour.
const growing = 'bg-green-2/45 text-ink';
const ready = 'bg-accent text-on-accent';
const calm = 'bg-track text-muted';
const warn = 'bg-warn text-warn-ink';
const low = 'bg-rose-100 text-low';

const styles = {
  อนุบาล: 'bg-green-1 text-ink',
  'สร้างพุ่ม': growing,
  'พร้อมเก็บเกี่ยว': ready,
  'กำลังเก็บเกี่ยว': ready,
  'เก็บเกี่ยวแล้ว': calm,
  ว่าง: 'border border-dashed border-muted text-muted',
  'กำลังปลูก': growing,
  'เก็บเกี่ยว': ready,
  'พักแปลง': warn,
  'ใกล้หมด': low,
  'ปกติ': 'bg-green-1 text-ink',
  'พร้อมจำหน่าย': ready,
  'กำลังส่ง': warn,
};

function StatusBadge({ status }) {
  return <span className={`inline-flex items-center whitespace-nowrap rounded-[10px] px-2.5 py-0.5 text-xs font-semibold ${styles[status] || calm}`}>{status}</span>;
}

export default StatusBadge;
