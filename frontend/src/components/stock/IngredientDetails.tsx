import { useCallback, useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ChefHat, ShoppingCart, Undo2 } from 'lucide-react';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { Button, Input, SegmentedControl, SkeletonRows, cn, showToast } from '@trevo/ui';
import SideDrawer from '../layout/SideDrawer';
import { BIG_UNIT, SMALL_UNIT, UNIT_SIZE, formatQty, stockService, type Ingredient, type Movement, type StockUnit } from '../../services/stock';
import { Field, NumberField } from './fields';

const REASONS = ['Wasted', 'Staff meal', 'Other use'];

interface Props {
  branch: string;
  ingredient: Ingredient;
  onClose: () => void;
  /** Stock or the ingredient changed. */
  onChanged: () => void;
  onBuy: () => void;
  onRecipe: () => void;
}

interface TakeOutProps {
  unit: StockUnit;
  reason: string;
  setReason: (reason: string) => void;
  qty: string;
  setQty: (qty: string) => void;
  note: string;
  setNote: (note: string) => void;
  busy: boolean;
  onTakeOut: () => void;
}

/** Take stock out for wastage, staff meals and the like. */
const TakeOutSection: React.FC<TakeOutProps> = ({ unit, reason, setReason, qty, setQty, note, setNote, busy, onTakeOut }) => (
  <section className="space-y-3 rounded-xl border border-gray-200 p-3">
    <h3 className="text-sm font-semibold text-gray-700">Take out of stock</h3>
    <SegmentedControl aria-label="Reason" value={reason} onValueChange={setReason} options={REASONS.map((r) => ({ value: r, label: r }))} />
    <div className="grid gap-2 sm:grid-cols-[9rem_minmax(0,1fr)_auto]">
      <NumberField value={qty} onChange={setQty} suffix={SMALL_UNIT[unit]} label="Amount to take out" placeholder="Amount" />
      <Input value={note} maxLength={200} aria-label="Note" placeholder="Note (optional)" onChange={(e) => setNote(e.target.value)} />
      <Button type="button" variant="outline" disabled={busy || !(Number(qty) > 0)} onClick={onTakeOut}>Take out</Button>
    </div>
  </section>
);

interface HistoryProps {
  history: Movement[] | null;
  unit: StockUnit;
  busy: boolean;
  confirmUndo: string | null;
  setConfirmUndo: (voucher: string | null) => void;
  onUndo: (voucher: string) => void;
}

const MovementRow: React.FC<Omit<HistoryProps, 'history'> & { m: Movement }> = ({ m, unit, busy, confirmUndo, setConfirmUndo, onUndo }) => (
  <li className="flex min-h-14 items-center justify-between gap-3 py-2 text-sm">
    <div className="min-w-0">
      <p className="font-medium text-gray-900">{m.reason}</p>
      <p className="truncate text-xs text-gray-500">{format(new Date(m.when.replace(' ', 'T')), 'd MMM, h:mm a')}{m.note ? ` · ${m.note}` : ''}</p>
    </div>
    <div className="flex shrink-0 items-center gap-2">
      <span className={cn('font-semibold tabular-nums', m.qty > 0 ? 'text-green-700' : 'text-gray-700')}>{m.qty > 0 ? '+' : ''}{formatQty(m.qty, unit)}</span>
      {m.can_undo && (confirmUndo === m.voucher ? (
        <Button type="button" variant="destructive" size="sm" disabled={busy} onClick={() => { setConfirmUndo(null); onUndo(m.voucher); }}>
          {m.reason === 'Bought' ? 'Cancel whole bill?' : 'Undo?'}
        </Button>
      ) : (
        <Button type="button" variant="ghost" size="icon" className="text-gray-500" disabled={busy} aria-label={`Undo ${m.reason}`} onClick={() => setConfirmUndo(m.voucher)}>
          <Undo2 className="h-4 w-4" />
        </Button>
      ))}
    </div>
  </li>
);

/** What went in and out of this ingredient, newest first, with Undo. */
const MovementHistory: React.FC<HistoryProps> = ({ history, ...row }) => (
  <section>
    <h3 className="mb-1 text-sm font-semibold text-gray-700">History</h3>
    {history === null ? (
      <SkeletonRows rows={3} />
    ) : history.length === 0 ? (
      <p className="text-sm text-gray-500">Nothing yet.</p>
    ) : (
      <ul className="divide-y divide-gray-100">
        {history.map((m) => <MovementRow key={m.voucher} m={m} {...row} />)}
      </ul>
    )}
  </section>
);

