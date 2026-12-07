import { Outlet } from 'react-router-dom';
import { ReportBarProvider } from '../../components/reports/ReportBar';

/**
 * Deliberately minimal — the Reports section's navigation lives inside the
 * single shared Sidebar (see components/layout/Sidebar.tsx). This component
 * must never render its own <aside>: DashboardLayout already provides the one
 * sidebar and the one scrollable <main>. It only adds the sticky filter bar
 * that report pages portal their filters into.
 */
export function ReportsLayout() {
  return (
    <ReportBarProvider>
      <Outlet />
    </ReportBarProvider>
  );
}
