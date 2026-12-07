// The main pages of the app. The sidebar shows one row per section; a section's sub-pages are the
// capsule tabs at the top of its pages (SectionTabs), not sidebar entries.
import { Boxes, CalendarDays, ClipboardList, CloudSun, House, Lightbulb, Settings, Sprout, Users, Wallet } from 'lucide-react';

export const SECTIONS = [
  { id: 'home', name: 'ภาพรวม', icon: House, to: '/', paths: [] },
  { id: 'calendar', name: 'ปฏิทิน', icon: CalendarDays, to: '/calendar', paths: ['/calendar'] },
  {
    id: 'farm', name: 'ฟาร์ม', icon: Sprout, to: '/plots', paths: ['/plots', '/activities', '/harvests'],
    tabs: [['/plots', 'รอบปลูก'], ['/activities', 'กิจกรรม'], ['/harvests', 'ผลผลิต']],
  },
  {
    id: 'weather', name: 'สภาพอากาศ', icon: CloudSun, to: '/weather', paths: ['/weather'],
    tabs: [['/weather', 'พยากรณ์'], ['/weather/history', 'บันทึกย้อนหลัง']],
  },
  {
    id: 'warehouse', name: 'คลัง', icon: Boxes, to: '/warehouse/items', paths: ['/warehouse'],
    tabs: [['/warehouse/items', 'รายการของ'], ['/warehouse/fresh', 'ของสด'], ['/warehouse/documents', 'รับเข้า-ส่งออก'], ['/warehouse/history', 'ประวัติ']],
  },
  {
    id: 'sales', name: 'การขาย', icon: ClipboardList, to: '/sales/orders', paths: ['/sales'],
    tabs: [['/sales/orders', 'ออเดอร์'], ['/sales/list', 'รายการขาย']],
  },
  { id: 'finance', name: 'การเงิน', icon: Wallet, to: '/finance', paths: ['/finance'] },
  {
    id: 'partners', name: 'คู่ค้า', icon: Users, to: '/partners/customers', paths: ['/partners'],
    tabs: [['/partners/customers', 'ลูกค้า'], ['/partners/suppliers', 'ซัพพลายเออร์']],
  },
  { id: 'insights', name: 'ข้อมูลเชิงลึก', icon: Lightbulb, to: '/insights', paths: ['/insights'] },
  {
    id: 'settings', name: 'ตั้งค่า', icon: Settings, to: '/settings', paths: ['/settings', '/system-log'],
    tabs: [['/settings', 'ตั้งค่า'], ['/system-log', 'บันทึกระบบ']],
  },
];

/** Sidebar groups: each is drawn in its own frame so the kinds of page read apart. */
export const SECTION_GROUPS = [
  { id: 'farm', name: 'งานฟาร์ม', sections: ['home', 'calendar', 'farm', 'weather'] },
  { id: 'trade', name: 'ค้าขาย', sections: ['warehouse', 'sales', 'finance', 'partners'] },
  { id: 'system', name: 'ข้อมูลและระบบ', sections: ['insights', 'settings'] },
];

export const sectionById = (id) => SECTIONS.find((section) => section.id === id);

/** The section a path belongs to (its own path or anything under it); the home page only for "/". */
export const sectionOf = (pathname) => (pathname === '/'
  ? SECTIONS[0]
  : SECTIONS.find((section) => section.paths.some((path) => pathname === path || pathname.startsWith(`${path}/`))));