/** One ingredient: take stock out, see its history, change it. Mount it to open it. */
export function IngredientDetails({ branch, ingredient: ing, onClose, onChanged, onBuy, onRecipe }: Props) {
  const size = UNIT_SIZE[ing.unit];
  const [name, setName] = useState(ing.name);
  const [low, setLow] = useState(ing.low_level ? String(ing.low_level / size) : '');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState(REASONS[0]);
  const [note, setNote] = useState('');
  const [history, setHistory] = useState<Movement[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmUndo, setConfirmUndo] = useState<string | null>(null);

  const loadHistory = useCallback(() => {
    if (ing.made) return;
    stockService.movements(branch, ing.item).then(setHistory).catch((err: unknown) => {
      setHistory([]);
      showToast.error(parseFrappeError(err, 'Could not load the history'));
    });
  }, [branch, ing.item, ing.made]);

  useEffect(loadHistory, [loadHistory]);

  const run = async (action: () => Promise<unknown>, done: string, close = false) => {
    setBusy(true);
    try {
      await action();
      showToast.success(done);
      onChanged();
      if (close) onClose();
      else loadHistory();
      return true;
    } catch (err) {
      showToast.error(parseFrappeError(err, 'That did not work'));
      return false;
    } finally {
      setBusy(false);
    }
  };

  const takeOut = async () => {
    if (await run(() => stockService.removeStock(branch, ing.item, Number(qty), reason, note), 'Taken out of stock')) {
      setQty('');
      setNote('');
    }
  };

  const changed = name.trim() !== ing.name || (Number(low) || 0) * size !== ing.low_level;

  return (
    <SideDrawer isOpen onClose={onClose} title={ing.name}>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className={cn('text-2xl font-bold tabular-nums', ing.low ? 'text-red-700' : 'text-gray-900')}>
              {ing.made ? 'Made in kitchen' : formatQty(ing.qty ?? 0, ing.unit)}
            </p>
            <p className="text-sm text-gray-500">{ing.cost ? `${formatCurrency(ing.cost * size)} per ${BIG_UNIT[ing.unit]}` : 'No price yet'}</p>
          </div>
          {ing.made ? (
            <Button type="button" className="gap-2" onClick={onRecipe}><ChefHat className="h-4 w-4" /> {ing.has_recipe ? 'Edit recipe' : 'Add recipe'}</Button>
          ) : (
            <Button type="button" className="gap-2" onClick={onBuy}><ShoppingCart className="h-4 w-4" /> Add purchase</Button>
          )}
        </div>

        {!ing.made && <TakeOutSection unit={ing.unit} reason={reason} setReason={setReason} qty={qty} setQty={setQty} note={note} setNote={setNote} busy={busy} onTakeOut={takeOut} />}

        <section className="space-y-3">
          <Field label="Name" htmlFor="edit-ing-name">
            <Input id="edit-ing-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
          </Field>
          {!ing.made && (
            <Field label="Warn me when it drops to" htmlFor="edit-ing-low">
              <NumberField id="edit-ing-low" value={low} onChange={setLow} suffix={BIG_UNIT[ing.unit]} />
            </Field>
          )}
          <div className="flex flex-wrap justify-between gap-3">
            <Button type="button" variant="ghost" className="text-red-700" disabled={busy} onClick={() => run(() => stockService.removeIngredient(ing.item), `${ing.name} removed`, true)}>
              Remove ingredient
            </Button>
            <Button
              type="button"
              disabled={busy || !changed || !name.trim()}
              onClick={() => run(() => stockService.saveIngredient(branch, { item: ing.item, name, unit: ing.unit, low_level: (Number(low) || 0) * size }), 'Saved', true)}
            >
              Save
            </Button>
          </div>
        </section>

        {!ing.made && <MovementHistory history={history} unit={ing.unit} busy={busy} confirmUndo={confirmUndo} setConfirmUndo={setConfirmUndo} onUndo={(voucher) => void run(() => stockService.undo(branch, voucher), 'Undone')} />}
      </div>
    </SideDrawer>
  );
}
