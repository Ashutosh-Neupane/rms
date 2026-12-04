import React, { Suspense, lazy, useState, useEffect } from 'react';
import { format } from 'date-fns';
import { PageHeader, SkeletonChart, buttonVariants, cn } from '@ury/ui';
import { ChefHat, MonitorSmartphone, Smartphone } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import KPIGrid from './KPIGrid';
import ReportWidgets from './ReportWidgets';
// Recharts is heavy; load it after the first paint.
const SalesHourlyChart = lazy(() => import('./SalesHourlyChart'));
import TopDishes from './TopDishes';
import {
  dashboardService,
  type DashboardSummary,
  type HourlyComparison,
  type TopItemToday,
  type TransactionRecord,
} from '../../services/dashboard';

const launch = cn(buttonVariants({ variant: 'outline', size: 'sm' }));

export const DashboardPage: React.FC = () => {
  const { activeBranchId } = useBranchContext();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [comparison, setComparison] = useState<HourlyComparison | null>(null);
  const [topItems, setTopItems] = useState<TopItemToday[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    Promise.all([
      dashboardService.getSummary(activeBranchId),
      dashboardService.getHourlyComparison(activeBranchId),
      dashboardService.getTopItemsToday(activeBranchId),
      dashboardService.getRecentTransactions(activeBranchId, 10),
    ])
      .then(([sum, cmp, top, tx]) => {
        if (cancelled) return;
        setSummary(sum);
        setComparison(cmp);
        setTopItems(top);
        setRecentTransactions(tx);
      })
      .catch((err: unknown) => console.error('Failed to load dashboard data:', err))
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [activeBranchId]);

  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <PageHeader
        className="mb-0"
        title="Dashboard"
        description={`How the restaurant is doing today, ${format(new Date(), 'EEEE d MMMM')}`}
        actions={
          <>
            <a href="/pos" className={launch}>
              <MonitorSmartphone className="me-1.5 h-4 w-4" />
              Open POS
            </a>
            <a href="/kitchen" className={launch}>
              <ChefHat className="me-1.5 h-4 w-4" />
              Open Kitchen
            </a>
            <a href="/pos/order" className={launch}>
              <Smartphone className="me-1.5 h-4 w-4" />
              Open waiter app
            </a>
          </>
        }
      />

      <KPIGrid summary={summary} comparison={comparison} loading={loading} />

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-3">
          <Suspense fallback={<SkeletonChart className="rounded-xl border border-border bg-card p-5" />}>
            <SalesHourlyChart comparison={comparison} loading={loading} />
          </Suspense>
        </div>
        <div className="lg:col-span-2">
          <TopDishes items={topItems} loading={loading} />
        </div>
      </div>

      <ReportWidgets recentTransactions={recentTransactions} loading={loading} />
    </div>
  );
};

export default DashboardPage;
