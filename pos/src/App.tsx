import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import AppLayout from './components/AppLayout';
import Orders from './pages/Orders';
import POS from './pages/POS';
import Table from './pages/Table';
import Reservations from './pages/Reservations';
import Dashboard from './pages/Dashboard';
import Settings from './pages/Settings';
import AuthGuard from './components/AuthGuard';
import POSOpeningProvider from './components/POSOpeningProvider';
import KotAlertListener from './components/KotAlertListener';
import KotReadyListener from './components/KotReadyListener';
import { ToastProvider } from '@trevo/ui';
import { usePOSStore } from './store/pos-store';
import { useRootStore } from './store/root-store';
import { useEffect } from 'react';
import { getActiveLanguage } from './i18n';

// Everyone carries built-in roles such as All and Guest, so "kitchen only" means:
// has the kitchen role and none of the roles that work at the counter.
const KITCHEN_ROLE = 'Trevo Kitchen';
const WORKS_AT_COUNTER_ROLES = new Set(['Trevo Captain', 'Trevo Cashier', 'Trevo Manager', 'Trevo Admin', 'System Manager', 'Administrator']);

function KitchenRedirect() {
  // A user whose only Trevo role is Trevo Kitchen has no business in the POS —
  // send them to the kitchen display URL so the page reloads as KitchenApp.
  useEffect(() => {
    window.location.href = '/kitchen/';
  }, []);
  return null;
}

function App() {
  const { initializeApp } = usePOSStore();
  const { user } = useRootStore();

  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

  useEffect(() => {
    const lang = getActiveLanguage();
    const isRtl = ['ar', 'he', 'fa', 'ur', 'ku'].includes(lang);
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = lang || 'en';
  }, []);

  // Kitchen-only staff should not see the POS session screen at all.
  const isKitchenOnly =
    !!user?.roles?.some((r) => KITCHEN_ROLE === r) &&
    !user.roles.some((r) => WORKS_AT_COUNTER_ROLES.has(r));
  if (isKitchenOnly) return <KitchenRedirect />;

  return (
    <>
      <ToastProvider />
      <KotAlertListener />
        <AuthGuard>
          <POSOpeningProvider>
            {/* Kitchen-ready chime/toast on every device. */}
            <KotReadyListener />
            <Router basename="/pos">
              <Routes>
                <Route element={<AppLayout />}>
                  <Route index element={<Navigate to="/dashboard" replace />} />
                  <Route path="/dashboard" element={<Dashboard />} />
                  <Route path="/pos" element={<POS />} />
                  <Route path="/tables" element={<Table />} />
                  <Route path="/table" element={<Table />} />
                  <Route path="/orders" element={<Orders />} />
                  <Route path="/reservations" element={<Reservations />} />
                  <Route path="/settings" element={<Settings />} />
                </Route>
                {/* The separate waiter app is gone: one POS serves every device. */}
                <Route path="/order/*" element={<Navigate to="/pos" replace />} />
              </Routes>
            </Router>
          </POSOpeningProvider>
        </AuthGuard>
    </>
  );
}

export default App;
