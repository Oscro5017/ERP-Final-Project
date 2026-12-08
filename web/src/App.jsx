import { lazy, Suspense, useState } from 'react';
import { Routes, Route, Navigate, Link } from 'react-router-dom';
import DashboardLayout from './layouts/DashboardLayout';
import Login from './pages/Login';
import { AutomationProvider } from './components/AutomationPrompt';
import { DialogProvider } from './components/DialogProvider';
import { clearToken, getToken } from './lib/api';
import { Splash } from './components/motion';
import { SectionLayout } from './components/SectionTabs';
import { useAppliedTheme } from './lib/theme';
import { buttonClass } from './components/ui';

// Each page loads when it is first opened, so the first screen downloads less.
const Dashboard = lazy(() => import('./pages/Dashboard'));
const Weather = lazy(() => import('./pages/farm/Weather'));
const WeatherHistory = lazy(() => import('./pages/farm/WeatherHistory'));
const FarmPlots = lazy(() => import('./pages/farm/FarmPlots'));
const PlotDetail = lazy(() => import('./pages/farm/PlotDetail'));
const Activities = lazy(() => import('./pages/farm/Activities'));
const Harvests = lazy(() => import('./pages/farm/Harvests'));
const FarmCalendar = lazy(() => import('./pages/farm/FarmCalendar'));
const Warehouse = lazy(() => import('./pages/warehouse/Warehouse'));
const Sales = lazy(() => import('./pages/sales/Sales'));
const Settings = lazy(() => import('./pages/Settings'));
const SystemLog = lazy(() => import('./pages/SystemLog'));
const Finance = lazy(() => import('./pages/finance/Finance'));
const Suppliers = lazy(() => import('./pages/warehouse/Suppliers'));
const Insights = lazy(() => import('./pages/finance/Insights'));
const CustomerPanel = lazy(() => import('./components/CustomerPanel'));

function NotFound() {
  return (
    <section className="mx-auto mt-10 flex max-w-md flex-col items-center gap-3 rounded-card border border-dashed border-line bg-surface px-6 py-12 text-center">
      <h1 className="m-0 font-display text-[26px] font-bold">ไม่พบหน้านี้</h1>
      <p className="m-0 text-sm text-muted">ลิงก์อาจพิมพ์ผิดหรือหน้านี้ถูกย้ายไปแล้ว เลือกเมนูด้านซ้ายหรือกลับไปหน้าภาพรวม</p>
      <Link to="/" className={`${buttonClass.primary} mt-2`}>
        กลับหน้าภาพรวม
      </Link>
    </section>
  );
}

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getToken()));
  const sessionExpired = new URLSearchParams(window.location.search).get('sessionExpired') === '1';
  useAppliedTheme();

  if (!isAuthenticated) {
    return <Login onLogin={() => setIsAuthenticated(true)} initialError={sessionExpired ? 'เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่' : ''} />;
  }

  const handleLogout = () => {
    clearToken();
    setIsAuthenticated(false);
  };

  return (
    <DialogProvider>
    <AutomationProvider>
    <Splash />
    <DashboardLayout onLogout={handleLogout}>
      <Suspense fallback={<p className="py-16 text-center text-sm text-muted">กำลังโหลด…</p>}>
      <Routes>
        <Route path="/" element={<Dashboard />} />
        {/* Sections with sub-pages: their capsule tabs sit above the page (see components/sections.js). */}
        <Route element={<SectionLayout id="weather" />}>
          <Route path="/weather" element={<Weather />} />
          <Route path="/weather/history" element={<WeatherHistory />} />
        </Route>
        <Route element={<SectionLayout id="farm" />}>
          <Route path="/plots" element={<FarmPlots />} />
          <Route path="/activities" element={<Activities />} />
          <Route path="/harvests" element={<Harvests />} />
        </Route>
        <Route path="/plots/:id" element={<PlotDetail />} />
        <Route path="/calendar" element={<FarmCalendar />} />
        <Route path="/harvest" element={<Navigate to="/harvests" replace />} />
        <Route path="/warehouse/*" element={<Warehouse />} />
        <Route path="/sales/*" element={<Sales />} />
        <Route element={<SectionLayout id="settings" />}>
          <Route path="/settings" element={<Settings />} />
          <Route path="/system-log" element={<SystemLog />} />
        </Route>
        <Route path="/fresh-stock" element={<Navigate to="/warehouse/fresh" replace />} />
        <Route path="/orders" element={<Navigate to="/sales/orders" replace />} />
        <Route path="/products" element={<Navigate to="/warehouse/items" replace />} />
        <Route path="/stock" element={<Navigate to="/warehouse/items" replace />} />
        <Route path="/trade" element={<Navigate to="/warehouse/documents" replace />} />
        <Route path="/finance" element={<Finance />} />
        <Route element={<SectionLayout id="partners" />}>
          <Route path="/partners/customers" element={<CustomerPanel />} />
          <Route path="/partners/suppliers" element={<Suppliers />} />
        </Route>
        <Route path="/partners" element={<Navigate to="/partners/customers" replace />} />
        <Route path="/insights" element={<Insights />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      </Suspense>
    </DashboardLayout>
    </AutomationProvider>
    </DialogProvider>
  );
}

export default App;
