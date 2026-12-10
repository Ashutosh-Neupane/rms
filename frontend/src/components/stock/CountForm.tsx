import { useState } from 'react';
import { parseFrappeError } from '@trevo/core';
import { Button, showToast } from '@trevo/ui';
import SideDrawer from '../layout/SideDrawer';
import { BIG_UNIT, UNIT_SIZE, formatQty, stockService, type Ingredient } from '../../services/stock';
import { NumberField } from './fields';

interface Props {
  branch: string;
  ingredients: Ingredient[];
  onClose: () => void;
  onSaved: () => void;
}

/** Count the shelf; only the rows filled in are changed. Mount it to open it. */
export function CountForm({ branch, ingredients, onClose, onSaved }: Props) {
  const [counts, setCounts] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const filled = ingredients.filter((i) => counts[i.item]?.trim());

  const save = async () => {
    setSaving(true);
    try {
      const res = await stockService.count(branch, filled.map((i) => ({ item: i.item, qty: Number(counts[i.item]) * UNIT_SIZE[i.unit] })));
      showToast.success(res.changed ? `${res.changed} corrected` : 'Everything matched');
      onSaved();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not save the count'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <SideDrawer
      isOpen
      onClose={onClose}
      title="Count stock"
      footer={
        <div className="flex justify-end gap-3">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="button" onClick={save} disabled={saving || !filled.length}>{saving ? 'Saving…' : `Save count${filled.length ? ` (${filled.length})` : ''}`}</Button>
        </div>
      }
    >
      <p className="mb-3 text-sm text-gray-500">Type what is really there. Leave a row empty to skip it.</p>
      <ul className="divide-y divide-gray-100">
        {ingredients.map((i) => (
          <li key={i.item} className="flex items-center justify-between gap-3 py-2.5">
            <div className="min-w-0">
              <p className="truncate font-medium text-gray-900">{i.name}</p>
              <p className="text-xs text-gray-500">System says {formatQty(i.qty ?? 0, i.unit)}</p>
            </div>
            <NumberField
              className="w-32 shrink-0"
              value={counts[i.item] ?? ''}
              onChange={(v) => setCounts((c) => ({ ...c, [i.item]: v }))}
              suffix={BIG_UNIT[i.unit]}
              label={`Counted ${i.name}`}
            />
          </li>
        ))}
      </ul>
    </SideDrawer>
  );
}
