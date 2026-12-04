import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt, RefreshCw } from 'lucide-react';
import { Badge, Button, Spinner } from '@ury/ui';
import { formatCurrency } from '@ury/core';
import { useCaptainContext } from '../hooks/useCaptainContext';
import { getMyOrdersToday, type MyOrderRow } from '../lib/captain-table-api';
import CancelOrderSheet from '../components/CancelOrderSheet';

/** "Orders" tab: the waiter's own orders for today, with open ones cancellable. */
export default function CaptainOrdersList() {
  const navigate = useNavigate();
  const { user, capabilities } = useCaptainContext();
  const userName = user?.name ?? null;
  const [rows, setRows] = useState<MyOrderRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [cancelTarget, setCancelTarget] = useState<MyOrderRow | null>(null);

  const load = useCallback(async () => {
    if (!userName) return;
    try {
      setError(null);
      setRows(await getMyOrdersToday(userName));
    } catch (err) {
      console.error(err);
      setError('Could not load your orders.');
    }
  }, [userName]);

  useEffect(() => {
    void load();
  }, [load]);

  const open = rows?.filter((r) => r.docstatus === 0) ?? [];
  const closed = rows?.filter((r) => r.docstatus !== 0) ?? [];
  // Server enforces cancel rights; billing roles are the ones that hold them.
  const canCancel = Boolean(capabilities?.canCancelOrder);

  const renderRow = (r: MyOrderRow) => {
    const isOpen = r.docstatus === 0;
    return (
      <li key={r.name} className="rounded-xl border border-gray-200 bg-white p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900">
              {r.restaurant_table ? `Table ${r.restaurant_table}` : r.order_type || 'Order'}
            </p>
            <p className="text-xs text-gray-500">
              {r.name} · {r.posting_time?.slice(0, 5)}
            </p>
          </div>
          <div className="text-right">
            <p className="font-semibold text-gray-900">{formatCurrency(r.grand_total)}</p>
            <Badge size="sm" variant={isOpen ? (r.invoice_printed ? 'secondary' : 'info') : 'success'}>
              {isOpen ? (r.invoice_printed ? 'Billed' : 'Open') : r.status}
            </Badge>
          </div>
        </div>
        {isOpen && (
          <div className="mt-3 grid grid-cols-2 gap-2">
            {r.restaurant_table && (
              <Button
                variant="outline"
                className="h-11"
                onClick={() => navigate(`/order/table/${r.restaurant_table}`)}
              >
                Open table
              </Button>
            )}
            {canCancel && (
              <Button variant="outline" className="h-11 text-red-600" onClick={() => setCancelTarget(r)}>
                Cancel order
              </Button>
            )}
          </div>
        )}
      </li>
    );
  };

  return (
    <div className="flex flex-1 flex-col">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white p-3">
        <h1 className="text-lg font-bold text-gray-900">My orders today</h1>
        <Button variant="ghost" size="icon" aria-label="Refresh" className="h-11 w-11" onClick={() => void load()}>
          <RefreshCw className="h-5 w-5" />
        </Button>
      </div>
      <div className="flex-1 space-y-4 p-3">
        {error ? (
          <p className="py-16 text-center text-sm text-red-600">{error}</p>
        ) : rows === null ? (
          <Spinner message="Loading orders..." />
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-gray-500">
            <Receipt className="h-8 w-8" />
            <p className="text-sm">No orders yet today.</p>
          </div>
        ) : (
          <>
            {open.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Open</h2>
                <ul className="space-y-2">{open.map(renderRow)}</ul>
              </section>
            )}
            {closed.length > 0 && (
              <section>
                <h2 className="mb-2 px-1 text-xs font-semibold uppercase tracking-wide text-gray-500">Settled</h2>
                <ul className="space-y-2">{closed.map(renderRow)}</ul>
              </section>
            )}
          </>
        )}
      </div>
      <CancelOrderSheet
        invoice={cancelTarget?.name ?? null}
        label={cancelTarget?.restaurant_table ? `table ${cancelTarget.restaurant_table}` : 'order'}
        onClose={() => setCancelTarget(null)}
        onCancelled={() => {
          setCancelTarget(null);
          void load();
        }}
      />
    </div>
  );
}
