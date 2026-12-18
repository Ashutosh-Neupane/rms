import { useCallback, useEffect, useMemo, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { DataTable, PageHeader, SkeletonCard, SkeletonChart, type DataTableColumn } from '@trevo/ui';
import { Receipt, Wallet, TrendingUp, Trophy } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { LineChartCard } from '../../components/reports/charts/LineChartCard';
import { BarChartCard } from '../../components/reports/charts/BarChartCard';
import { startOfMonth, endOfDay, format, isValid, parseISO } from 'date-fns';
import { toApiDate } from '../../lib/reportDate';
import { ReportError, ReportStat } from '../../components/reports/ReportStates';

interface DayRow {
  date: string;
  total_invoices: number;
  item_total: number;
  total_taxes: number;
  grand_total: number;
  discounts: number;
  round_off: number;
  cash_discount: number;
  on_account?: number;
  points_used?: number;
}

interface DaywiseSalesData {
  branch: string | null;
  start_date: string;
  end_date: string;
  rows: DayRow[];
  summary: {
    period_total: number;
    period_avg_daily: number;
    total_invoices: number;
    peak_day: string | null;
    peak_day_total: number;
  };
}

const dayLabel = (d: string) => {
  const parsed = parseISO(d);
  return isValid(parsed) ? format(parsed, 'd MMM yyyy') : d;
};

const columns: DataTableColumn<DayRow>[] = [
  { key: 'date', header: 'Date', render: (r) => dayLabel(r.date), csv: (r) => r.date },
  { key: 'total_invoices', header: 'Invoices', align: 'right' },
  { key: 'item_total', header: 'Item Total', render: (r) => formatCurrency(r.item_total), align: 'right' },
  { key: 'total_taxes', header: 'Taxes', render: (r) => formatCurrency(r.total_taxes), align: 'right' },
  { key: 'grand_total', header: 'Grand Total', render: (r) => formatCurrency(r.grand_total), align: 'right' },
  { key: 'discounts', header: 'Discounts', render: (r) => formatCurrency(r.discounts), align: 'right' },
  { key: 'round_off', header: 'Round Off', render: (r) => formatCurrency(r.round_off), align: 'right' },
  { key: 'cash_discount', header: 'Short / extra cash', render: (r) => formatCurrency(r.cash_discount), align: 'right' },
  { key: 'on_account', header: 'On account (pay later)', render: (r) => formatCurrency(r.on_account ?? 0), align: 'right' },
  { key: 'points_used', header: 'Paid with points', render: (r) => formatCurrency(r.points_used ?? 0), align: 'right' },
];

const ReportSkeleton = () => (
  <div className="space-y-6">
    <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
      {[0, 1, 2, 3].map((i) => (
        <SkeletonCard key={i} />
      ))}
    </div>
    <SkeletonChart />
  </div>
);

type ChartRow = DayRow & { label: string };

/** Bars read better for a few days; a line shows the trend over longer ranges. */
const DaywiseChart: React.FC<{ rows: ChartRow[] }> = ({ rows }) => {
  const shared = { description: 'Grand total for each day', data: rows, xKey: 'label', yKeys: ['grand_total'], labels: { grand_total: 'Sales' } };
  return rows.length > 14
    ? <LineChartCard title="Sales trend" {...shared} />
    : <BarChartCard title="Sales by day" {...shared} />;
};

const DaywiseStats: React.FC<{ summary: DaywiseSalesData['summary'] }> = ({ summary }) => (
  <div className="enter-list grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
    <ReportStat label="Period Total" value={formatCurrency(summary.period_total)} icon={<Wallet className="w-4 h-4" />} />
    <ReportStat label="Avg Daily Sales" value={formatCurrency(summary.period_avg_daily)} icon={<TrendingUp className="w-4 h-4" />} />
    <ReportStat label="Total Invoices" value={summary.total_invoices} icon={<Receipt className="w-4 h-4" />} />
    <ReportStat
      label="Peak Day"
      value={summary.peak_day ? dayLabel(summary.peak_day) : '—'}
      delta={summary.peak_day ? { value: formatCurrency(summary.peak_day_total), direction: 'up' } : undefined}
      icon={<Trophy className="w-4 h-4" />}
    />
  </div>
);

export function DaywiseSales() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [data, setData] = useState<DaywiseSalesData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: DaywiseSalesData }>('trevo.trevo.report_api.sales.get_daywise_sales', {
        branch,
        start_date: toApiDate(range.from),
        end_date: toApiDate(range.to),
      });
      setData(res.message ?? (res as unknown as DaywiseSalesData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, range]);

  const chartRows = useMemo(
    () => (data?.rows ?? []).map((r) => ({ ...r, label: format(parseISO(r.date), 'd MMM') })),
    [data]
  );

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Daywise Sales"
        description={`Sales day by day${isMultiBranch && activeBranchId === 'all' ? ' · All branches' : ''}`}
        actions={<DateRangeFilter value={range} onChange={setRange} />}
      />

      {error && <ReportError message={error} />}

      {isLoading && !data && <ReportSkeleton />}
      {data && (
        <>
          <DaywiseChart rows={chartRows} />
          <DaywiseStats summary={data.summary} />
          <DataTable phoneSummaryKey="grand_total" phoneKeys={['total_invoices']} exportFileName="daywise-sales" columns={columns} rows={data.rows} isLoading={isLoading} />
        </>
      )}
    </div>
  );
}
