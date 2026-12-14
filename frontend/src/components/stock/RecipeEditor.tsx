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

const NEW_INGREDIENT = 'CREATE_NEW_INGREDIENT';

let nextKey = 1;
const newLine = (item = '', qty = ''): Line => ({ key: nextKey++, item, qty });

interface CostSummaryProps {
  isEmpty: boolean;
  hadRecipe: boolean;
  isMade: boolean;
  batchCost: number;
  unitCost: number;
  price?: number;
  percent: number;
  unknownCost: boolean;
}

/** Food cost (or batch cost) shown beside the Save button. */
const CostSummary: React.FC<CostSummaryProps> = ({ isEmpty, hadRecipe, isMade, batchCost, unitCost, price, percent, unknownCost }) => {
  if (isEmpty) {
    return <div className="text-sm"><span className="text-gray-500">{hadRecipe ? 'Saving now removes the recipe' : 'No ingredients yet'}</span></div>;
  }
  return (
    <div className="text-sm">
      <span className="font-semibold text-gray-900">
        {isMade ? 'Batch' : 'Food'} cost {formatCurrency(isMade ? batchCost : unitCost)}
      </span>
      {!isMade && !!price && !unknownCost && (
        <span className={cn('ms-2', percent > 40 ? 'text-amber-700' : 'text-gray-500')}>{Math.round(percent)}% of {formatCurrency(price)}</span>
      )}
      {unknownCost && <p className="text-xs text-amber-700">Some ingredients have no price yet</p>}
    </div>
  );
};

/** Shown while a dish has no recipe: copy another dish's, or mark it bought ready-made. */
const RecipeStarter: React.FC<{ copyable: DishRecipe[]; onCopy: (item: string) => void; onReady: () => void }> = ({ copyable, onCopy, onReady }) => (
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
            onChange={(_, v) => onCopy(v)}
          />
        </Field>
      </div>
    )}
    <Button type="button" variant="outline" className="gap-2 max-sm:w-full" onClick={onReady}>
      <ShoppingBag className="h-4 w-4" /> Bought ready-made (Coke, water)
    </Button>
  </div>
);

interface LineRowProps {
  line: Line;
  ingredient?: Ingredient;
  options: { value: string; label: string }[];
  onPick: (value: string) => void;
  onQty: (qty: string) => void;
  onRemove: () => void;
}

const RecipeLineRow: React.FC<LineRowProps> = ({ line, ingredient, options, onPick, onQty, onRemove }) => {
  const cost = ingredient?.cost ? ingredient.cost * (Number(line.qty) || 0) : null;
  return (
    <li className="grid grid-cols-[minmax(0,1fr)_auto_2.75rem] items-center gap-2 max-sm:rounded-xl max-sm:border max-sm:border-gray-200 max-sm:p-2 sm:grid-cols-[minmax(0,1fr)_9rem_6rem_2.75rem]">
      <SearchableSelect
        id={`ingredient-${line.key}`}
        strict
        className="max-sm:col-span-3"
        value={line.item}
        placeholder="Choose an ingredient"
        options={options}
        onChange={(_, v) => onPick(v)}
      />
      <NumberField
        value={line.qty}
        onChange={onQty}
        suffix={ingredient ? SMALL_UNIT[ingredient.unit] : undefined}
        label={`Amount of ${ingredient?.name ?? 'ingredient'}`}
        placeholder="Amount"
      />
      <span className="text-end text-sm tabular-nums text-gray-500">{cost === null ? '' : formatCurrency(cost)}</span>
      <Button type="button" variant="ghost" size="icon" className="text-gray-500" aria-label={`Remove ${ingredient?.name ?? 'line'}`} onClick={onRemove}>
        <Trash2 className="h-4 w-4" />
      </Button>
    </li>
  );
};

type LoadedRecipe = Awaited<ReturnType<typeof stockService.recipe>>;

/** Loads the ingredients, the other dishes' recipes and this item's own recipe. */
function useRecipeLoad(branch: string, item: string, onRecipe: (recipe: LoadedRecipe) => void) {
  const [ingredients, setIngredients] = useState<Ingredient[]>([]);
  const [dishes, setDishes] = useState<DishRecipe[]>([]);
  const [hadRecipe, setHadRecipe] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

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
        onRecipe(recipe);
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
  }, [branch, item, onRecipe]);

  return { ingredients, setIngredients, dishes, hadRecipe, loading, loadError };
}

