import { useCallback, useEffect, useState } from 'react';
import { call } from '@trevo/core';
import { DataTable, type DataTableColumn } from '@trevo/ui';
import { Factory, Package } from 'lucide-react';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { subMonths, endOfDay } from 'date-fns';
import { ReportError, ReportStat } from '../../components/reports/ReportStates';

interface WorkOrderRow {
  name: string;
  production_item: string;
  item_name: string | null;
  qty: number;
  produced_qty: number;
  planned_end_date: string | null;
  actual_end_date: string | null;
}

interface CompletedWorkOrdersData {
  work_orders: WorkOrderRow[];
  summary: { total_completed: number; total_qty_produced: number };
}

const columns: DataTableColumn<WorkOrderRow>[] = [
  { key: 'name', header: 'Work Order' },
  { key: 'item_name', header: 'Item', render: (r) => r.item_name || r.production_item },
  { key: 'qty', header: 'Planned Qty', align: 'right' },
  { key: 'produced_qty', header: 'Produced Qty', align: 'right' },
  { key: 'actual_end_date', header: 'Completed', render: (r) => r.actual_end_date || r.planned_end_date || '—' },
];

export function CompletedWorkOrders() {
  // Manufacturing data is sparse (a handful of records total) — default to
  // a wide 6-month window rather than "this month" so the report isn't
  // empty by default.
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: subMonths(new Date(), 6),
    to: endOfDay(new Date()),
  }));
  const [data, setData] = useState<CompletedWorkOrdersData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const res = await call<{ message: CompletedWorkOrdersData }>(
        'trevo.trevo.report_api.operations.get_completed_work_orders',
        { start_date: toApiDate(range.from), end_date: toApiDate(range.to) },
      );
      setData(res.message ?? (res as unknown as CompletedWorkOrdersData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [range]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Completed Work Orders</h1>
          <p className="mt-1 text-body text-muted-foreground">Manufacturing production history</p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      {error && <ReportError message={error} />}

      {data && (
        <div className="enter-list grid grid-cols-2 sm:grid-cols-2 gap-3 sm:gap-4">
          <ReportStat label="Completed" value={data.summary.total_completed} icon={<Factory className="w-4 h-4" />} />
          <ReportStat label="Qty Produced" value={data.summary.total_qty_produced} icon={<Package className="w-4 h-4" />} />
        </div>
      )}

      <DataTable exportFileName="completed-work-orders"
        columns={columns}
        rows={data?.work_orders ?? []}
        isLoading={isLoading}
        emptyMessage="No completed work orders in this range."
      />
    </div>
  );
}
