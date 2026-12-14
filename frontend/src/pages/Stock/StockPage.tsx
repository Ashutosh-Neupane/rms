import { useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, ClipboardCheck, Plus, Search, ShoppingCart } from 'lucide-react';
import { parseFrappeError } from '@trevo/core';
import { Button, EmptyState, Input, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger, showToast } from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { stockService, type DishRecipe, type Ingredient, type StockData } from '../../services/stock';
import { IngredientForm } from '../../components/stock/IngredientForm';
import { IngredientDetails } from '../../components/stock/IngredientDetails';
import { PurchaseForm } from '../../components/stock/PurchaseForm';
import { CountForm } from '../../components/stock/CountForm';
import { RecipeEditor } from '../../components/stock/RecipeEditor';
import { WastageReport } from '../../components/stock/WastageReport';
import { UsageTab } from '../../components/stock/UsageTab';
import { StockNotices } from '../../components/stock/StockNotices';
import { IngredientList, RecipeList } from '../../components/stock/StockLists';

type Open =
  | { kind: 'new' }
  | { kind: 'count' }
  | { kind: 'buy'; item?: string }
  | { kind: 'details'; item: string }
  | { kind: 'dish'; dish: DishRecipe }
  | { kind: 'made'; ingredient: Ingredient };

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

      {stock && <StockNotices stock={stock} hasBought={bought.length > 0} onCount={() => setOpen({ kind: 'count' })} onSample={() => navigate('/settings/sample')} onRetry={retry} />}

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
          <IngredientList stock={stock} ingredients={ingredients} shown={shownIngredients} lowOnly={lowOnly} onOpen={(item) => setOpen({ kind: 'details', item })} onNew={() => setOpen({ kind: 'new' })} />
        </TabsContent>

        <TabsContent value="recipes">
          <RecipeList dishes={dishes} shown={shownDishes} onOpen={(dish) => setOpen({ kind: 'dish', dish })} />
        </TabsContent>

        <TabsContent value="usage">
          <UsageTab branch={branch} />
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
