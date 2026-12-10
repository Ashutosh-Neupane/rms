import { useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { formatCurrency, getCurrencySymbol, parseFrappeError } from '@trevo/core';
import { Button, Input, SegmentedControl, Switch, showToast } from '@trevo/ui';
import SideDrawer from '../layout/SideDrawer';
import { SearchableSelect } from '../common/SearchableSelect';
import { BIG_UNIT, UNIT_SIZE, stockService, type StockData } from '../../services/stock';
import { Field, NumberField } from './fields';

interface Line {
  key: number;
  item: string;
  qty: string;
  price: string;
}

let nextKey = 1;
const newLine = (item = ''): Line => ({ key: nextKey++, item, qty: '', price: '' });

interface Props {
  branch: string;
  stock: StockData;
  initialItem?: string;
  onClose: () => void;
  onSaved: () => void;
}

/** Stock up: what was bought, from whom, for how much. Mount it to open it. */
export function PurchaseForm({ branch, stock, initialItem, onClose, onSaved }: Props) {
  const [lines, setLines] = useState<Line[]>([newLine(initialItem)]);
  const [supplier, setSupplier] = useState('');
  const [billNo, setBillNo] = useState('');
  const [paid, setPaid] = useState<'cash' | 'later'>('cash');
  const [withVat, setWithVat] = useState(false);
  const [saving, setSaving] = useState(false);

  const bought = stock.ingredients.filter((i) => !i.made);
  const filled = lines.filter((l) => l.item);
  const complete = filled.length > 0 && filled.every((l) => Number(l.qty) > 0 && Number(l.price) > 0);
  const net = filled.reduce((sum, l) => sum + (Number(l.qty) || 0) * (Number(l.price) || 0), 0);
  const total = withVat && stock.vat_rate ? net * (1 + stock.vat_rate / 100) : net;
  const update = (key: number, patch: Partial<Line>) => setLines((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));

  const save = async () => {
    setSaving(true);
    try {
      await stockService.purchase(branch, {
        supplier,
        bill_no: billNo,
        paid: paid === 'cash' ? 1 : 0,
        with_vat: withVat ? 1 : 0,
        lines: filled.map((l) => ({ item: l.item, qty: Number(l.qty), price: Number(l.price) })),
      });
      showToast.success('Stock added');
      onSaved();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not add the purchase'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SideDrawer
      isOpen
      onClose={onClose}
      title="Add purchase"
      size="lg"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-base font-semibold text-gray-900">Total {formatCurrency(total)}</span>
          <div className="flex gap-3 max-sm:w-full max-sm:[&>button]:flex-1">
            <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
            <Button type="button" onClick={save} disabled={saving || !complete}>{saving ? 'Saving…' : 'Add to stock'}</Button>
          </div>
        </div>
      }
    >
      <div className="space-y-5">
        <ul className="space-y-3">
          {lines.map((line) => {
            const ing = bought.find((i) => i.item === line.item);
            return (
              <li key={line.key} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_2.75rem] items-center gap-2 max-sm:rounded-xl max-sm:border max-sm:border-gray-200 max-sm:p-2 sm:grid-cols-[minmax(0,1fr)_9rem_10rem_2.75rem]">
                <SearchableSelect
                  id={`buy-${line.key}`}
                  strict
                  className="max-sm:col-span-3"
                  value={line.item}
                  placeholder="Choose an ingredient"
                  options={bought
                    .filter((i) => i.item === line.item || !lines.some((l) => l.item === i.item))
                    .map((i) => ({ value: i.item, label: i.name }))}
                  onChange={(_, item) => {
                    const cost = bought.find((i) => i.item === item);
                    update(line.key, { item, price: cost?.cost ? String(Math.round(cost.cost * UNIT_SIZE[cost.unit] * 100) / 100) : '' });
                  }}
                />
                <NumberField value={line.qty} onChange={(qty) => update(line.key, { qty })} suffix={ing && BIG_UNIT[ing.unit]} label="Amount bought" placeholder="Amount" />
                <NumberField
                  value={line.price}
                  onChange={(price) => update(line.key, { price })}
                  suffix={ing ? `${getCurrencySymbol()}/${BIG_UNIT[ing.unit]}` : getCurrencySymbol()}
                  label="Price per unit"
                  placeholder="Price"
                />
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="text-gray-500"
                  aria-label={`Remove ${ing?.name ?? 'line'}`}
                  onClick={() => setLines((rows) => (rows.length === 1 ? [newLine()] : rows.filter((r) => r.key !== line.key)))}
                >
                  <Trash2 className="h-4 w-4" />
                </Button>
              </li>
            );
          })}
        </ul>
        <Button type="button" variant="outline" className="gap-1.5 max-sm:w-full" onClick={() => setLines((rows) => [...rows, newLine()])}>
          <Plus className="h-4 w-4" /> Add line
        </Button>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Bought from" hint="Optional. A new name is added to your suppliers.">
            <SearchableSelect id="buy-supplier" value={supplier} placeholder="Local market" options={stock.suppliers.map((s) => ({ value: s, label: s }))} onChange={(_, v) => setSupplier(v)} />
          </Field>
          <Field label="Bill number" htmlFor="buy-bill">
            <Input id="buy-bill" value={billNo} maxLength={60} placeholder="Optional" onChange={(e) => setBillNo(e.target.value)} />
          </Field>
        </div>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-4">
          <SegmentedControl
            aria-label="Payment"
            value={paid}
            onValueChange={(v) => setPaid(v as 'cash' | 'later')}
            options={[{ value: 'cash', label: 'Paid in cash' }, { value: 'later', label: 'Pay later' }]}
          />
          {!!stock.vat_rate && (
            <label className="flex min-h-11 cursor-pointer items-center gap-2 text-sm text-gray-700">
              <Switch checked={withVat} onCheckedChange={setWithVat} aria-label="VAT bill" />
              VAT bill (prices above are before {stock.vat_rate}% VAT)
            </label>
          )}
        </div>
      </div>
    </SideDrawer>
  );
}
