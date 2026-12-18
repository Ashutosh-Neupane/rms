import { useEffect, useState } from 'react';
import { parseFrappeError } from '@trevo/core';
import { Badge, Button, Card, Input, SkeletonCard, Switch, showToast } from '@trevo/ui';
import { NotebookPen, Wallet } from 'lucide-react';
import { paymentMethodsService, type PaymentMethods } from '../../services/payments';

const HINT: Record<string, string> = {
  Card: 'Card machine (POS terminal) from your bank',
  eSewa: 'eSewa merchant QR or app',
  Khalti: 'Khalti merchant QR or app',
  'Bank transfer': 'Mobile banking or a bank QR',
};

/** Ways to pay at the till besides cash, each kept as an ERPNext Mode of Payment with its own account. */
export function WaysToPay({ fonepayOn }: { fonepayOn: boolean }) {
  const [data, setData] = useState<PaymentMethods | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [newName, setNewName] = useState('');

  useEffect(() => {
    paymentMethodsService
      .load()
      .then(setData)
      .catch((e: unknown) => showToast.error(parseFrappeError(e)));
  }, [fonepayOn]);

  async function change(name: string, on: boolean) {
    setBusy(name);
    try {
      setData(await paymentMethodsService.set(name, on));
      showToast.success(on ? `${name} is on the till` : `${name} is off the till`);
      return true;
    } catch (e) {
      showToast.error(parseFrappeError(e));
      return false;
    } finally {
      setBusy(null);
    }
  }

  if (!data) return <SkeletonCard />;
  const partly = (tills: string[]) => tills.length > 0 && tills.length < data.tills.length;

  return (
    <Card className="p-5">
      <div className="flex gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
          <Wallet className="h-5 w-5" />
        </div>
        <div>
          <h2 className="font-semibold text-gray-900">Ways to pay at the till</h2>
          <p className="mt-0.5 text-sm text-gray-500">
            Switch one on and it shows on the payment screen of every billing counter. The cashier checks the money on the card
            machine or merchant app, then taps Pay. Each one has its own account in your books, so you see how much came by each way.
          </p>
        </div>
      </div>

      <ul className="mt-4 divide-y divide-gray-100 rounded-lg border border-gray-200">
        <li className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
          <div className="min-w-0">
            <p className="font-medium text-gray-900">Fonepay QR</p>
            <p className="text-sm text-gray-500">QR with the exact amount; the bill settles by itself. Set up below.</p>
          </div>
          <Badge variant={data.fonepay.on ? 'success' : 'secondary'}>{data.fonepay.on ? 'On' : 'Off'}</Badge>
        </li>
        {data.methods.map((m) => (
          <li key={m.name} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2">
            <div className="min-w-0">
              <p className="font-medium text-gray-900">{m.name}</p>
              <p className="text-sm text-gray-500">
                {m.cash ? 'Always on. Change is given only from cash.' : HINT[m.name] ?? 'Added by you'}
                {partly(m.tills) ? ` · on ${m.tills.join(', ')} only` : ''}
              </p>
            </div>
            {m.cash ? (
              <Badge variant="success">On</Badge>
            ) : (
              <Switch
                checked={m.on}
                disabled={busy === m.name}
                onCheckedChange={(v: boolean) => void change(m.name, v)}
                aria-label={`${m.name} at the till`}
              />
            )}
          </li>
        ))}
      </ul>

      <div className="mt-4 flex items-start justify-between gap-4 rounded-lg border border-gray-200 p-4">
        <div className="flex gap-3">
          <NotebookPen className="mt-0.5 h-5 w-5 shrink-0 text-gray-500" />
          <div>
            <p className="font-medium text-gray-900">Pay later (guest account)</p>
            <p className="text-sm text-gray-500">
              A regular guest with a name and phone may pay part or nothing now; the rest is owed. See and collect it in Guest
              accounts. Never for the walk-in guest.
            </p>
          </div>
        </div>
        <Switch
          checked={data.pay_later}
          disabled={busy === 'pay-later'}
          onCheckedChange={async (v: boolean) => {
            setBusy('pay-later');
            try {
              setData(await paymentMethodsService.setPayLater(v));
              showToast.success(v ? 'Pay later is on' : 'Pay later is off');
            } catch (e) {
              showToast.error(parseFrappeError(e));
            } finally {
              setBusy(null);
            }
          }}
          aria-label="Pay later"
        />
      </div>

      <form
        className="mt-4 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          if (newName.trim() && (await change(newName.trim(), true))) setNewName('');
        }}
      >
        <Input
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          placeholder="Another way, e.g. IME Pay"
          aria-label="Name of another way to pay"
          maxLength={40}
          className="flex-1"
        />
        <Button type="submit" variant="outline" disabled={!newName.trim() || busy !== null}>
          Add
        </Button>
      </form>
    </Card>
  );
}
