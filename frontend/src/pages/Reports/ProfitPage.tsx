import { useCallback, useEffect, useState } from 'react';
import { endOfDay, startOfMonth } from 'date-fns';
import { Plus, Trash2 } from 'lucide-react';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { PHONE_VALUE } from '../../components/reports/ReportStates';
import { Button, EmptyState, Input, PageHeader, Select, SelectItem, StatCard, cn, showToast } from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import SideDrawer from '../../components/layout/SideDrawer';
import { Field, NumberField } from '../../components/stock/fields';
import { toApiDate } from '../../lib/reportDate';
import { COST_KINDS, profitService, type CostKind, type Profit } from '../../services/profit';

function Line({ label, hint, amount, minus, strong }: { label: string; hint?: string; amount: number; minus?: boolean; strong?: boolean }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-4 py-3', strong && 'bg-gray-50 font-semibold')}>
      <div className="min-w-0">
        <p className="text-gray-900">{label}</p>
        {hint && <p className="text-sm font-normal text-gray-600">{hint}</p>}
      </div>
      <p className="shrink-0 tabular-nums text-gray-900">{minus && amount ? '− ' : ''}{formatCurrency(amount)}</p>
    </div>
  );
}

function CostForm({ branch, onClose, onSaved }: { branch: string; onClose: () => void; onSaved: () => void }) {
  const [title, setTitle] = useState('');
  const [kind, setKind] = useState<CostKind>('Other');
  const [amount, setAmount] = useState('');
  const [day, setDay] = useState(() => toApiDate(new Date()));
  const [saving, setSaving] = useState(false);
  const ready = title.trim() !== '' && Number(amount) > 0;

  const save = async () => {
    setSaving(true);
    try {
      await profitService.addCost(branch, { title: title.trim(), kind, amount: Number(amount), expense_date: day });
      showToast.success('Cost saved');
      onSaved();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not save the cost'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SideDrawer
      isOpen
      onClose={onClose}
      title="Add a cost"
      footer={
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || !ready}>{saving ? 'Saving…' : 'Save cost'}</Button>
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="What for" htmlFor="cost-title" hint="For example: Staff salary, Rent, Electricity, Gas">
          <Input id="cost-title" value={title} onChange={(e) => setTitle(e.target.value)} />
        </Field>
        <Field label="Kind" htmlFor="cost-kind" hint="Puts the cost in the right account in your books">
          <Select id="cost-kind" value={kind} onValueChange={(v) => setKind(v as CostKind)}>
            {COST_KINDS.map((k) => (
              <SelectItem key={k} value={k}>{k}</SelectItem>
            ))}
          </Select>
        </Field>
        <Field label="Amount" htmlFor="cost-amount">
          <NumberField id="cost-amount" value={amount} onChange={setAmount} suffix="Rs" />
        </Field>
        <Field label="Date" htmlFor="cost-date">
          <Input id="cost-date" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </Field>
      </div>
    </SideDrawer>
  );
}

export function ProfitPage() {
  const { activeBranchId: branch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({ from: startOfMonth(new Date()), to: endOfDay(new Date()) }));
  const [data, setData] = useState<Profit | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await profitService.profit(branch, toApiDate(range.from), toApiDate(range.to)));
      setError(null);
    } catch (err) {
      setError(parseFrappeError(err, 'Could not load profit'));
    }
  }, [branch, range]);

  useEffect(() => {
    setData(null);
    void load();
  }, [load]);

  const remove = async (name: string) => {
    try {
      await profitService.removeCost(name);
      void load();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not remove the cost'));
    }
  };

  return (
    <div className="space-y-4">
      <PageHeader
        className="mb-0"
        title="Profit"
        description="Sales without VAT, minus food used and the costs you add."
        actions={<Button className="gap-1.5" onClick={() => setAdding(true)}><Plus className="h-4 w-4" /> Add a cost</Button>}
      />
      <DateRangeFilter value={range} onChange={setRange} />
      {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
      {data && (
        <>
          <div className="enter-list grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard size="hero" className="col-span-2 lg:order-3 lg:col-span-1" label={data.profit >= 0 ? 'Profit' : 'Loss'} value={formatCurrency(Math.abs(data.profit))} />
            <StatCard className={PHONE_VALUE} label="Sales (no VAT)" value={formatCurrency(data.sales)} />
            <StatCard className={PHONE_VALUE} label="Costs" value={formatCurrency(data.food_used + data.food_wasted - (data.food_counted ?? 0) + (data.points_used ?? 0) + data.costs)} />
          </div>
          {data.sample_prices && (
            <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              Food cost uses the example prices from the sample restaurant, so this profit is only a guess. Set your real ingredient prices in Stock &amp; recipes.
            </p>
          )}
          {(data.no_price?.length ?? 0) > 0 && (
            <p role="status" className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
              {data.no_price!.length} ingredient{data.no_price!.length === 1 ? ' has' : 's have'} no price ({data.no_price!.slice(0, 4).join(', ')}
              {data.no_price!.length > 4 ? '...' : ''}), so the food cost is too low and this profit is too high. Add the prices in Stock &amp; recipes.
            </p>
          )}
          <div className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-border bg-card shadow-xs">
            <Line label="Sales" hint={`${data.bills} paid bills, VAT taken out`} amount={data.sales} />
            <Line label="Food used" hint={data.food_known ? 'From your recipes and ingredient costs' : 'Pick one branch to see this'} amount={data.food_used} minus />
            <Line label="Food wasted or eaten by staff" amount={data.food_wasted} minus />
            {Boolean(data.food_counted) && (
              <Line
                label={(data.food_counted ?? 0) < 0 ? 'Stock missing at count' : 'Stock found at count'}
                hint="When the shelf did not match the books"
                amount={Math.abs(data.food_counted ?? 0)}
                minus={(data.food_counted ?? 0) < 0}
              />
            )}
            {Boolean(data.points_used) && (
              <Line label="Points used by guests" hint="Guests paid part of the bill with their points" amount={data.points_used ?? 0} minus />
            )}
            <Line label="Other costs" hint="The costs you add below" amount={data.costs} minus />
            <Line label={data.profit >= 0 ? 'Profit' : 'Loss'} amount={data.profit} strong />
          </div>
          <h2 className="pt-2 text-sm font-semibold text-gray-900">Costs you added</h2>
          {data.expenses.length === 0 ? (
            <EmptyState title="No costs added in these dates" text="Add salary, rent, electricity and other costs to see your real profit." />
          ) : (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-xl border border-border bg-card shadow-xs">
              {data.expenses.map((e) => (
                <li key={e.name} className="flex min-h-14 items-center justify-between gap-3 px-4 py-2.5">
                  <div className="min-w-0">
                    <p className="truncate font-medium text-gray-900">{e.title}</p>
                    <p className="text-sm text-gray-600">
                      {e.expense_date}
                      {e.kind ? ` · ${e.kind}` : ''}
                      {e.journal_entry ? ' · in the books' : ' · not in the books yet'}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="tabular-nums">{formatCurrency(e.amount)}</span>
                    <Button variant="ghost" size="icon" aria-label={`Remove ${e.title}`} onClick={() => remove(e.name)}><Trash2 className="h-4 w-4" /></Button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {adding && <CostForm branch={branch} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); void load(); }} />}
    </div>
  );
}
