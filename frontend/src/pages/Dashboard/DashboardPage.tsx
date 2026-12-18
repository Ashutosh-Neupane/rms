import React, { Suspense, lazy, useState, useEffect } from 'react';
import { format } from 'date-fns';
import { PageHeader, SkeletonChart, buttonVariants, cn } from '@trevo/ui';
import { ChefHat, Lock, MonitorSmartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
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

// Phones: three equal tiles (icon over label) in one row; wider screens: a row of small buttons.
const launch = cn(
  buttonVariants({ variant: 'outline', size: 'sm' }),
  'h-auto min-h-14 flex-col gap-1 whitespace-normal px-2 py-2 text-center text-xs leading-tight sm:whitespace-nowrap sm:h-9 sm:min-h-0 sm:flex-row sm:gap-1.5 sm:px-3 sm:py-0 sm:text-sm',
);

export const DashboardPage: React.FC = () => {
  const { activeBranchId } = useBranchContext();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [comparison, setComparison] = useState<HourlyComparison | null>(null);
  const [topItems, setTopItems] = useState<TopItemToday[]>([]);
  const [recentTransactions, setRecentTransactions] = useState<TransactionRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  // A branch with no kitchen record has no kitchen screen: say how to get one instead of opening an empty page.
  const [kitchens, setKitchens] = useState<number | null>(null);
  useEffect(() => {
    let on = true;
    dashboardService
      .getModuleRecords<{ name: string; disable?: number }>('Trevo Production Unit', activeBranchId)
      .then((r) => on && setKitchens(r.filter((u) => !u.disable).length))
      .catch(() => on && setKitchens(null));
    return () => {
      on = false;
    };
  }, [activeBranchId]);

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
        className="mb-0 [&>div>div:last-child]:grid [&>div>div:last-child]:w-full [&>div>div:last-child]:grid-cols-3 sm:[&>div>div:last-child]:flex sm:[&>div>div:last-child]:w-auto"
        title="Dashboard"
        description={`How the restaurant is doing today, ${format(new Date(), 'EEEE d MMMM')}`}
        actions={
          <>
            <a href="/pos" className={launch}>
              <MonitorSmartphone className="h-4 w-4" />
              Open POS
            </a>
            <a href="/pos/dashboard?close=1" className={launch}>
              <Lock className="h-4 w-4" />
              Close day
            </a>
            {kitchens === 0 ? (
              <Link to="/production-unit" className={launch} title="No kitchen is on for this branch. Add one, or switch it on, to get the kitchen screen.">
                <ChefHat className="h-4 w-4" />
                Turn on a kitchen
              </Link>
            ) : (
              <a href="/kitchen" className={launch}>
                <ChefHat className="h-4 w-4" />
                Open Kitchen
              </a>
            )}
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
