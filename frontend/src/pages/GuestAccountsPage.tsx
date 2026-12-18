import { useCallback, useEffect, useState } from 'react';
import { NotebookPen } from 'lucide-react';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { Button, Card, EmptyState, PageHeader, Select, SelectItem, SkeletonCard, showToast } from '@trevo/ui';
import { useBranchContext } from '../context/BranchContext';
import SideDrawer from '../components/layout/SideDrawer';
import { Field, NumberField } from '../components/stock/fields';
import { guestAccountsService, paymentMethodsService, type GuestAccount } from '../services/payments';

function Collect({ branch, guest, onClose, onDone }: { branch: string; guest: GuestAccount; onClose: () => void; onDone: (a: GuestAccount[]) => void }) {
  const [amount, setAmount] = useState(String(guest.can_collect));
  const [mode, setMode] = useState('Cash');
  const [modes, setModes] = useState<string[]>(['Cash']);
  const [saving, setSaving] = useState(false);
  const value = Number(amount);
  const ready = value > 0 && value <= guest.can_collect + 0.005;

  useEffect(() => {
    paymentMethodsService
      .load()
      .then((d) => setModes(d.methods.filter((m) => m.cash || m.tills.length > 0).map((m) => m.name)))
      .catch(() => setModes(['Cash']));
  }, []);

  const save = async () => {
    setSaving(true);
    try {
      const r = await guestAccountsService.receive(branch, guest.customer, value, mode);
      showToast.success(`${formatCurrency(value)} received from ${guest.customer_name}`);
      onDone(r.accounts);
    } catch (e) {
      showToast.error(parseFrappeError(e, 'Could not save the payment'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SideDrawer
      isOpen
      onClose={onClose}
      title={`Payment from ${guest.customer_name}`}
      footer={
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || !ready}>{saving ? 'Saving…' : 'Save payment'}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <p className="text-sm text-gray-600">
          Owes {formatCurrency(guest.owed)}. {guest.can_collect < guest.owed ? `${formatCurrency(guest.owed - guest.can_collect)} can be collected after today's bills are posted.` : ''}
        </p>
        <Field label="Amount" htmlFor="collect-amount" hint={`Up to ${formatCurrency(guest.can_collect)}`}>
          <NumberField id="collect-amount" value={amount} onChange={setAmount} suffix="Rs" />
        </Field>
        <Field label="Paid by" htmlFor="collect-mode">
          <Select id="collect-mode" value={mode} onValueChange={setMode}>
            {modes.map((m) => (
              <SelectItem key={m} value={m}>{m}</SelectItem>
            ))}
          </Select>
        </Field>
        <p className="text-sm text-gray-600">Saved as an ERPNext Payment Entry against the guest's oldest bills.</p>
      </div>
    </SideDrawer>
  );
}

export function GuestAccountsPage() {
  const { activeBranchId: branch } = useBranchContext();
  const [accounts, setAccounts] = useState<GuestAccount[] | null>(null);
  const [collecting, setCollecting] = useState<GuestAccount | null>(null);

  const load = useCallback(() => {
    guestAccountsService
      .list(branch)
      .then(setAccounts)
      .catch((e: unknown) => {
        setAccounts([]);
        showToast.error(parseFrappeError(e, 'Could not load guest accounts'));
      });
  }, [branch]);

  useEffect(load, [load]);

  const total = (accounts ?? []).reduce((sum, a) => sum + a.owed, 0);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <PageHeader title="Guest accounts" description={`Guests who chose Pay later and still owe money${accounts?.length ? `: ${formatCurrency(total)} in all` : ''}.`} />
      {accounts === null ? (
        <SkeletonCard />
      ) : accounts.length === 0 ? (
        <EmptyState icon={<NotebookPen className="h-6 w-6" />} title="Nobody owes money" text="Switch on Pay later in Settings → Payments to let regular guests pay later." />
      ) : (
        accounts.map((a) => (
          <Card key={a.customer} className="flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <p className="font-semibold text-gray-900">{a.customer_name}</p>
              <p className="text-sm text-gray-500">
                {a.mobile ? `${a.mobile} · ` : ''}
                {a.bills.length} {a.bills.length === 1 ? 'bill' : 'bills'} since {a.bills[0]?.date}
              </p>
            </div>
            <div className="flex items-center gap-3">
              <p className="text-lg font-bold tabular-nums text-gray-900">{formatCurrency(a.owed)}</p>
              <Button type="button" onClick={() => setCollecting(a)} disabled={a.can_collect <= 0} title={a.can_collect <= 0 ? 'Can be collected after the bills are posted' : undefined}>
                Take payment
              </Button>
            </div>
          </Card>
        ))
      )}
      {collecting && (
        <Collect
          branch={branch}
          guest={collecting}
          onClose={() => setCollecting(null)}
          onDone={(a) => {
            setAccounts(a);
            setCollecting(null);
          }}
        />
      )}
    </div>
  );
}

export default GuestAccountsPage;
