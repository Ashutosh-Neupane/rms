import { useEffect, useState } from 'react';
import { endOfDay, startOfMonth } from 'date-fns';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { DataTable, StatCard, cn, type DataTableColumn } from '@trevo/ui';
import { DateRangeFilter, type DateRangeValue } from '../reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { formatQty, stockService, type UsageRow } from '../../services/stock';

const qtyColumn = (key: 'start' | 'bought' | 'sold' | 'wasted' | 'end', header: string): DataTableColumn<UsageRow> => ({
  key,
  header,
  align: 'right',
  render: (r) => formatQty(r[key], r.unit),
  csv: (r) => formatQty(r[key], r.unit),
});

const usageColumns: DataTableColumn<UsageRow>[] = [
  { key: 'name', header: 'Ingredient' },
  qtyColumn('start', 'At start'),
  qtyColumn('bought', 'Bought'),
  qtyColumn('sold', 'Used in dishes'),
  qtyColumn('wasted', 'Wasted / staff'),
  {
    key: 'counted',
    header: 'Count difference',
    align: 'right',
    render: (r) => (
      <span className={cn(r.counted < 0 && 'font-semibold text-red-700')}>
        {r.counted ? `${r.counted > 0 ? '+' : ''}${formatQty(r.counted, r.unit)}` : '0'}
      </span>
    ),
    csv: (r) => formatQty(r.counted, r.unit),
  },
  qtyColumn('end', 'At end'),
];

export function UsageTab({ branch }: { branch: string }) {
  const [range, setRange] = useState<DateRangeValue>(() => ({ from: startOfMonth(new Date()), to: endOfDay(new Date()) }));
  const [rows, setRows] = useState<UsageRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    stockService
      .usage(branch, toApiDate(range.from), toApiDate(range.to))
      .then((r) => !cancelled && setRows(r))
      .catch((err: unknown) => !cancelled && setError(parseFrappeError(err, 'Could not load usage')));
    return () => {
      cancelled = true;
    };
  }, [branch, range]);

  const sum = (key: 'sold_value' | 'wasted_value' | 'counted_value') => (rows ?? []).reduce((t, r) => t + r[key], 0);
  const missing = -sum('counted_value');

  return (
    <div className="mt-4 space-y-4">
      <DateRangeFilter value={range} onChange={setRange} />
      {error ? (
        <p role="alert" className="text-sm text-red-700">{error}</p>
      ) : (
        <>
          <div className="enter-list grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Used in dishes" value={formatCurrency(sum('sold_value'))} />
            <StatCard label="Wasted and staff meals" value={formatCurrency(sum('wasted_value'))} />
            <StatCard className="col-span-2 lg:col-span-1" label={missing < 0 ? 'Extra found when counting' : 'Missing when counted'} value={formatCurrency(Math.abs(missing))} />
          </div>
          <DataTable columns={usageColumns} rows={rows ?? []} isLoading={!rows} emptyMessage="No stock movement in these dates." exportFileName="stock-usage" />
        </>
      )}
    </div>
  );
}
