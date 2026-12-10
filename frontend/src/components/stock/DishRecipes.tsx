import { useCallback, useEffect, useState } from 'react';
import { ChefHat } from 'lucide-react';
import { formatCurrency } from '@trevo/core';
import { Button } from '@trevo/ui';
import { stockService, type DishRecipe } from '../../services/stock';

interface Props {
  branch: string;
  dish: string;
  /** Changes when a recipe was saved, to reload. */
  version: number;
  onEdit: (dish: DishRecipe) => void;
}

/** Recipe section of the dish form: one row for the dish, or one per variant. */
export function DishRecipes({ branch, dish, version, onEdit }: Props) {
  const [rows, setRows] = useState<DishRecipe[] | null>(null);

  const load = useCallback(() => {
    stockService
      .recipes(branch)
      .then((all) => setRows(all.filter((d) => d.item === dish || d.variant_of === dish)))
      .catch(() => setRows([]));
  }, [branch, dish]);

  useEffect(load, [load, version]);

  if (!rows?.length) return null;
  return (
    <div className="rounded-xl border border-gray-200 p-3">
      <p className="text-sm font-semibold text-gray-700">Recipe</p>
      <p className="text-xs text-gray-500">Ingredients go down in stock by themselves when the dish is sold.</p>
      <ul className="mt-2 divide-y divide-gray-100">
        {rows.map((r) => (
          <li key={r.item} className="flex items-center justify-between gap-3 py-2">
            <div className="min-w-0">
              {rows.length > 1 && <p className="truncate font-medium text-gray-900">{r.name}</p>}
              <p className="text-xs text-gray-500">
                {r.ingredients ? `${r.ingredients} ingredient${r.ingredients > 1 ? 's' : ''}${r.cost === null ? '' : ` · costs ${formatCurrency(r.cost)}`}` : 'No recipe yet'}
              </p>
            </div>
            <Button type="button" variant="outline" size="sm" className="shrink-0 gap-1.5" onClick={() => onEdit(r)}>
              <ChefHat className="h-4 w-4" /> {r.ingredients ? 'Edit recipe' : 'Add recipe'}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
