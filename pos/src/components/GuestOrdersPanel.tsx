import { useState } from 'react';
import { Check, QrCode, X } from 'lucide-react';
import { Button, Input, showToast } from '@trevo/ui';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { acceptGuestOrder, declineGuestOrder, useGuestOrders, type GuestOrder } from '../lib/guest-orders';

const waited = (seconds: number) => (seconds < 60 ? 'just now' : `${Math.floor(seconds / 60)} min`);

function Card({ order }: { order: GuestOrder }) {
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState('');

  async function run(task: () => Promise<void>, done: string) {
    setBusy(true);
    try {
      await task();
      showToast.success(done);
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not do that'));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="animate-rise rounded-xl border border-amber-300 bg-amber-50 p-3" aria-label={`Guest order for table ${order.table}`}>
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">
            Table {order.table} <span className="font-normal text-gray-600">· {waited(order.seconds_waiting)}</span>
          </p>
          <p className="text-sm text-gray-800">{order.summary}</p>
          <p className="text-sm font-medium tabular-nums text-gray-900">{formatCurrency(order.amount)}</p>
        </div>
        {!declining && (
          <div className="flex gap-2">
            <Button type="button" size="sm" disabled={busy} onClick={() => void run(() => acceptGuestOrder(order.name), `Table ${order.table}: sent to the kitchen`)} className="gap-1.5">
              <Check className="h-4 w-4" /> Accept
            </Button>
            <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => setDeclining(true)} className="gap-1.5">
              <X className="h-4 w-4" /> Decline
            </Button>
          </div>
        )}
      </div>
      {declining && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <Input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            maxLength={140}
            placeholder="Why? The guest sees this"
            aria-label={`Reason for declining the order from table ${order.table}`}
            className="min-w-0 flex-1"
          />
          <Button type="button" size="sm" disabled={busy} onClick={() => void run(() => declineGuestOrder(order.name, reason), 'Declined')}>
            Send
          </Button>
          <Button type="button" size="sm" variant="ghost" disabled={busy} onClick={() => setDeclining(false)}>
            Back
          </Button>
        </div>
      )}
    </li>
  );
}

/** Guest orders from the table QR that wait for a waiter. Nothing reaches the kitchen before Accept. */
const GuestOrdersPanel = () => {
  const { orders } = useGuestOrders();
  if (orders.length === 0) return null;
  return (
    <section className="border-b border-amber-200 bg-white px-4 py-3" aria-label="Guest orders waiting">
      <h2 className="mb-2 flex items-center gap-2 text-sm font-semibold text-gray-900">
        <QrCode className="h-4 w-4 text-amber-700" /> Guest orders waiting for you ({orders.length})
      </h2>
      <ul className="space-y-2">
        {orders.map((o) => (
          <Card key={o.name} order={o} />
        ))}
      </ul>
    </section>
  );
};

export default GuestOrdersPanel;
