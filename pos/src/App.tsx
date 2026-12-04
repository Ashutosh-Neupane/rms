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
import ScreenSizeProvider from './components/ScreenSizeProvider';
import KotAlertListener from './components/KotAlertListener';
import KotReadyListener from './captain/components/KotReadyListener';
import CaptainShell from './captain/components/CaptainShell';
import CaptainOrdersList from './captain/pages/CaptainOrdersList';
import CaptainAlerts from './captain/pages/CaptainAlerts';
import CaptainMe from './captain/pages/CaptainMe';
import CaptainRouteGuard from './captain/components/CaptainRouteGuard';
import CaptainTables from './captain/pages/CaptainTables';
import CaptainOrder from './captain/pages/CaptainOrder';
import { ToastProvider } from '@ury/ui';
import { usePOSStore } from './store/pos-store';
import { useEffect } from 'react';
import { getActiveLanguage } from './i18n';

function App() {
  const {
    initializeApp
  } = usePOSStore();
  
  useEffect(() => {
    initializeApp();
  }, [initializeApp]);

  useEffect(() => {
    const lang = getActiveLanguage();
    const isRtl = ['ar', 'he', 'fa', 'ur', 'ku'].includes(lang);
    document.documentElement.dir = isRtl ? 'rtl' : 'ltr';
    document.documentElement.lang = lang || 'en';
  }, []);

  return (
    <>
      <ToastProvider />
      <KotAlertListener />
      <ScreenSizeProvider>
        <AuthGuard>
          <POSOpeningProvider>
            {/* Kitchen-ready chime/toast for both the waiter app and cashier POS. */}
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
                {/*
                  Captain "Order" module — its own shell, sibling to the
                  Cashier POS routes above, not nested under AppLayout
                  (PLAN.md §6/§10: own navigation, mobile-first, not the
                  desktop Header/Footer shell). This Router (basename
                  "/ury") is already the outer app-nesting layer that mounts
                  "/pos" today, so "/order" sits alongside it here rather
                  than in a separate outer router file.
                */}
                <Route
                  path="/order"
                  element={
                    <CaptainRouteGuard>
                      <CaptainShell />
                    </CaptainRouteGuard>
                  }
                >
                  <Route index element={<CaptainTables />} />
                  <Route path="orders" element={<CaptainOrdersList />} />
                  <Route path="alerts" element={<CaptainAlerts />} />
                  <Route path="me" element={<CaptainMe />} />
                  <Route path="table/:table" element={<CaptainOrder />} />
                </Route>
              </Routes>
            </Router>
          </POSOpeningProvider>
        </AuthGuard>
      </ScreenSizeProvider>
    </>
  );
}

export default App;
