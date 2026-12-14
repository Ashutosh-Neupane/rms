import { useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle } from 'lucide-react';
import { Button, EmptyState, PageHeader, Tabs, TabsContent, TabsList, TabsTrigger } from '@trevo/ui';
import { useBranchContext } from '../../context/BranchContext';
import { WastageReport } from '../../components/stock/WastageReport';
import { UsageTab } from '../../components/stock/UsageTab';
import { StockNotices } from '../../components/stock/StockNotices';
import { IngredientList, RecipeList } from '../../components/stock/StockLists';
import { StockHeaderActions } from '../../components/stock/StockHeaderActions';
import { StockToolbar } from '../../components/stock/StockToolbar';
import { StockDrawers, type Open } from '../../components/stock/StockDrawers';
import { stockView } from '../../components/stock/stockView';
import { useStockData } from '../../components/stock/useStockData';

export function StockPage() {
  const { activeBranchId: branch } = useBranchContext();
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const tab = params.get('tab') ?? 'ingredients';
  const lowOnly = params.get('low') === '1';
  const { stock, dishes, error, load, retry } = useStockData(branch);
  const [search, setSearch] = useState('');
  const [open, setOpen] = useState<Open | null>(null);

  const close = () => setOpen(null);
  const saved = () => {
    close();
    void load();
  };
  const setParam = (next: Record<string, string>) => setParams(next, { replace: true });
  const { ingredients, bought, lowCount, shownIngredients, shownDishes, withoutRecipe } = stockView(stock, dishes, search, lowOnly);
  const details = open?.kind === 'details' ? ingredients.find((i) => i.item === open.item) : undefined;

  if (error) {
    return <EmptyState icon={<AlertTriangle />} title="Stock could not be shown" text={error} action={<Button onClick={() => void load()}>Try again</Button>} />;
  }

  return (
    <div className="space-y-5">
      <PageHeader
        className="mb-0"
        title="Stock & recipes"
        description="Buying adds stock. Every paid bill takes out what its recipes use."
        actions={bought.length > 0 && <StockHeaderActions dayEnd={!!stock?.day_end_check} onCount={() => setOpen({ kind: 'count' })} onBuy={() => setOpen({ kind: 'buy' })} />}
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
          <StockToolbar tab={tab} search={search} onSearch={setSearch} lowOnly={lowOnly} lowCount={lowCount} hasIngredients={ingredients.length > 0} withoutRecipe={withoutRecipe} onToggleLow={() => setParam(lowOnly ? {} : { low: '1' })} onNew={() => setOpen({ kind: 'new' })} />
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

      <StockDrawers branch={branch} open={open} stock={stock} bought={bought} details={details} onClose={close} onSaved={saved} onChanged={() => void load()} onOpen={setOpen} />
    </div>
  );
}
