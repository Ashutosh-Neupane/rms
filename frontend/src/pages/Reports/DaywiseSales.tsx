import { useCallback, useEffect, useMemo, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { StatCard, DataTable, PageHeader, SkeletonCard, SkeletonChart, type DataTableColumn } from '@trevo/ui';
import { Receipt, Wallet, TrendingUp, Trophy } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { LineChartCard } from '../../components/reports/charts/LineChartCard';
import { BarChartCard } from '../../components/reports/charts/BarChartCard';
import { startOfMonth, endOfDay, format, isValid, parseISO } from 'date-fns';
import { toApiDate } from '../../lib/reportDate';

interface DayRow {
  date: string;
  total_invoices: number;
  item_total: number;
  total_taxes: number;
  grand_total: number;
  discounts: number;
  round_off: number;
  cash_discount: number;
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
];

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

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading && !data ? (
        <div className="space-y-6">
          <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {[0, 1, 2, 3].map((i) => (
              <SkeletonCard key={i} />
            ))}
          </div>
          <SkeletonChart />
        </div>
      ) : data ? (
        <>
          {/* Bars read better for a few days; a line shows the trend over longer ranges. */}
          {chartRows.length > 14 ? (
            <LineChartCard
              title="Sales trend"
              description="Grand total for each day"
              data={chartRows}
              xKey="label"
              yKeys={['grand_total']}
              labels={{ grand_total: 'Sales' }}
            />
          ) : (
            <BarChartCard
              title="Sales by day"
              description="Grand total for each day"
              data={chartRows}
              xKey="label"
              yKeys={['grand_total']}
              labels={{ grand_total: 'Sales' }}
            />
          )}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <StatCard
              label="Period Total"
              value={formatCurrency(data.summary.period_total)}
              icon={<Wallet className="w-4 h-4" />}
            />
            <StatCard
              label="Avg Daily Sales"
              value={formatCurrency(data.summary.period_avg_daily)}
              icon={<TrendingUp className="w-4 h-4" />}
            />
            <StatCard
              label="Total Invoices"
              value={data.summary.total_invoices}
              icon={<Receipt className="w-4 h-4" />}
            />
            <StatCard
              label="Peak Day"
              value={data.summary.peak_day ? dayLabel(data.summary.peak_day) : '—'}
              delta={
                data.summary.peak_day
                  ? { value: formatCurrency(data.summary.peak_day_total), direction: 'up' }
                  : undefined
              }
              icon={<Trophy className="w-4 h-4" />}
            />
          </div>

          <DataTable exportFileName="daywise-sales" columns={columns} rows={data.rows} isLoading={isLoading} />
        </>
      ) : null}
    </div>
  );
}
