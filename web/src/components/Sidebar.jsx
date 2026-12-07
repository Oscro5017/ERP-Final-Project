import { Link, useLocation } from 'react-router-dom';
import { SECTION_GROUPS, sectionById, sectionOf } from './sections';
import { getRole } from '../lib/api';
import { ChevronLeft, ChevronRight, LogOut } from 'lucide-react';

// Expanded: a capsule row with icon and name. Collapsed: a round 48px button, so the active marker is a circle.
const rowBase = 'flex items-center rounded-full text-[15px] transition-colors duration-200';
const rowShape = (collapsed) => (collapsed ? 'h-12 w-12 shrink-0 justify-center' : 'min-h-11 gap-2.5 px-3.5');

function Sidebar({ collapsed, mobileOpen, onToggle, onNavigate, onLogout }) {
  const isCollapsed = collapsed && !mobileOpen;
  const location = useLocation();
  const role = getRole();
  const roleLabel = role === 'developer' ? 'นักพัฒนา' : role === 'owner' ? 'เจ้าของฟาร์ม' : 'ผู้ใช้งาน';
  // One row per section; its sub-pages are capsule tabs on the page itself.
  const activeSection = sectionOf(location.pathname)?.id;

  return (
    <aside
      className={`nav-panel fixed z-40 flex flex-col text-nav-icon transition-[width,transform] duration-300 ease-out
        inset-y-0 left-0 rounded-r-[28px] md:inset-y-4 md:left-4 md:translate-x-0
        ${isCollapsed ? 'md:rounded-full' : 'md:rounded-[36px]'}
        ${mobileOpen ? 'translate-x-0' : '-translate-x-[110%]'}
        ${isCollapsed ? 'md:w-[76px]' : 'w-[min(82vw,272px)] md:w-60'}`}
    >
      <div className={`flex items-center px-4 pt-6 pb-5 ${isCollapsed ? 'justify-center' : ''}`}>
        <Link to="/" onClick={onNavigate} aria-label="บ้านผักสดฟาร์ม หน้าภาพรวม" className={`flex min-w-0 items-center gap-3 rounded-full ${isCollapsed ? '' : 'pl-1'}`}>
          <span
            className={`flex shrink-0 items-center justify-center rounded-full bg-nav-active font-display font-bold text-nav-active-ink shadow-raised ring-4 ring-nav-ink/10 ${isCollapsed ? 'h-12 w-12 text-2xl' : 'h-14 w-14 text-[28px]'}`}
            aria-hidden="true"
          >
            บ
          </span>
          {!isCollapsed && (
            <span className="flex min-w-0 flex-col leading-tight">
              <span className="truncate font-display text-[19px] font-bold text-nav-ink">บ้านผักสดฟาร์ม</span>
              <span className="truncate text-[13px]">ระบบจัดการฟาร์ม</span>
            </span>
          )}
        </Link>
        <button
          type="button"
          onClick={onToggle}
          aria-label={isCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
          title={isCollapsed ? 'ขยายเมนู' : 'ย่อเมนู'}
          className="absolute top-[38px] -right-3.5 z-10 hidden h-7 w-7 items-center justify-center rounded-full border border-line bg-surface text-ink shadow-raised transition-colors hover:bg-track md:inline-flex"
        >
          {isCollapsed ? <ChevronRight size={15} aria-hidden="true" /> : <ChevronLeft size={15} aria-hidden="true" />}
        </button>
      </div>

      <nav aria-label="เมนูหลัก" className={`flex flex-1 flex-col overflow-y-auto pb-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden ${isCollapsed ? 'items-center gap-3 px-2 pt-1' : 'gap-3 px-3'}`}>
        {SECTION_GROUPS.map((group) => (
          <div
            key={group.id}
            role="group"
            aria-label={group.name}
            className={`flex flex-col border border-nav-ink/8 bg-nav-ink/5 ${isCollapsed ? 'items-center gap-2 rounded-full p-1.5' : 'gap-1 rounded-[26px] p-1.5'}`}
          >
            {!isCollapsed && <span aria-hidden="true" className="px-3.5 pt-1.5 pb-0.5 text-xs font-medium">{group.name}</span>}
            {group.sections.map((id) => {
              const section = sectionById(id);
              const Icon = section.icon;
              const isActive = section.id === activeSection;
              return (
                <Link
                  key={section.id}
                  to={section.to}
                  title={isCollapsed ? section.name : undefined}
                  aria-label={isCollapsed ? section.name : undefined}
                  aria-current={isActive ? 'page' : undefined}
                  onClick={onNavigate}
                  className={`${rowBase} ${rowShape(isCollapsed)} ${isActive ? 'bg-nav-active font-semibold text-nav-active-ink shadow-raised' : 'hover:bg-nav-ink/8 hover:text-nav-ink'}`}
                >
                  <Icon size={isCollapsed ? 20 : 18} aria-hidden="true" />
                  {!isCollapsed && <span>{section.name}</span>}
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Same frame and sizes as the menu groups: 44px circles expanded, 48px collapsed (the menu buttons' size). */}
      <div className={`mb-3 flex items-center border border-nav-ink/8 bg-nav-ink/5 p-1.5 rounded-full ${isCollapsed ? 'mx-auto flex-col gap-2' : 'mx-3 gap-2.5'}`}>
        <span
          className={`flex shrink-0 items-center justify-center rounded-full bg-pill font-display font-bold text-pill-ink ${isCollapsed ? 'h-12 w-12 text-base' : 'h-11 w-11 text-[15px]'}`}
          title={isCollapsed ? `${roleLabel} (${role || '—'})` : undefined}
          aria-hidden="true"
        >
          {role === 'developer' ? 'D' : 'O'}
        </span>
        {isCollapsed && <span className="sr-only">{roleLabel}</span>}
        {!isCollapsed && (
          <span className="flex min-w-0 flex-1 flex-col text-[13px] leading-tight">
            <span className="truncate text-sm font-semibold text-nav-ink">{roleLabel}</span>
            <span className="truncate">{role || '—'}</span>
          </span>
        )}
        <button
          type="button"
          onClick={onLogout}
          aria-label="ออกจากระบบ"
          title="ออกจากระบบ"
          className={`inline-flex shrink-0 items-center justify-center rounded-full bg-nav-ink/8 transition-colors hover:bg-nav-ink/15 hover:text-nav-ink ${isCollapsed ? 'h-12 w-12' : 'h-11 w-11'}`}
        >
          <LogOut size={18} aria-hidden="true" />
        </button>
      </div>
    </aside>
  );
}

export default Sidebar;
