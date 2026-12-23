import { useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import Navbar from '../components/Navbar';
import SystemNotices from '../components/SystemNotices';
import DisplayPicker from '../components/DisplayPicker';
import { useFocusTarget } from '../lib/useFocusTarget';

function DashboardLayout({ children, onLogout }) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const section = useLocation().pathname.split('/')[1];
  useFocusTarget();

  return (
    <div className="min-h-screen text-ink">
      {mobileOpen && <button type="button" aria-label="ปิดเมนู" onClick={() => setMobileOpen(false)} className="fixed inset-0 z-30 bg-black/45 md:hidden" />}
      <Sidebar
        collapsed={collapsed}
        mobileOpen={mobileOpen}
        onToggle={() => setCollapsed((prev) => !prev)}
        onNavigate={() => setMobileOpen(false)}
        onLogout={onLogout}
      />
      <div className={`min-h-screen transition-[margin] duration-300 ease-out ${collapsed ? 'md:ml-[92px]' : 'md:ml-64'}`}>
        <Navbar onMenuToggle={() => setMobileOpen((prev) => !prev)} />
        {/* Keyed by section so each page fades in when it is opened. */}
        <main key={section} className="rise-in mx-auto w-full max-w-[1600px] px-4 py-5 sm:px-6 md:px-8 md:py-7">
          {children || <Outlet />}
        </main>
      </div>
      <SystemNotices />
      <DisplayPicker />
    </div>
  );
}

export default DashboardLayout;
