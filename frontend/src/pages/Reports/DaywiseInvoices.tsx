import { useCallback, useEffect, useState } from 'react';
import { ReportPager } from '../../components/reports/ReportPager';
import { call, formatCurrency } from '@trevo/core';
import { DataTable, type DataTableColumn } from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { startOfMonth, endOfDay } from 'date-fns';
import { toApiDate } from '../../lib/reportDate';
import { ReportError } from '../../components/reports/ReportStates';

interface InvoiceRow {
  date: string;
  time: string;
  invoice: string;
  item_total: number;
  total_taxes: number;
  grand_total: number;
  round_off: number;
  rounded_total: number;
  received_amount: number;
  change_amount: number;
  discounts: number;
  cash_discounts: number;
  on_account?: number;
  points_used?: number;
  payment_mode: string | null;
}

interface DaywiseInvoicesData {
  invoices: InvoiceRow[];
  pagination: { page: number; page_size: number; total: number; total_pages: number };
}

const columns: DataTableColumn<InvoiceRow>[] = [
  { key: 'date', header: 'Date' },
  { key: 'time', header: 'Time' },
  { key: 'invoice', header: 'Invoice' },
  { key: 'item_total', header: 'Item Total', render: (r) => formatCurrency(r.item_total), align: 'right' },
  { key: 'total_taxes', header: 'Taxes', render: (r) => formatCurrency(r.total_taxes), align: 'right' },
  { key: 'grand_total', header: 'Grand Total', render: (r) => formatCurrency(r.grand_total), align: 'right' },
  { key: 'received_amount', header: 'Received', render: (r) => formatCurrency(r.received_amount), align: 'right' },
  { key: 'discounts', header: 'Discount', render: (r) => formatCurrency(r.discounts), align: 'right' },
  { key: 'cash_discounts', header: 'Short / extra cash', render: (r) => formatCurrency(r.cash_discounts), align: 'right' },
  { key: 'on_account', header: 'On account (pay later)', render: (r) => formatCurrency(r.on_account ?? 0), align: 'right' },
  { key: 'points_used', header: 'Paid with points', render: (r) => formatCurrency(r.points_used ?? 0), align: 'right' },
  { key: 'payment_mode', header: 'Payment Mode', render: (r) => r.payment_mode || '—' },
];

const PAGE_SIZE = 50;

export function DaywiseInvoices() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [page, setPage] = useState(1);
  const [data, setData] = useState<DaywiseInvoicesData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: DaywiseInvoicesData }>('trevo.trevo.report_api.sales.get_daywise_invoices', {
        branch,
        start_date: toApiDate(range.from),
        end_date: toApiDate(range.to),
        page,
        page_size: PAGE_SIZE,
      });
      setData(res.message ?? (res as unknown as DaywiseInvoicesData));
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

  const pagination = data?.pagination;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Daywise Invoices</h1>
          <p className="mt-1 text-body text-muted-foreground">
            Invoice-level detail {isMultiBranch && activeBranchId === 'all' ? '· All Branches' : ''}
            {pagination ? ` · ${pagination.total} invoices` : ''}
          </p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      {error && <ReportError message={error} />}

      <DataTable phoneSummaryKey="grand_total" phoneKeys={['date', 'time', 'payment_mode']} exportFileName="daywise-invoices" columns={columns} rows={data?.invoices ?? []} isLoading={isLoading} />

      {pagination && <ReportPager page={pagination.page} totalPages={pagination.total_pages} onPage={setPage} />}
    </div>
  );
}
