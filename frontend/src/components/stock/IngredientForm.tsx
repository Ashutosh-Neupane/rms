import { useState } from 'react';
import { getCurrencySymbol, parseFrappeError } from '@trevo/core';
import { Button, Input, SegmentedControl, showToast } from '@trevo/ui';
import SideDrawer from '../layout/SideDrawer';
import { BIG_UNIT, UNIT_SIZE, stockService, type StockUnit } from '../../services/stock';
import { Field, NumberField } from './fields';

interface Props {
  branch: string;
  initialName?: string;
  initialUnit?: StockUnit;
  onClose: () => void;
  onSaved: (item: string) => void;
}

/** New ingredient. Mount it to open it. */
export function IngredientForm({ branch, initialName = '', initialUnit = 'kg', onClose, onSaved }: Props) {
  const [name, setName] = useState(initialName);
  const [unit, setUnit] = useState<StockUnit>(initialUnit);
  const [made, setMade] = useState<'bought' | 'made'>('bought');
  const [cost, setCost] = useState('');
  const [opening, setOpening] = useState('');
  const [low, setLow] = useState('');
  const [saving, setSaving] = useState(false);
  const size = UNIT_SIZE[unit];

  const save = async () => {
    setSaving(true);
    try {
      const item = await stockService.saveIngredient(branch, {
        name,
        unit,
        made: made === 'made' ? 1 : 0,
        cost: (Number(cost) || 0) / size,
        opening_qty: (Number(opening) || 0) * size,
        low_level: (Number(low) || 0) * size,
      });
      showToast.success(`${name.trim()} added`);
      onSaved(item);
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not add the ingredient'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SideDrawer
      isOpen
      onClose={onClose}
      title="New ingredient"
      footer={
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || !name.trim()}>{saving ? 'Saving…' : 'Add ingredient'}</Button>
        </div>
      }
    >
      <div className="space-y-5">
        <Field label="Name" htmlFor="ing-name">
          <Input id="ing-name" value={name} maxLength={120} placeholder="Chicken, flour, oil…" onChange={(e) => setName(e.target.value)} autoFocus />
        </Field>
        <Field label="Measured in">
          <SegmentedControl
            aria-label="Measured in"
            value={unit}
            onValueChange={(v) => setUnit(v as StockUnit)}
            options={[{ value: 'kg', label: 'Weight (kg)' }, { value: 'litre', label: 'Liquid (L)' }, { value: 'piece', label: 'Pieces' }]}
          />
        </Field>
        <Field
          label="Where it comes from"
          hint={made === 'made' ? 'Give it a recipe next. Selling a dish then uses the raw ingredients behind it.' : undefined}
        >
          <SegmentedControl
            aria-label="Where it comes from"
            value={made}
            onValueChange={(v) => setMade(v as 'bought' | 'made')}
            options={[{ value: 'bought', label: 'We buy it' }, { value: 'made', label: 'We make it (sauce, dough)' }]}
          />
        </Field>
        {made === 'bought' && (
          <>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label={`Price per ${BIG_UNIT[unit]}`} htmlFor="ing-cost">
                <NumberField id="ing-cost" value={cost} onChange={setCost} suffix={getCurrencySymbol()} />
              </Field>
              <Field label="In stock now" htmlFor="ing-open">
                <NumberField id="ing-open" value={opening} onChange={setOpening} suffix={BIG_UNIT[unit]} />
              </Field>
            </div>
            <Field label="Warn me when it drops to" htmlFor="ing-low" hint="Leave empty for no warning.">
              <NumberField id="ing-low" value={low} onChange={setLow} suffix={BIG_UNIT[unit]} />
            </Field>
          </>
        )}
      </div>
    </SideDrawer>
  );
}
