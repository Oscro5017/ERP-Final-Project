import { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import { activeMenuItem, onMenuPath } from './sidebarMatch';
import { getRole } from '../lib/api';
import { useThemeMode } from '../lib/theme';
import {
  Boxes,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  CloudSun,
  House,
  Lightbulb,
  LogOut,
  Monitor,
  Moon,
  Settings,
  Sprout,
  Sun,
  Users,
  Wallet,
} from 'lucide-react';

const navigationGroups = [
  { id: 'farm', name: 'ฟาร์ม', icon: Sprout, children: [
    { name: 'รอบปลูก', to: '/plots' },
    { name: 'กิจกรรม', to: '/activities' },
    { name: 'ผลผลิต', to: '/plots?status=harvested' },
  ] },
  { id: 'weather', name: 'สภาพอากาศ', icon: CloudSun, children: [
    { name: 'พยากรณ์', to: '/weather#forecast' },
    { name: 'บันทึกย้อนหลัง', to: '/weather#history' },
  ] },
  { id: 'warehouse', name: 'คลัง', icon: Boxes, children: [
    { name: 'รายการของ', to: '/warehouse/items' },
    { name: 'ของสด', to: '/warehouse/fresh' },
    { name: 'รับเข้า-ส่งออก', to: '/warehouse/documents' },
    { name: 'ประวัติ', to: '/warehouse/history' },
  ] },
  { id: 'sales', name: 'การขาย', icon: ClipboardList, children: [
    { name: 'ออเดอร์', to: '/sales/orders' },
    { name: 'รายการขาย', to: '/sales/list' },
  ] },
  { id: 'finance', name: 'การเงิน', icon: Wallet, children: [
    { name: 'ภาพรวม', to: '/finance' },
    { name: 'รายงาน', disabled: true },
  ] },
  { id: 'partners', name: 'คู่ค้า', icon: Users, children: [
    { name: 'ลูกค้า', to: '/partners/customers' },
    { name: 'ซัพพลายเออร์', to: '/partners/suppliers' },
  ] },
  { id: 'insights', name: 'ข้อมูลเชิงลึก', icon: Lightbulb, children: [
    { name: 'คำแนะนำ', to: '/insights' },
  ] },
  { id: 'settings', name: 'ตั้งค่า', icon: Settings, children: [
    { name: 'การทำงานอัตโนมัติ', to: '/settings' },
    { name: 'บันทึกระบบ', to: '/system-log' },
  ] },
];

const themeModes = [
  ['system', 'ตามเครื่อง', Monitor],
  ['light', 'สว่าง', Sun],
  ['dark', 'มืด', Moon],
];

const rowBase = 'flex min-h-11 items-center rounded-full text-[15px] transition-colors duration-200';

function Sidebar({ collapsed, mobileOpen, onToggle, onNavigate, onLogout }) {
  const isCollapsed = collapsed && !mobileOpen;
  const location = useLocation();
  const [themeMode, setThemeMode] = useThemeMode();
  const role = getRole();
  const roleLabel = role === 'developer' ? 'นักพัฒนา' : role === 'owner' ? 'เจ้าของฟาร์ม' : 'ผู้ใช้งาน';
  const activeItem = activeMenuItem(navigationGroups.flatMap((group) => group.children), location);
  const activeGroup = navigationGroups.find((group) => group.children.some((item) => onMenuPath(item, location)))?.id;
  const [expandedGroup, setExpandedGroup] = useState(activeGroup || null);

  useEffect(() => {
    if (activeGroup) setExpandedGroup(activeGroup);
  }, [activeGroup]);

  const toggleGroup = (groupId) => {
    if (isCollapsed) onToggle();
    setExpandedGroup((current) => current === groupId ? null : groupId);
  };

  const nextTheme = themeModes[(themeModes.findIndex(([mode]) => mode === themeMode) + 1) % themeModes.length];
  const CurrentThemeIcon = themeModes.find(([mode]) => mode === themeMode)[2];

  return (
    <aside
      className={`nav-panel fixed z-40 flex flex-col text-nav-icon transition-[width,transform] duration-300 ease-out
        inset-y-0 left-0 rounded-r-[28px] md:inset-y-4 md:left-4 md:rounded-[28px] md:translate-x-0
        ${mobileOpen ? 'translate-x-0' : '-translate-x-[110%]'}
        ${isCollapsed ? 'md:w-[76px]' : 'w-[min(82vw,272px)] md:w-60'}`}
    >
      <div className={`flex items-center px-4 pt-6 pb-4 ${isCollapsed ? 'justify-center' : ''}`}>
        <Link to="/" onClick={onNavigate} className={`flex min-w-0 items-center gap-2.5 rounded-full ${isCollapsed ? '' : 'pl-2'}`}>
          <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-nav-active font-display text-base font-bold text-nav-active-ink" aria-hidden="true">บ</span>
          {!isCollapsed && <span className="truncate font-display text-[17px] font-bold text-nav-ink">บ้านผักสดฟาร์ม</span>}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={isCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
          title={isCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
          className="absolute top-8 -right-3.5 z-10 hidden h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-raised transition-colors hover:bg-track md:inline-flex"
        >
          {isCollapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
        </button>
      </div>

      <nav aria-label="เมนูหลัก" className={`flex flex-1 flex-col gap-1 overflow-y-auto pb-4 ${isCollapsed ? 'px-2.5' : 'px-4'}`}>
        <NavLink
          to="/"
          end
          title={isCollapsed ? 'ภาพรวม' : undefined}
          onClick={onNavigate}
          className={({ isActive }) => `${rowBase} ${isCollapsed ? 'justify-center' : 'gap-2.5 px-3.5'} ${isActive ? 'bg-nav-active font-semibold text-nav-active-ink shadow-raised' : 'hover:bg-nav-ink/8 hover:text-nav-ink'}`}
        >
          <House size={18} aria-hidden="true" />
          {!isCollapsed && <span>ภาพรวม</span>}
        </NavLink>
        <NavLink
          to="/calendar"
          title={isCollapsed ? 'ปฏิทิน' : undefined}
          onClick={onNavigate}
          className={({ isActive }) => `${rowBase} ${isCollapsed ? 'justify-center' : 'gap-2.5 px-3.5'} ${isActive ? 'bg-nav-active font-semibold text-nav-active-ink shadow-raised' : 'hover:bg-nav-ink/8 hover:text-nav-ink'}`}
        >
          <CalendarDays size={18} aria-hidden="true" />
          {!isCollapsed && <span>ปฏิทิน</span>}
        </NavLink>

        {navigationGroups.map((group) => {
          const Icon = group.icon;
          const isExpanded = !isCollapsed && expandedGroup === group.id;
          const hasActiveChild = group.children.some((item) => onMenuPath(item, location));

          return (
            <div key={group.id}>
              <button
                type="button"
                title={isCollapsed ? group.name : undefined}
                aria-label={isCollapsed ? group.name : undefined}
                aria-expanded={isExpanded}
                onClick={() => toggleGroup(group.id)}
                className={`${rowBase} w-full text-left ${isCollapsed ? 'justify-center' : 'gap-2.5 px-3.5'} ${hasActiveChild ? (isCollapsed ? 'bg-nav-active text-nav-active-ink shadow-raised' : 'font-semibold text-nav-ink') : 'hover:bg-nav-ink/8 hover:text-nav-ink'}`}
              >
                <Icon size={18} aria-hidden="true" />
                {!isCollapsed && <>
                  <span className="flex-1">{group.name}</span>
                  <ChevronDown size={15} aria-hidden="true" className={`transition-transform duration-200 ${isExpanded ? 'rotate-180' : ''}`} />
                </>}
              </button>

              <div className={`grid transition-[grid-template-rows] duration-250 ease-out ${isExpanded ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'}`}>
                <div className="overflow-hidden">
                  <div className="ml-[22px] flex flex-col gap-0.5 border-l border-nav-ink/12 py-1 pl-3">
                    {group.children.map((item) => {
                      if (item.disabled) {
                        return (
                          <div key={item.name} aria-disabled="true" className="flex min-h-10 cursor-not-allowed items-center justify-between gap-2 px-3 text-sm opacity-55">
                            <span>{item.name}</span>
                            <span className="text-xs">ยังไม่พร้อม</span>
                          </div>
                        );
                      }
                      const isActive = item === activeItem;
                      return (
                        <Link
                          key={item.name}
                          to={item.to}
                          onClick={onNavigate}
                          tabIndex={isExpanded ? undefined : -1}
                          aria-current={isActive ? 'page' : undefined}
                          className={`flex min-h-10 items-center rounded-full px-3 text-sm transition-colors duration-200 ${isActive ? 'bg-nav-active font-semibold text-nav-active-ink shadow-raised' : 'hover:bg-nav-ink/8 hover:text-nav-ink'}`}
                        >
                          {item.name}
                        </Link>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </nav>

      <div className={`m-3 mt-0 flex rounded-[20px] bg-nav-ink/6 p-2.5 ${isCollapsed ? 'flex-col items-center gap-2' : 'flex-col gap-2.5'}`}>
        <div className={`flex items-center gap-2.5 ${isCollapsed ? 'flex-col' : ''}`}>
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-pill text-sm font-bold text-pill-ink" aria-hidden="true">
            {role === 'developer' ? 'D' : 'O'}
          </span>
          {!isCollapsed && <span className="flex min-w-0 flex-1 flex-col text-[13px] leading-tight">
            <span className="truncate font-semibold text-nav-ink">{roleLabel}</span>
            <span>{role || '—'}</span>
          </span>}
          <button
            type="button"
            onClick={onLogout}
            aria-label="ออกจากระบบ"
            title="ออกจากระบบ"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-nav-ink/10 hover:text-nav-ink"
          >
            <LogOut size={18} aria-hidden="true" />
          </button>
        </div>
        {isCollapsed ? (
          <button
            type="button"
            onClick={() => setThemeMode(nextTheme[0])}
            aria-label={`ธีม: ${themeModes.find(([mode]) => mode === themeMode)[1]} (กดเพื่อเปลี่ยนเป็น${nextTheme[1]})`}
            title={`เปลี่ยนธีมเป็น${nextTheme[1]}`}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full transition-colors hover:bg-nav-ink/10 hover:text-nav-ink"
          >
            <CurrentThemeIcon size={18} aria-hidden="true" />
          </button>
        ) : (
          <div role="group" aria-label="ธีม" className="grid grid-cols-3 gap-1 rounded-full bg-black/20 p-1">
            {themeModes.map(([mode, label, ModeIcon]) => (
              <button
                key={mode}
                type="button"
                aria-pressed={themeMode === mode}
                aria-label={`ธีม${label}`}
                title={`ธีม${label}`}
                onClick={() => setThemeMode(mode)}
                className={`inline-flex h-9 items-center justify-center rounded-full transition-colors duration-200 ${themeMode === mode ? 'bg-nav-active text-nav-active-ink' : 'hover:text-nav-ink'}`}
              >
                <ModeIcon size={16} aria-hidden="true" />
              </button>
            ))}
          </div>
        )}
      </div>
    </aside>
  );
}

export default Sidebar;
