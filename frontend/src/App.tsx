import { Suspense, lazy, useEffect, useState, type ReactNode } from 'react';
import { Routes, Route, Navigate, Outlet } from 'react-router-dom';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { SkeletonRows } from '@trevo/ui';
import DashboardLayout from './components/layout/DashboardLayout';
import { DashboardPage } from './pages/Dashboard/DashboardPage';
import { MenuPage } from './pages/Dashboard/MenuPage';
import { TablePage } from './pages/Dashboard/TablePage';
import { RoomPage } from './pages/Dashboard/RoomPage';
import { PosProfilePage } from './pages/Dashboard/PosProfilePage';
import { UserPage } from './pages/Dashboard/UserPage';
import { BranchPage } from './pages/Dashboard/BranchPage';
import ProductionUnitPage from './pages/Dashboard/ProductionUnitPage';
import AggregatorPage from './pages/Dashboard/AggregatorPage';
import { QRCodesPage } from './pages/Dashboard/QRCodesPage';
import { SettingsHome } from './pages/Settings/SettingsHome';
import { PaymentsSettingsPage } from './pages/Settings/PaymentsSettingsPage';
import { DayEndPage } from './pages/Settings/DayEndPage';
import { OffersPage } from './pages/Settings/OffersPage';
import { GuestPointsPage } from './pages/Settings/GuestPointsPage';
import { GuestAccountsPage } from './pages/GuestAccountsPage';
import { InstallPage } from './pages/Settings/InstallPage';
import { TaxPage } from './pages/Settings/TaxPage';
import { ReadyPage } from './pages/Settings/ReadyPage';
import { StartPage } from './pages/Settings/StartPage';
import { GuestOrderingPage } from './pages/Settings/GuestOrderingPage';
import { ImportMenuPage } from './pages/Settings/ImportMenuPage';
import { SamplePage } from './pages/Settings/SamplePage';
import { WorkflowPage } from './pages/Settings/WorkflowPage';
import { ReportAccessPage } from './pages/Settings/ReportAccessPage';
import { RoleGuard } from './components/RoleGuard';
import { AuthGuard } from './components/AuthGuard';
import { ReportsLayout } from './pages/Reports/ReportsLayout';
import { ReportsHome } from './pages/Reports/ReportsHome';
import { TodaysSales } from './pages/Reports/TodaysSales';
import { DaywiseSales } from './pages/Reports/DaywiseSales';
import { DaywiseInvoices } from './pages/Reports/DaywiseInvoices';
import { MonthWiseSales } from './pages/Reports/MonthWiseSales';
import { TimeWiseSales } from './pages/Reports/TimeWiseSales';
import { ServiceWiseSales } from './pages/Reports/ServiceWiseSales';
import { CancelledInvoices } from './pages/Reports/CancelledInvoices';
import { AverageBillValue } from './pages/Reports/AverageBillValue';
import { ItemWiseSales } from './pages/Reports/ItemWiseSales';
import { ItemWisePurchaseHistory } from './pages/Reports/ItemWisePurchaseHistory';
import { CustomerData } from './pages/Reports/CustomerData';
import { DaywiseCustomerDetails } from './pages/Reports/DaywiseCustomerDetails';
import { RepeatedCustomers } from './pages/Reports/RepeatedCustomers';
import { EmployeeSales } from './pages/Reports/EmployeeSales';
import { EmployeeItemWiseSales } from './pages/Reports/EmployeeItemWiseSales';
import { CompletedWorkOrders } from './pages/Reports/CompletedWorkOrders';
import { ProfitPage } from './pages/Reports/ProfitPage';
import {
  IrdSalesRegister,
  IrdSalesReturnRegister,
  IrdCancellationRegister,
  IrdMaterializedView,
  IrdVatSummary,
} from './pages/Reports/ird/IrdReportPage';

// Loaded when opened, to keep the main bundle small.
const SetupPage = lazy(() => import('./pages/Setup/SetupPage'));
const ConfigurePage = lazy(() => import('./pages/Setup/ConfigurePage'));
const StockPage = lazy(() => import('./pages/Stock/StockPage').then((m) => ({ default: m.StockPage })));
const later = (page: ReactNode) => <Suspense fallback={<SkeletonRows rows={6} />}>{page}</Suspense>;

interface WizardStatus {
  step1_complete: boolean;
  step2_complete: boolean;
}

