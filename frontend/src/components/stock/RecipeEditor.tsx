import { useCallback, useEffect, useMemo, useState } from 'react';
import { Plus, ShoppingBag, Trash2 } from 'lucide-react';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import { Button, SkeletonRows, cn, showToast } from '@trevo/ui';
import SideDrawer from '../layout/SideDrawer';
import { SearchableSelect } from '../common/SearchableSelect';
import { SMALL_UNIT, stockService, type DishRecipe, type Ingredient, type StockUnit } from '../../services/stock';
import { Field, NumberField } from './fields';
import { IngredientForm } from './IngredientForm';

interface Props {
  branch: string;
  item: string;
  name: string;
  /** Selling price of a dish; leave out for something made in the kitchen. */
  price?: number;
  /** Unit of something made in the kitchen; leave out for a dish. */
  madeUnit?: StockUnit;
  onClose: () => void;
  onSaved: () => void;
}

interface Line {
  key: number;
  item: string;
  qty: string;
}

let nextKey = 1;
const newLine = (item = '', qty = ''): Line => ({ key: nextKey++, item, qty });

/** What goes into one dish (or one batch of a sauce). Mount it to open it. */
export function RecipeEditor({ branch, item, name, price, madeUnit, onClose, onSaved }: Props) {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [dishes, setDishes] = useState<DishRecipe[]>([]);
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [makes, setMakes] = useState(madeUnit && madeUnit !== 'piece' ? '1000' : '1');
  const [hadRecipe, setHadRecipe] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  /** Line waiting for a new ingredient; 'ready' = the dish itself is bought ready-made. */
  const [adding, setAdding] = useState<number | 'ready' | null>(null);

  const setRecipe = useCallback((recipe: Awaited<ReturnType<typeof stockService.recipe>>) => {
    if (recipe.lines.length) {
      setLines(recipe.lines.map((l) => newLine(l.item, String(l.qty))));
      setMakes(String(recipe.makes));
    }
  }, []);

  const applyRecipe = useCallback(async (from: string) => {
    const recipe = await stockService.recipe(from);
    setRecipe(recipe);
    return recipe.lines.length > 0;
  }, [setRecipe]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const [stock, recipes, recipe] = await Promise.all([
          stockService.stock(branch),
          stockService.recipes(branch),
          stockService.recipe(item),
        ]);
        if (cancelled) return;
        setIngredients(stock.ingredients);
        setDishes(recipes);
        setRecipe(recipe);
        setHadRecipe(recipe.lines.length > 0);
      } catch (err: unknown) {
        if (!cancelled) setLoadError(parseFrappeError(err, 'Could not load the recipe'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [branch, item, setRecipe]);

  const byItem = useMemo(() => new Map(ingredients.map((i) => [i.item, i])), [ingredients]);
  const filled = lines.filter((l) => l.item);
  const incomplete = filled.some((l) => !(Number(l.qty) > 0));
  const unknownCost = filled.some((l) => !byItem.get(l.item)?.cost);
  const batchCost = filled.reduce((sum, l) => sum + (byItem.get(l.item)?.cost ?? 0) * (Number(l.qty) || 0), 0);
  const portions = Number(makes) || 0;
  const unitCost = portions > 0 ? batchCost / portions : 0;
  const percent = price ? (unitCost / price) * 100 : 0;
  const isEmpty = filled.length === 0;
  const copyable = dishes.filter((d) => d.ingredients > 0 && d.item !== item);

  const update = (key: number, patch: Partial<Line>) => setLines((rows) => rows.map((r) => (r.key === key ? { ...r, ...patch } : r)));
  const remove = (key: number) => setLines((rows) => (rows.length === 1 ? [newLine()] : rows.filter((r) => r.key !== key)));

  const ingredientAdded = async (added: string) => {
    const target = adding;
    setAdding(null);
    if (target === 'ready') setLines([newLine(added, '1')]);
    else if (target !== null) update(target, { item: added });
    try {
      setIngredients((await stockService.stock(branch)).ingredients);
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not refresh the ingredients'));
    }
  };

  const save = async () => {
    setSaving(true);
    try {
      await stockService.saveRecipe(branch, item, portions, filled.map((l) => ({ item: l.item, qty: Number(l.qty) })));
      showToast.success(isEmpty ? 'Recipe removed' : 'Recipe saved');
      onSaved();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not save the recipe'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <>
      <SideDrawer
        isOpen
        onClose={onClose}
        title={`Recipe: ${name}`}
        size="lg"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="text-sm">
              {isEmpty ? (
                <span className="text-gray-500">{hadRecipe ? 'Saving now removes the recipe' : 'No ingredients yet'}</span>
              ) : (
                <>
                  <span className="font-semibold text-gray-900">
                    {madeUnit ? 'Batch' : 'Food'} cost {formatCurrency(madeUnit ? batchCost : unitCost)}
                  </span>
                  {!madeUnit && !!price && !unknownCost && (
                    <span className={cn('ms-2', percent > 40 ? 'text-amber-700' : 'text-gray-500')}>{Math.round(percent)}% of {formatCurrency(price)}</span>
                  )}
                  {unknownCost && <p className="text-xs text-amber-700">Some ingredients have no price yet</p>}
                </>
              )}
            </div>
            <div className="flex gap-3 max-sm:w-full max-sm:[&>button]:flex-1">
              <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
              <Button type="button" onClick={save} disabled={saving || loading || !!loadError || incomplete || portions <= 0 || (isEmpty && !hadRecipe)}>
                {saving ? 'Saving…' : 'Save recipe'}
              </Button>
            </div>
          </div>
        }
      >
        {loading ? (
          <SkeletonRows rows={4} />
        ) : loadError ? (
          <p role="alert" className="text-sm text-red-700">{loadError}</p>
        ) : (
          <div className="space-y-5">
            <div className="w-full sm:w-56">
              <Field label={madeUnit ? 'One batch makes' : 'This recipe makes'} htmlFor="recipe-makes">
                <NumberField id="recipe-makes" value={makes} onChange={setMakes} suffix={madeUnit ? SMALL_UNIT[madeUnit] : 'plates'} />
              </Field>
            </div>

            {isEmpty && !madeUnit && (
              <div className="flex flex-wrap items-end gap-3 rounded-xl bg-gray-50 p-3">
                {copyable.length > 0 && (
                  <div className="min-w-52 flex-1">
                    <Field label="Copy from another dish">
                      <SearchableSelect
                        id="copy-recipe"
                        strict
                        value=""
                        placeholder="Choose a dish"
                        options={copyable.map((d) => ({ value: d.item, label: d.name }))}
                        onChange={(_, v) => {
                          applyRecipe(v).catch((err: unknown) => showToast.error(parseFrappeError(err, 'Could not copy the recipe')));
                        }}
                      />
                    </Field>
                  </div>
                )}
                <Button type="button" variant="outline" className="gap-2 max-sm:w-full" onClick={() => setAdding('ready')}>
                  <ShoppingBag className="h-4 w-4" /> Bought ready-made (Coke, water)
                </Button>
              </div>
            )}

            <div>
              <p className="mb-2 text-sm font-medium text-gray-700">Ingredients</p>
              <ul className="space-y-3 sm:space-y-2">
                {lines.map((line) => {
                  const ing = byItem.get(line.item);
                  const cost = ing?.cost ? ing.cost * (Number(line.qty) || 0) : null;
                  return (
                    <li key={line.key} className="grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-2 max-sm:rounded-xl max-sm:border max-sm:border-gray-200 max-sm:p-2 sm:grid-cols-[minmax(0,1fr)_9rem_6rem_2.75rem]">
                      <SearchableSelect
                        id={`ingredient-${line.key}`}
                        strict
                        className="max-sm:col-span-3"
                        value={line.item}
                        placeholder="Choose an ingredient"
                        options={[
                          ...ingredients
                            .filter((i) => i.item !== item && (i.item === line.item || !lines.some((l) => l.item === i.item)))
                            .map((i) => ({ value: i.item, label: i.name })),
                          { value: 'CREATE_NEW_INGREDIENT', label: '+ New ingredient' },
                        ]}
                        onChange={(_, v) => (v === 'CREATE_NEW_INGREDIENT' ? setAdding(line.key) : update(line.key, { item: v }))}
                      />
                      <NumberField
                        value={line.qty}
                        onChange={(qty) => update(line.key, { qty })}
                        suffix={ing ? SMALL_UNIT[ing.unit] : undefined}
                        label={`Amount of ${ing?.name ?? 'ingredient'}`}
                        placeholder="Amount"
                      />
                      <span className="text-end text-sm tabular-nums text-gray-500">{cost === null ? '' : formatCurrency(cost)}</span>
                      <Button type="button" variant="ghost" size="icon" className="text-gray-500" aria-label={`Remove ${ing?.name ?? 'line'}`} onClick={() => remove(line.key)}>
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </li>
                  );
                })}
              </ul>
              <Button type="button" variant="outline" className="mt-3 gap-1.5 max-sm:w-full" onClick={() => setLines((rows) => [...rows, newLine()])}>
                <Plus className="h-4 w-4" /> Add ingredient
              </Button>
            </div>
          </div>
        )}
      </SideDrawer>
      {adding !== null && (
        <IngredientForm
          branch={branch}
          initialName={adding === 'ready' ? name : ''}
          initialUnit={adding === 'ready' ? 'piece' : 'kg'}
          onClose={() => setAdding(null)}
          onSaved={ingredientAdded}
        />
      )}
    </>
  );
}
