import { useEffect, useState } from 'react';
import { endOfDay, startOfMonth } from 'date-fns';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { Badge, DataTable, StatCard, cn, type DataTableColumn } from '@trevo/ui';
import { DateRangeFilter, type DateRangeValue } from '../reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { formatQty, stockService, type CountRow, type Wastage, type WastageItem, type WastageLog } from '../../services/stock';

const REASON_TONE: Record<string, string> = {
  Wasted: 'bg-red-50 text-red-700 border-red-200',
  'Staff meal': 'bg-amber-50 text-amber-800 border-amber-200',
  'Missing when counted': 'bg-purple-50 text-purple-800 border-purple-200',
};

const itemColumns: DataTableColumn<WastageItem>[] = [
  { key: 'name', header: 'Ingredient' },
  { key: 'left', header: 'Left now', align: 'right', render: (r) => formatQty(r.left, r.unit), csv: (r) => formatQty(r.left, r.unit) },
  { key: 'left_value', header: 'Worth', align: 'right', render: (r) => formatCurrency(r.left_value), csv: (r) => r.left_value },
  { key: 'used', header: 'Used in dishes', align: 'right', render: (r) => formatQty(r.used, r.unit), csv: (r) => formatQty(r.used, r.unit) },
  {
    key: 'wasted',
    header: 'Wasted / staff / other',
    align: 'right',
    render: (r) => formatQty(r.wasted + r.staff + r.other, r.unit),
    csv: (r) => formatQty(r.wasted + r.staff + r.other, r.unit),
  },
  {
    key: 'missing',
    header: 'Missing at count',
    align: 'right',
    render: (r) => <span className={cn(r.missing > 0 && 'font-semibold text-purple-800')}>{formatQty(r.missing, r.unit)}</span>,
    csv: (r) => formatQty(r.missing, r.unit),
  },
  {
    key: 'loss_value',
    header: 'Lost',
    align: 'right',
    render: (r) => <span className={cn(r.loss_value > 0 && 'font-semibold text-red-700')}>{formatCurrency(r.loss_value)}</span>,
    csv: (r) => r.loss_value,
  },
  { key: 'loss_pct', header: '% of use', align: 'right', render: (r) => `${r.loss_pct}%`, csv: (r) => r.loss_pct },
];

const countColumns: DataTableColumn<CountRow>[] = [
  { key: 'when', header: 'Counted', render: (r) => r.when.slice(0, 16), csv: (r) => r.when },
  { key: 'name', header: 'Ingredient' },
  { key: 'expected', header: 'Should be', align: 'right', render: (r) => formatQty(r.expected, r.unit), csv: (r) => formatQty(r.expected, r.unit) },
  { key: 'counted', header: 'Found', align: 'right', render: (r) => formatQty(r.counted, r.unit), csv: (r) => formatQty(r.counted, r.unit) },
  {
    key: 'diff',
    header: 'Difference',
    align: 'right',
    render: (r) => (
      <span className={cn('font-semibold', r.diff < 0 ? 'text-red-700' : 'text-green-700')}>
        {r.diff > 0 ? '+' : ''}{formatQty(r.diff, r.unit)}
      </span>
    ),
    csv: (r) => formatQty(r.diff, r.unit),
  },
  {
    key: 'value',
    header: 'Worth',
    align: 'right',
    render: (r) => <span className={cn(r.value < 0 && 'text-red-700')}>{formatCurrency(Math.abs(r.value))}</span>,
    csv: (r) => r.value,
  },
  { key: 'by', header: 'Counted by' },
];