interface BodyProps {
  isMade: boolean;
  madeUnit?: StockUnit;
  makes: string;
  setMakes: (value: string) => void;
  isEmpty: boolean;
  copyable: DishRecipe[];
  onCopy: (item: string) => void;
  onReady: () => void;
  /** The ingredient lines and the Add ingredient button. */
  children: React.ReactNode;
}

/** The drawer content: how much it makes, how to start, then the ingredient lines. */
const RecipeBody: React.FC<BodyProps> = ({ isMade, madeUnit, makes, setMakes, isEmpty, copyable, onCopy, onReady, children }) => (
  <div className="space-y-5">
    <div className="w-full sm:w-56">
      <Field label={isMade ? 'One batch makes' : 'This recipe makes'} htmlFor="recipe-makes">
        <NumberField id="recipe-makes" value={makes} onChange={setMakes} suffix={madeUnit ? SMALL_UNIT[madeUnit] : 'plates'} />
      </Field>
    </div>

    {isEmpty && !isMade && <RecipeStarter copyable={copyable} onCopy={onCopy} onReady={onReady} />}

    <div>
      <p className="mb-2 text-sm font-medium text-gray-700">Ingredients</p>
      {children}
    </div>
  </div>
);

/** What goes into one dish (or one batch of a sauce). Mount it to open it. */
export function RecipeEditor({ branch, item, name, price, madeUnit, onClose, onSaved }: Props) {
  const [lines, setLines] = useState<Line[]>([newLine()]);
  const [makes, setMakes] = useState(madeUnit && madeUnit !== 'piece' ? '1000' : '1');
  const [saving, setSaving] = useState(false);
  /** Line waiting for a new ingredient; 'ready' = the dish itself is bought ready-made. */
  const [adding, setAdding] = useState<number | 'ready' | null>(null);

  const setRecipe = useCallback((recipe: LoadedRecipe) => {
    if (recipe.lines.length) {
      setLines(recipe.lines.map((l) => newLine(l.item, String(l.qty))));
      setMakes(String(recipe.makes));
    }
  }, []);

  const { ingredients, setIngredients, dishes, hadRecipe, loading, loadError } = useRecipeLoad(branch, item, setRecipe);

  const applyRecipe = useCallback(async (from: string) => {
    const recipe = await stockService.recipe(from);
    setRecipe(recipe);
    return recipe.lines.length > 0;
  }, [setRecipe]);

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

  const copyFrom = (from: string) => {
    applyRecipe(from).catch((err: unknown) => showToast.error(parseFrappeError(err, 'Could not copy the recipe')));
  };

  /** Ingredients still free for this line: not the dish itself, not used on another line. */
  const lineOptions = (line: Line) => [
    ...ingredients
      .filter((i) => i.item !== item && (i.item === line.item || !lines.some((l) => l.item === i.item)))
      .map((i) => ({ value: i.item, label: i.name })),
    { value: NEW_INGREDIENT, label: '+ New ingredient' },
  ];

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
            <CostSummary isEmpty={isEmpty} hadRecipe={hadRecipe} isMade={!!madeUnit} batchCost={batchCost} unitCost={unitCost} price={price} percent={percent} unknownCost={unknownCost} />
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
          <RecipeBody
            isMade={!!madeUnit}
            madeUnit={madeUnit}
            makes={makes}
            setMakes={setMakes}
            isEmpty={isEmpty}
            copyable={copyable}
            onCopy={copyFrom}
            onReady={() => setAdding('ready')}
          >
            <ul className="space-y-3 sm:space-y-2">
              {lines.map((line) => (
                <RecipeLineRow
                  key={line.key}
                  line={line}
                  ingredient={byItem.get(line.item)}
                  options={lineOptions(line)}
                  onPick={(v) => (v === NEW_INGREDIENT ? setAdding(line.key) : update(line.key, { item: v }))}
                  onQty={(qty) => update(line.key, { qty })}
                  onRemove={() => remove(line.key)}
                />
              ))}
            </ul>
            <Button type="button" variant="outline" className="mt-3 gap-1.5 max-sm:w-full" onClick={() => setLines((rows) => [...rows, newLine()])}>
              <Plus className="h-4 w-4" /> Add ingredient
            </Button>
          </RecipeBody>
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
