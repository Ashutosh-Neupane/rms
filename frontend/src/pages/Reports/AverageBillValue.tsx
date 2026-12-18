import { useCallback, useEffect, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { DataTable, type DataTableColumn } from '@trevo/ui';
import { Gauge, Wallet, Receipt } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { LineChartCard } from '../../components/reports/charts/LineChartCard';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';
import { ReportError, ReportLoading, ReportStat } from '../../components/reports/ReportStates';

interface ABVRow {
  date: string;
  bill_count: number;
  total_sales: number;
  abv: number;
}

interface AverageBillValueData {
  data: ABVRow[];
  summary: { total_bills: number; total_sales: number; average_abv: number };
}

const columns: DataTableColumn<ABVRow>[] = [
  { key: 'date', header: 'Date' },
  { key: 'bill_count', header: 'Bills', align: 'right' },
  { key: 'total_sales', header: 'Total Sales', render: (r) => formatCurrency(r.total_sales), align: 'right' },
  { key: 'abv', header: 'ABV', render: (r) => formatCurrency(r.abv), align: 'right' },
];

export function AverageBillValue() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [data, setData] = useState<AverageBillValueData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: AverageBillValueData }>('trevo.trevo.report_api.sales.get_average_bill_value', {
        branch,
        start_date: toApiDate(range.from),
        end_date: toApiDate(range.to),
      });
      setData(res.message ?? (res as unknown as AverageBillValueData));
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
          <h1 className="text-title text-foreground">Average Bill Value</h1>
          <p className="mt-1 text-body text-muted-foreground">
            Daily average bill trend {isMultiBranch && activeBranchId === 'all' ? '· All Branches' : ''}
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
            <ReportStat label="Total Bills" value={data.summary.total_bills} icon={<Receipt className="w-4 h-4" />} />
            <ReportStat
              label="Total Sales"
              value={formatCurrency(data.summary.total_sales)}
              icon={<Wallet className="w-4 h-4" />}
            />
            <ReportStat
              label="Average Bill Value"
              value={formatCurrency(data.summary.average_abv)}
              icon={<Gauge className="w-4 h-4" />}
            />
          </div>

          <LineChartCard title="ABV Trend" data={data.data} xKey="date" yKeys={['abv']} labels={{ abv: 'Avg Bill Value' }} />

          <DataTable phoneSummaryKey="abv" phoneKeys={['bill_count']} exportFileName="average-bill-value" columns={columns} rows={data.data} isLoading={isLoading} />
        </>
      ) : null}
    </div>
  );
}
