import React, { useEffect, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Card, Input, Select, SelectItem, SkeletonCard, Switch, showToast } from '@trevo/ui';
import { useWorkingBranch } from '../../context/BranchContext';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_guest_orders';
type Check = 'Every order' | 'First order of a table' | 'Never';

interface Rules {
  found: boolean;
  require_open_table: number;
  guest_order_check: Check;
  table_open_minutes: number;
  waiting_minutes: number;
  max_dishes_per_order: number;
  max_order_amount: number;
  qr_table_ordering: number;
}

const CHECK_HELP: Record<Check, string> = {
  'Every order': 'Each order a guest sends waits for a waiter to accept it. The safest, and the most work for waiters.',
  'First order of a table': 'The first order from a table waits for a waiter. After that, the table has an order, so more dishes go straight to the kitchen.',
  Never: 'Guest orders go straight to the kitchen. Only use this if the table must be opened first.',
};

export const GuestOrderingPage: React.FC = () => {
  const { branch, ready } = useWorkingBranch();
  const [rules, setRules] = useState<Rules | null>(null);
  const [busy, setBusy] = useState(false);
  const [openFirst, setOpenFirst] = useState(true);
  const [check, setCheck] = useState<Check>('First order of a table');
  const [openMinutes, setOpenMinutes] = useState('90');
  const [waitMinutes, setWaitMinutes] = useState('15');
  const [maxDishes, setMaxDishes] = useState('30');
  const [maxAmount, setMaxAmount] = useState('0');

  const apply = (r: Rules) => {
    setRules(r);
    if (!r.found) return;
    setOpenFirst(!!r.require_open_table);
    setCheck(r.guest_order_check);
    setOpenMinutes(String(r.table_open_minutes));
    setWaitMinutes(String(r.waiting_minutes));
    setMaxDishes(String(r.max_dishes_per_order));
    setMaxAmount(String(r.max_order_amount));
  };

  useEffect(() => {
    if (!ready) return; // the branch list has not arrived: asking now would fail with "pick a branch"
    call
      .get<FrappeResponse<Rules>>(`${API}.get_guest_settings`, { branch })
      .then((r) => apply(r.message))
      .catch((e: unknown) => {
        setRules({ found: false } as Rules);
        showToast.error(parseFrappeError(e));
      });
  }, [branch, ready]);

  async function save() {
    setBusy(true);
    try {
      const r = await call.post<FrappeResponse<Rules>>(`${API}.save_guest_settings`, {
        branch,
        require_open_table: openFirst ? 1 : 0,
        guest_order_check: check,
        table_open_minutes: Number(openMinutes),
        waiting_minutes: Number(waitMinutes),
        max_dishes_per_order: Number(maxDishes) || 0,
        max_order_amount: Number(maxAmount) || 0,
      });
      apply(r.message);
      showToast.success('Saved. New guest orders follow these rules.');
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="Guest ordering" subtitle="Rules for orders guests send from the QR code on their table. They keep out fake orders from people who are not in the restaurant." />
      {rules === null ? (
        <SkeletonCard />
      ) : !rules.found ? (
        <Card className="p-5">
          <p className="text-gray-700">Guest ordering is not set up for this restaurant yet. Ask your technician to switch it on, then these rules appear here.</p>
        </Card>
      ) : (
        <Card className="space-y-6 p-5">
          {!rules.qr_table_ordering && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-900">Table QR ordering is switched off, so these rules do not apply yet.</p>}

          <div className="flex items-start justify-between gap-4">
            <div>
              <label htmlFor="open-first" className="block font-semibold text-gray-900">A waiter must open the table first</label>
              <p className="text-sm text-gray-500">
                On a free table, the QR only shows the menu until a waiter taps <b>Let guests order</b>. A table with an order already open also works. This stops orders from home.
              </p>
            </div>
            <Switch id="open-first" checked={openFirst} onCheckedChange={setOpenFirst} aria-label="A waiter must open the table first" />
          </div>
          {openFirst && (
            <div className="space-y-1.5">
              <label htmlFor="open-minutes" className="block font-semibold text-gray-900">Minutes a table stays open for guests</label>
              <Input id="open-minutes" type="number" inputMode="numeric" min="1" max="1440" value={openMinutes} onChange={(e) => setOpenMinutes(e.target.value)} className="sm:max-w-[10rem]" />
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="check" className="block font-semibold text-gray-900">Waiter must accept</label>
            <Select id="check" value={check} onValueChange={(v) => setCheck(v as Check)} className="sm:max-w-xs">
              <SelectItem value="First order of a table">First order of a table</SelectItem>
              <SelectItem value="Every order">Every order</SelectItem>
              <SelectItem value="Never">Never</SelectItem>
            </Select>
            <p className="text-sm text-gray-500">{CHECK_HELP[check]}</p>
          </div>
          {check !== 'Never' && (
            <div className="space-y-1.5">
              <label htmlFor="wait-minutes" className="block font-semibold text-gray-900">Minutes a guest order waits for a waiter</label>
              <Input id="wait-minutes" type="number" inputMode="numeric" min="1" max="240" value={waitMinutes} onChange={(e) => setWaitMinutes(e.target.value)} className="sm:max-w-[10rem]" />
              <p className="text-sm text-gray-500">After this, the order is dropped and the guest is asked to send it again. It is never cooked later by surprise.</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <label htmlFor="max-dishes" className="block font-semibold text-gray-900">Most dishes in one order</label>
              <Input id="max-dishes" type="number" inputMode="numeric" min="0" value={maxDishes} onChange={(e) => setMaxDishes(e.target.value)} />
              <p className="text-sm text-gray-500">0 means no limit.</p>
            </div>
            <div className="space-y-1.5">
              <label htmlFor="max-amount" className="block font-semibold text-gray-900">Most money in one order (Rs)</label>
              <Input id="max-amount" type="number" inputMode="decimal" min="0" value={maxAmount} onChange={(e) => setMaxAmount(e.target.value)} />
              <p className="text-sm text-gray-500">0 means no limit. A bigger order is taken by the waiter.</p>
            </div>
          </div>

          <Button onClick={() => void save()} disabled={busy}>Save</Button>
        </Card>
      )}
    </div>
  );
};

export default GuestOrderingPage;
