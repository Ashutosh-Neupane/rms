import { Plus, Search } from 'lucide-react';
import { Button, Input } from '@trevo/ui';

interface Props {
  tab: string;
  search: string;
  onSearch: (value: string) => void;
  lowOnly: boolean;
  lowCount: number;
  hasIngredients: boolean;
  withoutRecipe: number;
  onToggleLow: () => void;
  onNew: () => void;
}

/** Search box plus the filters and buttons that belong to the Ingredients or Recipes tab. */
export const StockToolbar: React.FC<Props> = ({ tab, search, onSearch, lowOnly, lowCount, hasIngredients, withoutRecipe, onToggleLow, onNew }) => (
  <div className="mt-4 flex flex-wrap items-center gap-2">
    <div className="relative min-w-48 flex-1 sm:max-w-xs">
      <Search aria-hidden="true" className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <Input value={search} aria-label="Search" placeholder="Search" className="ps-9" onChange={(e) => onSearch(e.target.value)} />
    </div>
    {tab === 'ingredients' && (lowCount > 0 || lowOnly) && (
      <Button variant={lowOnly ? 'default' : 'outline'} aria-pressed={lowOnly} onClick={onToggleLow}>Running low ({lowCount})</Button>
    )}
    {tab === 'ingredients' && hasIngredients && (
      <Button variant="outline" className="gap-1.5 sm:ms-auto" onClick={onNew}><Plus className="h-4 w-4" /> New ingredient</Button>
    )}
    {tab === 'recipes' && withoutRecipe > 0 && <p className="text-sm text-gray-500">{withoutRecipe} without a recipe</p>}
  </div>
);
