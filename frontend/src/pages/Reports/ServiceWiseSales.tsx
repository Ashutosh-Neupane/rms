import { useCallback, useEffect, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { DataTable, type DataTableColumn } from '@trevo/ui';
import { Wallet, Receipt, TrendingUp } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { PieChartCard } from '../../components/reports/charts/PieChartCard';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';
import { ReportError, ReportLoading, ReportStat } from '../../components/reports/ReportStates';

interface ServiceRow {
  order_type: string;
  revenue: number;
  order_count: number;
  avg_order_value: number;
  percentage_of_total: number;
}

interface ServiceWiseSalesData {
  by_service_type: ServiceRow[];
  summary: { total_revenue: number; total_orders: number; avg_order_value: number };
}

const columns: DataTableColumn<ServiceRow>[] = [
  { key: 'order_type', header: 'Order Type' },
  { key: 'order_count', header: '# Orders', align: 'right' },
  { key: 'revenue', header: 'Revenue', render: (r) => formatCurrency(r.revenue), align: 'right' },
  { key: 'avg_order_value', header: 'Avg Order Value', render: (r) => formatCurrency(r.avg_order_value), align: 'right' },
  { key: 'percentage_of_total', header: '% of Total', render: (r) => `${r.percentage_of_total}%`, align: 'right' },
];

export function ServiceWiseSales() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [data, setData] = useState<ServiceWiseSalesData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: ServiceWiseSalesData }>('trevo.trevo.report_api.sales.get_service_wise_sales', {
        branch,
        start_date: toApiDate(range.from),
        end_date: toApiDate(range.to),
      });
      setData(res.message ?? (res as unknown as ServiceWiseSalesData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, range]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Service Wise Sales</h1>
          <p className="mt-1 text-body text-muted-foreground">
            Revenue by order type {isMultiBranch && activeBranchId === 'all' ? '· All Branches' : ''}
          </p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      {error && <ReportError message={error} />}

      {isLoading && !data ? (
        <ReportLoading />
      ) : data ? (
        <>
          <div className="enter-list grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            <ReportStat
              label="Total Revenue"
              value={formatCurrency(data.summary.total_revenue)}
              icon={<Wallet className="w-4 h-4" />}
            />
            <ReportStat label="Total Orders" value={data.summary.total_orders} icon={<Receipt className="w-4 h-4" />} />
            <ReportStat
              label="Avg Order Value"
              value={formatCurrency(data.summary.avg_order_value)}
              icon={<TrendingUp className="w-4 h-4" />}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-5 gap-4">
            <div className="lg:col-span-2">
              <PieChartCard
                title="Revenue by Order Type"
                data={data.by_service_type}
                dataKey="revenue"
                nameKey="order_type"
              />
            </div>
            <div className="lg:col-span-3">
              <DataTable phoneSummaryKey="revenue" phoneKeys={['order_count', 'percentage_of_total']} exportFileName="service-wise-sales" columns={columns} rows={data.by_service_type} isLoading={isLoading} />
            </div>
          </div>
        </>
      ) : null}
    </div>
  );
}
