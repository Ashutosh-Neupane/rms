import { useCallback, useEffect, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { DataTable, type DataTableColumn } from '@trevo/ui';
import { Wallet, TrendingUp, Trophy, TrendingDown } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { BarChartCard } from '../../components/reports/charts/BarChartCard';
import { ReportBarItem } from '../../components/reports/ReportBar';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { ReportError, ReportLoading, ReportStat } from '../../components/reports/ReportStates';

interface MonthRow {
  year: number;
  month_number: number;
  month_name: string;
  month: string;
  item_total: number;
  taxes: number;
  grand_total: number;
  growth_percentage: number | null;
}

interface MonthWiseSalesData {
  branch: string | null;
  months_back: number;
  data: MonthRow[];
  summary: {
    total_revenue: number;
    average_monthly_revenue: number;
    best_month: string | null;
    worst_month: string | null;
  };
}

const columns: DataTableColumn<MonthRow>[] = [
  { key: 'month', header: 'Month' },
  { key: 'item_total', header: 'Item Total', render: (r) => formatCurrency(r.item_total), align: 'right' },
  { key: 'taxes', header: 'Taxes', render: (r) => formatCurrency(r.taxes), align: 'right' },
  { key: 'grand_total', header: 'Grand Total', render: (r) => formatCurrency(r.grand_total), align: 'right' },
  {
    key: 'growth_percentage',
    header: 'Growth',
    align: 'right',
    render: (r) =>
      r.growth_percentage === null ? '—' : `${r.growth_percentage > 0 ? '+' : ''}${r.growth_percentage}%`,
  },
];

const MONTH_OPTIONS = [3, 6, 12, 24];

export function MonthWiseSales() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [monthsBack, setMonthsBack] = useState(6);
  const [data, setData] = useState<MonthWiseSalesData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: MonthWiseSalesData }>('trevo.trevo.report_api.sales.get_month_wise_sales', {
        branch,
        months_back: monthsBack,
      });
      setData(res.message ?? (res as unknown as MonthWiseSalesData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, monthsBack]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Month Wise Sales</h1>
          <p className="mt-1 text-body text-muted-foreground">
            Monthly revenue trend {isMultiBranch && activeBranchId === 'all' ? '· All Branches' : ''}
          </p>
        </div>
        <ReportBarItem className="w-44">
          <SearchableSelect
            id="months-back"
            value={String(monthsBack)}
            onChange={(_, val) => setMonthsBack(Number(val))}
            options={MONTH_OPTIONS.map((m) => ({
              value: String(m),
              label: `Last ${m} months`,
            }))}
            strict
          />
        </ReportBarItem>
      </div>

      {error && <ReportError message={error} />}

      {isLoading && !data ? (
        <ReportLoading />
      ) : data ? (
        <>
          <div className="enter-list grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
            <ReportStat
              label="Total Revenue"
              value={formatCurrency(data.summary.total_revenue)}
              icon={<Wallet className="w-4 h-4" />}
            />
            <ReportStat
              label="Avg Monthly"
              value={formatCurrency(data.summary.average_monthly_revenue)}
              icon={<TrendingUp className="w-4 h-4" />}
            />
            <ReportStat label="Best Month" value={data.summary.best_month ?? '—'} icon={<Trophy className="w-4 h-4" />} />
            <ReportStat
              label="Weakest Month"
              value={data.summary.worst_month ?? '—'}
              icon={<TrendingDown className="w-4 h-4" />}
            />
          </div>

          <BarChartCard
            title="Monthly Grand Total"
            data={data.data}
            xKey="month"
            yKeys={['grand_total']}
            labels={{ grand_total: 'Grand Total' }}
          />

          <DataTable phoneSummaryKey="grand_total" exportFileName="month-wise-sales" columns={columns} rows={data.data} isLoading={isLoading} />
        </>
      ) : null}
    </div>
  );
}
