import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { endOfDay, startOfMonth } from 'date-fns';
import { AlertTriangle, ChefHat, ClipboardCheck, Package, Plus, Search, ShoppingCart } from 'lucide-react';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import {
  Badge, Button, DataTable, EmptyState, Input, ItemThumb, PageHeader, SkeletonRows, StatCard, Tabs, TabsContent, TabsList, TabsTrigger, cn, showToast,
  type DataTableColumn,
} from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { BIG_UNIT, UNIT_SIZE, formatQty, stockService, type DishRecipe, type Ingredient, type StockData, type UsageRow } from '../../services/stock';
import { IngredientForm } from '../../components/stock/IngredientForm';
import { IngredientDetails } from '../../components/stock/IngredientDetails';
import { PurchaseForm } from '../../components/stock/PurchaseForm';
import { CountForm } from '../../components/stock/CountForm';
import { RecipeEditor } from '../../components/stock/RecipeEditor';
import { WastageReport } from '../../components/stock/WastageReport';

type Open =
  | { kind: 'new' }
  | { kind: 'count' }
  | { kind: 'buy'; item?: string }
  | { kind: 'details'; item: string }
  | { kind: 'dish'; dish: DishRecipe }
  | { kind: 'made'; ingredient: Ingredient };

const listClass = 'divide-y divide-gray-100 overflow-hidden rounded-xl border border-border bg-card shadow-xs';
const rowClass = 'flex min-h-16 w-full items-center justify-between gap-3 rounded-none px-4 py-3 text-start hover:bg-gray-50';

