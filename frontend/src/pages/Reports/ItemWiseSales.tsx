import { useCallback, useEffect, useMemo, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { StatCard, DataTable, PageHeader, Input, SkeletonCard, type DataTableColumn, Button } from '@trevo/ui';
import { BarChartCard } from '../../components/reports/charts/BarChartCard';
import { Package, Wallet, Hash, ChevronLeft, ChevronRight } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { ReportFilters } from '../../components/reports/ReportBar';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';

interface ItemRow {
  item_code: string;
  item_name: string;
  item_group: string | null;
  qty: number;
  amount: number;
  avg_price: number;
  pct_of_total_amount: number;
}

interface ItemWiseSalesData {
  items: ItemRow[];
  summary: { total_qty: number; total_amount: number; unique_items: number };
  pagination: { page: number; page_size: number; total: number; total_pages: number };
}

const PAGE_SIZE = 50;

const columns: DataTableColumn<ItemRow>[] = [
  { key: 'item_name', header: 'Item' },
  { key: 'item_group', header: 'Group', render: (r) => r.item_group || '—' },
  { key: 'qty', header: 'Qty', align: 'right' },
  { key: 'amount', header: 'Amount', render: (r) => formatCurrency(r.amount), align: 'right' },
  { key: 'avg_price', header: 'Avg Price', render: (r) => formatCurrency(r.avg_price), align: 'right' },
  { key: 'pct_of_total_amount', header: '% of Total', render: (r) => `${r.pct_of_total_amount}%`, align: 'right' },
];

export function ItemWiseSales() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ItemWiseSalesData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: ItemWiseSalesData }>('trevo.trevo.report_api.items.get_item_wise_sales', {
        branch,
        start_date: toApiDate(range.from),
        end_date: toApiDate(range.to),
        search: search || undefined,
        page,
        page_size: PAGE_SIZE,
      });
      setData(res.message ?? (res as unknown as ItemWiseSalesData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, range, search, page]);

  useEffect(() => {
    setPage(1);
  }, [activeBranchId, range, search]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const pagination = data?.pagination;
  const topTen = useMemo(
    () => [...(data?.items ?? [])].sort((a, b) => b.amount - a.amount).slice(0, 10),
    [data]
  );

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Item Wise Sales"
        description={`Best-selling dishes${isMultiBranch && activeBranchId === 'all' ? ' · All branches' : ''}`}
        actions={
          <>
            <ReportFilters title="Search">
              <Input
                type="search"
                size="sm"
                aria-label="Search dishes"
                placeholder="Search dishes..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full sm:w-44"
              />
            </ReportFilters>
            <DateRangeFilter value={range} onChange={setRange} />
          </>
        }
      />

      {error && (
        <div className="rounded-md border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {isLoading && !data && (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <SkeletonCard key={i} />
          ))}
        </div>
      )}

      {page === 1 && !search && topTen.length > 0 && (
        <BarChartCard
          title="Top 10 dishes"
          description="By sales amount"
          data={topTen}
          xKey="item_name"
          yKeys={['amount']}
          labels={{ amount: 'Sales' }}
          horizontal
        />
      )}

      {data && (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
          <StatCard label="Unique Items Sold" value={data.summary.unique_items} icon={<Package className="w-4 h-4" />} />
          <StatCard label="Total Qty" value={data.summary.total_qty} icon={<Hash className="w-4 h-4" />} />
          <StatCard
            label="Total Amount"
            value={formatCurrency(data.summary.total_amount)}
            icon={<Wallet className="w-4 h-4" />}
          />
        </div>
      )}

      <DataTable exportFileName="item-wise-sales" columns={columns} rows={data?.items ?? []} isLoading={isLoading} />

      {pagination && pagination.total_pages > 1 && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-muted-foreground">
            Page {pagination.page} of {pagination.total_pages}
          </span>
          <div className="flex gap-2">
            <Button variant="outline" size="sm" disabled={page <= 1} onClick={() => setPage((p) => Math.max(1, p - 1))}>
              <ChevronLeft className="w-4 h-4" /> Prev
            </Button>
            <Button
              variant="outline"
              size="sm"
              disabled={page >= pagination.total_pages}
              onClick={() => setPage((p) => p + 1)}
            >
              Next <ChevronRight className="w-4 h-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
