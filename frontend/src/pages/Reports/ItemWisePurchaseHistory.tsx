import { useCallback, useEffect, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { DataTable, type DataTableColumn } from '@trevo/ui';
import { Package, Wallet } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';
import { ReportError, ReportStat } from '../../components/reports/ReportStates';

interface PurchaseItemRow {
  item_code: string;
  item_name: string;
  qty: number;
  avg_rate: number;
  amount: number;
  purchase_count: number;
  supplier_count: number;
}

interface ItemWisePurchaseHistoryData {
  items: PurchaseItemRow[];
  summary: { total_qty: number; total_amount: number };
}

const columns: DataTableColumn<PurchaseItemRow>[] = [
  { key: 'item_name', header: 'Item' },
  { key: 'qty', header: 'Qty Purchased', align: 'right' },
  { key: 'avg_rate', header: 'Avg Rate', render: (r) => formatCurrency(r.avg_rate), align: 'right' },
  { key: 'amount', header: 'Total Spend', render: (r) => formatCurrency(r.amount), align: 'right' },
  { key: 'purchase_count', header: '# Purchases', align: 'right' },
  { key: 'supplier_count', header: '# Suppliers', align: 'right' },
];

export function ItemWisePurchaseHistory() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [data, setData] = useState<ItemWisePurchaseHistoryData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: ItemWisePurchaseHistoryData }>(
        'trevo.trevo.report_api.items.get_item_wise_purchase_history',
        { branch, start_date: toApiDate(range.from), end_date: toApiDate(range.to) },
      );
      setData(res.message ?? (res as unknown as ItemWisePurchaseHistoryData));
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
          <h1 className="text-title text-foreground">Item-wise Purchase History</h1>
          <p className="mt-1 text-body text-muted-foreground">
            Procurement by item {isMultiBranch && activeBranchId === 'all' ? '· All Branches' : ''}
          </p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      {error && <ReportError message={error} />}

      {data && (
        <div className="enter-list grid grid-cols-2 sm:grid-cols-2 gap-3 sm:gap-4">
          <ReportStat label="Total Qty Purchased" value={data.summary.total_qty} icon={<Package className="w-4 h-4" />} />
          <ReportStat
            label="Total Spend"
            value={formatCurrency(data.summary.total_amount)}
            icon={<Wallet className="w-4 h-4" />}
          />
        </div>
      )}

      <DataTable phoneSummaryKey="amount" phoneKeys={['qty', 'avg_rate']} exportFileName="item-wise-purchase-history"
        columns={columns}
        rows={data?.items ?? []}
        isLoading={isLoading}
        emptyMessage="No purchases in these dates. Record what you buy in Stock & recipes → Add purchase."
      />
    </div>
  );
}