function SetupGuard() {
  const [status, setStatus] = useState<WizardStatus | null>(null);

  useEffect(() => {
    let cancelled = false;

    (async () => {
      try {
        const res = await call<FrappeResponse<WizardStatus>>(
          'trevo.trevo.api.minimal.setup_organization.get_wizard_status'
        );
        const wizardStatus = res.message;

        if (!cancelled) {
          setStatus(wizardStatus);
        }
      } catch {
        // If the status fetch fails, fall back to treating setup as incomplete
        // rather than flashing a redirect to the dashboard on bad data.
        if (!cancelled) {
          setStatus({
            step1_complete: false,
            step2_complete: false,
          });
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  if (!status) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-background">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 border-4 border-primary border-t-transparent rounded-full animate-spin" />
          <p className="text-sm text-muted-foreground">Loading…</p>
        </div>
      </div>
    );
  }

  const isSetupRoute = window.location.pathname.startsWith(
    '/trevo/setup-wizard/'
  );

  if (!status.step2_complete && !isSetupRoute) {
    return (
      <Navigate
        to={status.step1_complete ? '/setup-wizard/1' : '/setup-wizard/0'}
        replace
      />
    );
  }

  if (status.step2_complete && isSetupRoute) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}

function App() {
  return (
    <Routes>
      <Route element={<SetupGuard />}>
        <Route path="setup-wizard/0" element={later(<SetupPage />)} />
        <Route path="setup-wizard/1" element={later(<ConfigurePage />)} />

        <Route
          path="/"
          element={
            <RoleGuard>
              <DashboardLayout />
            </RoleGuard>
          }
        >
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route path="menu" element={<MenuPage />} />
          <Route path="stock" element={later(<StockPage />)} />
          <Route path="table" element={<TablePage />} />
          <Route path="room" element={<RoomPage />} />
          <Route path="pos-profile" element={<PosProfilePage />} />
          <Route path="user" element={<UserPage />} />
          <Route path="branch" element={<BranchPage />} />
          <Route path="report-settings" element={<Navigate to="/settings/day-end" replace />} />
          <Route path="production-unit" element={<ProductionUnitPage />} />
          <Route path="aggregator" element={<AggregatorPage />} />
          <Route path="qr-codes" element={<QRCodesPage />} />
          <Route path="settings" element={<SettingsHome />} />
          <Route path="settings/day-end" element={<DayEndPage />} />
          <Route path="settings/offers" element={<OffersPage />} />
          <Route path="guest-accounts" element={<GuestAccountsPage />} />
          <Route path="settings/guest-points" element={<GuestPointsPage />} />
          <Route path="settings/install" element={<InstallPage />} />
          <Route path="settings/tax" element={<TaxPage />} />
          <Route path="settings/ready" element={<ReadyPage />} />
          <Route path="settings/start" element={<StartPage />} />
          <Route path="settings/guest-ordering" element={<GuestOrderingPage />} />
          <Route path="settings/import-menu" element={<ImportMenuPage />} />
          <Route path="settings/sample" element={<SamplePage />} />
          <Route path="settings/workflow" element={<WorkflowPage />} />
          <Route path="settings/payments" element={<PaymentsSettingsPage />} />
          <Route path="settings/report-access" element={<ReportAccessPage />} />

          <Route
            path="reports/*"
            element={
              <RoleGuard>
                <AuthGuard>
                  <ReportsLayout />
                </AuthGuard>
              </RoleGuard>
            }
          >
            <Route index element={<ReportsHome />} />
            <Route path="today-sales" element={<TodaysSales />} />
            <Route path="daywise-sales" element={<DaywiseSales />} />
            <Route path="daywise-invoices" element={<DaywiseInvoices />} />
            <Route path="month-wise-sales" element={<MonthWiseSales />} />
            <Route path="time-wise-sales" element={<TimeWiseSales />} />
            <Route path="service-wise-sales" element={<ServiceWiseSales />} />
            <Route path="cancelled-invoices" element={<CancelledInvoices />} />
            <Route path="average-bill-value" element={<AverageBillValue />} />
            <Route path="item-wise-sales" element={<ItemWiseSales />} />
            <Route
              path="item-wise-purchase-history"
              element={<ItemWisePurchaseHistory />}
            />
            <Route path="customer-data" element={<CustomerData />} />
            <Route
              path="daywise-customer-details"
              element={<DaywiseCustomerDetails />}
            />
            <Route path="repeated-customers" element={<RepeatedCustomers />} />
            <Route path="employee-sales" element={<EmployeeSales />} />
            <Route
              path="employee-item-wise-sales"
              element={<EmployeeItemWiseSales />}
            />
            <Route
              path="completed-work-orders"
              element={<CompletedWorkOrders />}
            />
            <Route path="daily-pnl" element={<ProfitPage />} />
            <Route path="ird/sales" element={<IrdSalesRegister />} />
            <Route path="ird/sales-return" element={<IrdSalesReturnRegister />} />
            <Route path="ird/cancellation" element={<IrdCancellationRegister />} />
            <Route path="ird/materialized" element={<IrdMaterializedView />} />
            <Route path="ird/vat-summary" element={<IrdVatSummary />} />
          </Route>
        </Route>
      </Route>

      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default App;