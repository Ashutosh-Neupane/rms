import { useCallback, useEffect, useState } from 'react';
import { ReportPager } from '../../components/reports/ReportPager';
import { call, formatCurrency } from '@trevo/core';
import { DataTable, type DataTableColumn } from '@trevo/ui';
import { Ban, Wallet, Users, AlertTriangle } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';
import { ReportError, ReportStat } from '../../components/reports/ReportStates';

interface CancelledInvoiceRow {
  date: string;
  time: string;
  invoice: string;
  amount: number;
  cancelled_by: string;
  cancellation_reason: string | null;
}

interface CancelledInvoicesData {
  invoices: CancelledInvoiceRow[];
  summary: { total_count: number; total_amount: number; unique_cancellers: number; avg_amount: number };
  pagination: { page: number; page_size: number; total: number; total_pages: number };
}

const PAGE_SIZE = 50;
// A cancelled invoice worth more than 2x the average is flagged for review —
// matches the research brief's fraud/loss-prevention framing for this report.
const HIGH_VALUE_MULTIPLIER = 2;

export function CancelledInvoices() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<CancelledInvoicesData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: CancelledInvoicesData }>('trevo.trevo.report_api.sales.get_cancelled_invoices', {
        branch,
        start_date: toApiDate(range.from),
        end_date: toApiDate(range.to),
        page,
        page_size: PAGE_SIZE,
      });
      setData(res.message ?? (res as unknown as CancelledInvoicesData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, range, page]);

  useEffect(() => {
    setPage(1);
  }, [activeBranchId, range]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const threshold = data ? data.summary.avg_amount * HIGH_VALUE_MULTIPLIER : Infinity;

  const columns: DataTableColumn<CancelledInvoiceRow>[] = [
    { key: 'date', header: 'Date' },
    { key: 'time', header: 'Time' },
    { key: 'invoice', header: 'Invoice' },
    {
      key: 'amount',
      header: 'Amount',
      align: 'right',
      render: (r) => (
        <span className={r.amount > threshold ? 'flex items-center gap-1 text-red-600 font-semibold' : ''}>
          {r.amount > threshold && <AlertTriangle className="w-3.5 h-3.5" />}
          {formatCurrency(r.amount)}
        </span>
      ),
    },
    { key: 'cancelled_by', header: 'Cancelled By' },
    { key: 'cancellation_reason', header: 'Reason', render: (r) => r.cancellation_reason || '—' },
  ];

  const pagination = data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Cancelled Invoices</h1>
          <p className="mt-1 text-body text-muted-foreground">
            Cancellation audit {isMultiBranch && activeBranchId === 'all' ? '· All Branches' : ''}
          </p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      {error && <ReportError message={error} />}

      {data && (
        <div className="enter-list grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <ReportStat label="Total Cancelled" value={data.summary.total_count} icon={<Ban className="w-4 h-4" />} />
          <ReportStat
            label="Total Amount"
            value={formatCurrency(data.summary.total_amount)}
            icon={<Wallet className="w-4 h-4" />}
          />
          <ReportStat
            label="Unique Cancellers"
            value={data.summary.unique_cancellers}
            icon={<Users className="w-4 h-4" />}
          />
        </div>
      )}

      <DataTable exportFileName="cancelled-invoices" columns={columns} rows={data?.invoices ?? []} isLoading={isLoading} />

      {pagination && <ReportPager page={pagination.page} totalPages={pagination.total_pages} onPage={setPage} />}
    </div>
  );
}