export function StockPage() {
  const { activeBranchId: branch } = useBranchContext();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const tab = params.get('tab') ?? 'ingredients';
  const lowOnly = params.get('low') === '1';
  const [stock, setStock] = useState<StockData | null>(null);
  const [dishes, setDishes] = useState<DishRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Open | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([stockService.stock(branch), stockService.recipes(branch)]);
      setStock(s);
      setDishes(d);
      setError(null);
    } catch (err) {
      setError(parseFrappeError(err, 'Could not load stock'));
    }
  }, [branch]);

  useEffect(() => {
    void load();
  }, [load]);

  const close = () => setOpen(null);
  const saved = () => {
    close();
    void load();
  };
  const setParam = (next: Record<string, string>) => setParams(next, { replace: true });
  const matches = (name: string) => name.toLowerCase().includes(search.trim().toLowerCase());

  const ingredients = stock?.ingredients ?? [];
  const bought = ingredients.filter((i) => !i.made);
  const lowCount = ingredients.filter((i) => i.low).length;
  const shownIngredients = ingredients.filter((i) => matches(i.name) && (!lowOnly || i.low));
  const shownDishes = (dishes ?? []).filter((d) => matches(d.name));
  const withoutRecipe = (dishes ?? []).filter((d) => !d.ingredients).length;
  const details = open?.kind === 'details' ? ingredients.find((i) => i.item === open.item) : undefined;

  const retry = async () => {
    try {
      const { failed } = await stockService.retryBills(branch);
      if (failed) showToast.error(`${failed} bill(s) still could not update stock`);
      else showToast.success('Stock is up to date');
      void load();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not update stock'));
    }
  };

  if (error) {
    return <EmptyState icon={<AlertTriangle />} title="Stock could not be shown" text={error} action={<Button onClick={() => void load()}>Try again</Button>} />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        className="mb-0"
        title="Stock & recipes"
        description="Buying adds stock. Every paid bill takes out what its recipes use."
        actions={
          bought.length > 0 && (
            <>
              <Button variant="outline" className="gap-1.5" onClick={() => setOpen({ kind: 'count' })}><ClipboardCheck className="h-4 w-4" /> {stock?.day_end_check ? 'Day-end count' : 'Count'}</Button>
              <Button className="gap-1.5" onClick={() => setOpen({ kind: 'buy' })}><ShoppingCart className="h-4 w-4" /> Add purchase</Button>
            </>
          )
        }
      />

      {stock?.day_end_check && !stock.counted_today && bought.length > 0 && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
          <span>Day-end count not done today. Count the shelf at closing and Trevo shows what went missing.</span>
          <Button variant="outline" size="sm" onClick={() => setOpen({ kind: 'count' })}>Count now</Button>
        </div>
      )}

      {stock?.sample_prices && (
        <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>The ingredient prices are examples from the sample restaurant. Open an ingredient and type your real price before you trust cost and profit.</span>
          <Button variant="outline" size="sm" onClick={() => navigate('/settings/sample')}>Sample restaurant</Button>
        </div>
      )}

      {!!stock?.pending_bills && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>{stock.pending_bills} paid bill(s) have not reduced stock yet.</span>
          <Button variant="outline" size="sm" onClick={retry}>Update stock now</Button>
        </div>
      )}

      <Tabs value={tab} onValueChange={(v) => setParam({ tab: v })}>
        <TabsList className="max-sm:flex max-sm:w-full max-sm:[&>button]:flex-1">
          <TabsTrigger value="ingredients">Ingredients</TabsTrigger>
          <TabsTrigger value="recipes">Recipes</TabsTrigger>
          <TabsTrigger value="usage">Usage</TabsTrigger>
          {stock?.day_end_check && <TabsTrigger value="wastage">Day-end check</TabsTrigger>}
        </TabsList>

        {tab !== 'usage' && tab !== 'wastage' && (
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <div className="relative min-w-48 flex-1 sm:max-w-xs">
              <Search className="absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input value={search} aria-label="Search" placeholder="Search" className="ps-9" onChange={(e) => setSearch(e.target.value)} />
            </div>
            {tab === 'ingredients' && (lowCount > 0 || lowOnly) && (
              <Button variant={lowOnly ? 'default' : 'outline'} aria-pressed={lowOnly} onClick={() => setParam(lowOnly ? {} : { low: '1' })}>Running low ({lowCount})</Button>
            )}
            {tab === 'ingredients' && ingredients.length > 0 && (
              <Button variant="outline" className="gap-1.5 sm:ms-auto" onClick={() => setOpen({ kind: 'new' })}><Plus className="h-4 w-4" /> New ingredient</Button>
            )}
            {tab === 'recipes' && withoutRecipe > 0 && <p className="text-sm text-gray-500">{withoutRecipe} without a recipe</p>}
          </div>
        )}

        <TabsContent value="ingredients">
          {!stock ? (
            <div className={listClass}><SkeletonRows rows={6} /></div>
          ) : ingredients.length === 0 ? (
            <EmptyState
              icon={<Package />}
              title="No ingredients yet"
              text="Add what you buy, like chicken, flour and oil. Then give each dish a recipe."
              action={<Button className="gap-1.5" onClick={() => setOpen({ kind: 'new' })}><Plus className="h-4 w-4" /> Add ingredient</Button>}
            />
          ) : shownIngredients.length === 0 ? (
            <p className="py-10 text-center text-sm text-gray-500">{lowOnly ? 'Nothing is running low.' : 'Nothing found.'}</p>
          ) : (
            <ul className={listClass}>
              {shownIngredients.map((i) => (
                <li key={i.item}>
                  <Button variant="plain" size="auto" className={rowClass} onClick={() => setOpen({ kind: 'details', item: i.item })}>
                    <span className="min-w-0">
                      <span className="block truncate font-semibold text-gray-900">{i.name}</span>
                      <span className="block text-xs text-gray-500">
                        {i.cost ? `${formatCurrency(i.cost * UNIT_SIZE[i.unit])} per ${BIG_UNIT[i.unit]}` : 'No price yet'} · {i.used_in ? `in ${i.used_in} recipe${i.used_in > 1 ? 's' : ''}` : 'not used yet'}
                      </span>
                    </span>
                    <span className="flex shrink-0 items-center gap-2">
                      {i.low && <Badge variant={(i.qty ?? 0) <= 0 ? 'danger' : 'warning'}>{(i.qty ?? 0) < 0 ? 'Below zero' : (i.qty ?? 0) === 0 ? 'Out' : 'Low'}</Badge>}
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
        </TabsContent>

        <TabsContent value="recipes">
          {!dishes ? (
            <div className={listClass}><SkeletonRows rows={6} /></div>
          ) : shownDishes.length === 0 ? (
            <EmptyState icon={<ChefHat />} title="No dishes found" text="Dishes on your menu show up here." />
          ) : (
            <ul className={listClass}>
              {shownDishes.map((d) => {
                const percent = d.cost !== null && d.price ? Math.round((d.cost / d.price) * 100) : null;
                return (
                  <li key={d.item}>
                    <Button variant="plain" size="auto" className={rowClass} onClick={() => setOpen({ kind: 'dish', dish: d })}>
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
        </TabsContent>

        <TabsContent value="usage">
          <Usage branch={branch} />
        </TabsContent>

        <TabsContent value="wastage">
          <WastageReport branch={branch} />
        </TabsContent>
      </Tabs>

      {open?.kind === 'new' && (
        <IngredientForm branch={branch} onClose={close} onSaved={saved} />
      )}
      {open?.kind === 'count' && <CountForm branch={branch} ingredients={bought} onClose={close} onSaved={saved} />}
      {open?.kind === 'buy' && stock && <PurchaseForm branch={branch} stock={stock} initialItem={open.item} onClose={close} onSaved={saved} />}
      {details && (
        <IngredientDetails
          branch={branch}
          ingredient={details}
          onClose={close}
          onChanged={() => void load()}
          onBuy={() => setOpen({ kind: 'buy', item: details.item })}
          onRecipe={() => setOpen({ kind: 'made', ingredient: details })}
        />
      )}
      {open?.kind === 'dish' && <RecipeEditor branch={branch} item={open.dish.item} name={open.dish.name} price={open.dish.price} onClose={close} onSaved={saved} />}
      {open?.kind === 'made' && <RecipeEditor branch={branch} item={open.ingredient.item} name={open.ingredient.name} madeUnit={open.ingredient.unit} onClose={close} onSaved={saved} />}
    </div>
  );
}

const qtyColumn = (key: 'start' | 'bought' | 'sold' | 'wasted' | 'end', header: string): DataTableColumn<UsageRow> => ({
  key,
  header,
  align: 'right',
  render: (r) => formatQty(r[key], r.unit),
  csv: (r) => formatQty(r[key], r.unit),
});

const usageColumns: DataTableColumn<UsageRow>[] = [
  { key: 'name', header: 'Ingredient' },
  qtyColumn('start', 'At start'),
  qtyColumn('bought', 'Bought'),
  qtyColumn('sold', 'Used in dishes'),
  qtyColumn('wasted', 'Wasted / staff'),
  {
    key: 'counted',
    header: 'Count difference',
    align: 'right',
    render: (r) => (
      <span className={cn(r.counted < 0 && 'font-semibold text-red-700')}>
        {r.counted ? `${r.counted > 0 ? '+' : ''}${formatQty(r.counted, r.unit)}` : '0'}
      </span>
    ),
    csv: (r) => formatQty(r.counted, r.unit),
  },
  qtyColumn('end', 'At end'),
];

function Usage({ branch }: { branch: string }) {
  const [range, setRange] = useState<DateRangeValue>(() => ({ from: startOfMonth(new Date()), to: endOfDay(new Date()) }));
  const [rows, setRows] = useState<UsageRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setRows(null);
    setError(null);
    stockService
      .usage(branch, toApiDate(range.from), toApiDate(range.to))
      .then((r) => !cancelled && setRows(r))
      .catch((err: unknown) => !cancelled && setError(parseFrappeError(err, 'Could not load usage')));
    return () => {
      cancelled = true;
    };
  }, [branch, range]);

  const sum = (key: 'sold_value' | 'wasted_value' | 'counted_value') => (rows ?? []).reduce((t, r) => t + r[key], 0);
  const missing = -sum('counted_value');

  return (
    <div className="mt-4 space-y-4">
      <DateRangeFilter value={range} onChange={setRange} />
      {error ? (
        <p role="alert" className="text-sm text-red-700">{error}</p>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
            <StatCard label="Used in dishes" value={formatCurrency(sum('sold_value'))} />
            <StatCard label="Wasted and staff meals" value={formatCurrency(sum('wasted_value'))} />
            <StatCard label={missing < 0 ? 'Extra found when counting' : 'Missing when counted'} value={formatCurrency(Math.abs(missing))} />
          </div>
          <DataTable columns={usageColumns} rows={rows ?? []} isLoading={!rows} emptyMessage="No stock movement in these dates." exportFileName="stock-usage" />
        </>
      )}
    </div>
  );
}