const logColumns: DataTableColumn<WastageLog>[] = [
  { key: 'when', header: 'When', render: (r) => r.when.slice(0, 16), csv: (r) => r.when },
  { key: 'name', header: 'Ingredient' },
  {
    key: 'reason',
    header: 'Why',
    render: (r) => <Badge variant="outline" className={cn('text-xs', REASON_TONE[r.reason])}>{r.reason}</Badge>,
    csv: (r) => r.reason,
  },
  { key: 'qty', header: 'Amount', align: 'right', render: (r) => formatQty(r.qty, r.unit), csv: (r) => formatQty(r.qty, r.unit) },
  { key: 'value', header: 'Worth', align: 'right', render: (r) => formatCurrency(r.value), csv: (r) => r.value },
  { key: 'note', header: 'Note', render: (r) => r.note ?? '', csv: (r) => r.note ?? '' },
  { key: 'by', header: 'By' },
];

/** What is left on the shelf, what was used, and what was lost and why. */
export function WastageReport({ branch }: { branch: string }) {
  const [range, setRange] = useState<DateRangeValue>(() => ({ from: startOfMonth(new Date()), to: endOfDay(new Date()) }));
  const [data, setData] = useState<Wastage | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setData(null);
    setError(null);
    stockService
      .wastage(branch, toApiDate(range.from), toApiDate(range.to))
      .then((r) => !cancelled && setData(r))
      .catch((err: unknown) => !cancelled && setError(parseFrappeError(err, 'Could not load the wastage report')));
    return () => {
      cancelled = true;
    };
  }, [branch, range]);

  const worst = data?.reasons[0];
  return (
    <div className="mt-4 space-y-4">
      <DateRangeFilter value={range} onChange={setRange} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {data && !data.empty && (
        <>
          <div className="enter-list grid grid-cols-2 gap-3 lg:grid-cols-4">
            <StatCard label="Stock left (worth)" value={formatCurrency(data.stock_value)} />
            <StatCard label="Used in dishes" value={formatCurrency(data.used_value)} />
            <StatCard label="Lost (counts and notes)" value={formatCurrency(data.lost_value)} />
            <StatCard label="Lost, share of use" value={`${data.lost_pct}%`} />
          </div>
          <p className="text-sm text-gray-600">
            {data.lost_value > 0
              ? `${formatCurrency(data.lost_value)} of food was lost in these dates${worst ? `, most of it: ${worst.reason.toLowerCase()} (${formatCurrency(worst.value)})` : ''}.`
              : 'Nothing was recorded as wasted, eaten by staff or missing in these dates.'}
          </p>
          {data.reasons.length > 0 && (
            <ul className="flex flex-wrap gap-2">
              {data.reasons.map((r) => (
                <li key={r.reason} className={cn('rounded-lg border px-3 py-2 text-sm', REASON_TONE[r.reason] ?? 'border-gray-200 bg-gray-50 text-gray-700')}>
                  <span className="font-medium">{r.reason}</span>: {formatCurrency(r.value)} <span className="opacity-70">({r.times} time{r.times === 1 ? '' : 's'})</span>
                </li>
              ))}
            </ul>
          )}
          <h3 className="pt-2 text-sm font-semibold text-gray-900">Day-end counts: what the shelf should hold against what was found</h3>
          <p className="-mt-2 text-sm text-gray-500">
            Should be = what you had + bought − used by recipes. A red difference is food that went missing, spilled or was eaten. Count every evening for the best picture.
          </p>
          <DataTable columns={countColumns} rows={data.counts} emptyMessage="No day-end count yet. Tap Count at the end of the day." exportFileName="day-end-counts" />
          <h3 className="pt-2 text-sm font-semibold text-gray-900">By ingredient (biggest loss first)</h3>
          <DataTable columns={itemColumns} rows={data.items} emptyMessage="No stock yet." exportFileName="stock-and-wastage" />
          {data.log.length > 0 && (
            <details className="rounded-xl border border-border bg-card px-4 py-3 text-sm">
              <summary className="min-h-11 cursor-pointer py-2 font-medium text-gray-900">Also written down by hand ({data.log.length})</summary>
              <DataTable columns={logColumns} rows={data.log} emptyMessage="" exportFileName="wastage-log" />
            </details>
          )}
        </>
      )}
      {data?.empty && <p className="text-sm text-gray-500">Add ingredients first to see stock and wastage.</p>}
    </div>
  );
}
