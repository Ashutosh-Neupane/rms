import { ChefHat, Package, Plus } from 'lucide-react';
import { formatCurrency } from '@trevo/core';
import { Badge, Button, EmptyState, ItemThumb, SkeletonRows, cn } from '@trevo/ui';
import { BIG_UNIT, UNIT_SIZE, formatQty, type DishRecipe, type Ingredient, type StockData } from '../../services/stock';

const listClass = 'enter-list divide-y divide-gray-100 overflow-hidden rounded-xl border border-border bg-card shadow-xs';
const rowClass = 'flex min-h-16 w-full items-center justify-between gap-3 rounded-none px-4 py-3 text-start transition-colors duration-150 hover:bg-gray-50 active:bg-gray-100 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary/50';

const stockBadge = (i: Ingredient) => {
  const qty = i.qty ?? 0;
  if (!i.low) return null;
  return <Badge variant={qty <= 0 ? 'danger' : 'warning'}>{qty < 0 ? 'Below zero' : qty === 0 ? 'Out' : 'Low'}</Badge>;
};

interface IngredientListProps {
  stock: StockData | null;
  ingredients: Ingredient[];
  shown: Ingredient[];
  lowOnly: boolean;
  onOpen: (item: string) => void;
  onNew: () => void;
}

export const IngredientList: React.FC<IngredientListProps> = ({ stock, ingredients, shown, lowOnly, onOpen, onNew }) => (
  <>
    {!stock ? (
      <div className={listClass}><SkeletonRows rows={6} /></div>
    ) : ingredients.length === 0 ? (
      <EmptyState
        icon={<Package />}
        title="No ingredients yet"
        text="Add what you buy, like chicken, flour and oil. Then give each dish a recipe."
        action={<Button className="gap-1.5" onClick={() => onNew()}><Plus className="h-4 w-4" /> Add ingredient</Button>}
      />
    ) : shown.length === 0 ? (
      <p className="rounded-xl border border-dashed border-border py-10 text-center text-sm text-gray-500">{lowOnly ? 'Nothing is running low.' : 'Nothing found.'}</p>
    ) : (
      <ul className={listClass}>
        {shown.map((i) => (
          <li key={i.item}>
            <Button variant="plain" size="auto" className={rowClass} onClick={() => onOpen(i.item)}>
              <span className="min-w-0">
                <span className="block truncate font-semibold text-gray-900">{i.name}</span>
                <span className="block text-xs text-gray-500">
                  {i.cost ? `${formatCurrency(i.cost * UNIT_SIZE[i.unit])} per ${BIG_UNIT[i.unit]}` : 'No price yet'} · {i.used_in ? `in ${i.used_in} recipe${i.used_in > 1 ? 's' : ''}` : 'not used yet'}
                </span>
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {stockBadge(i)}
                {i.made ? (
                  <Badge variant={i.has_recipe ? 'info' : 'warning'}>{i.has_recipe ? 'Made here' : 'Needs recipe'}</Badge>
                ) : (
                  <span className="text-base font-bold tabular-nums text-gray-900">{formatQty(i.qty ?? 0, i.unit)}</span>
                )}
              </span>
            </Button>
          </li>
        ))}
      </ul>
    )}
  </>
);

interface RecipeListProps {
  dishes: DishRecipe[] | null;
  shown: DishRecipe[];
  onOpen: (dish: DishRecipe) => void;
}

export const RecipeList: React.FC<RecipeListProps> = ({ dishes, shown, onOpen }) => (
  <>
    {!dishes ? (
      <div className={listClass}><SkeletonRows rows={6} /></div>
    ) : shown.length === 0 ? (
      <EmptyState icon={<ChefHat />} title="No dishes found" text="Dishes on your menu show up here." />
    ) : (
      <ul className={listClass}>
        {shown.map((d) => {
          const percent = d.cost !== null && d.price ? Math.round((d.cost / d.price) * 100) : null;
          return (
            <li key={d.item}>
              <Button variant="plain" size="auto" className={rowClass} onClick={() => onOpen(d)}>
                <span className="flex min-w-0 items-center gap-3">
                  <ItemThumb src={d.image} courseName={d.course ?? undefined} className="h-11 w-11 shrink-0 rounded-lg" />
                  <span className="min-w-0">
                    <span className="block truncate font-semibold text-gray-900">{d.name}</span>
                    <span className="block text-xs text-gray-500">
                      Sells for {formatCurrency(d.price)}{d.ingredients ? ` · ${d.ingredients} ingredient${d.ingredients > 1 ? 's' : ''}` : ''}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 text-end">
                  {!d.ingredients ? (
                    <span className="text-sm font-semibold text-primary-700">Add recipe</span>
                  ) : d.cost === null ? (
                    <span className="text-xs text-amber-700">Price missing</span>
                  ) : (
                    <>
                      <span className="block font-bold tabular-nums text-gray-900">{formatCurrency(d.cost)}</span>
                      <span className={cn('block text-xs', (percent ?? 0) > 40 ? 'text-amber-700' : 'text-gray-500')}>{percent}% food cost</span>
                    </>
                  )}
                </span>
              </Button>
            </li>
          );
        })}
      </ul>
    )}
  </>
);
