import { IngredientForm } from './IngredientForm';
import { IngredientDetails } from './IngredientDetails';
import { PurchaseForm } from './PurchaseForm';
import { CountForm } from './CountForm';
import { RecipeEditor } from './RecipeEditor';
import type { DishRecipe, Ingredient, StockData } from '../../services/stock';

/** Which side drawer is open on the Stock page. */
export type Open =
  | { kind: 'new' }
  | { kind: 'count' }
  | { kind: 'buy'; item?: string }
  | { kind: 'details'; item: string }
  | { kind: 'dish'; dish: DishRecipe }
  | { kind: 'made'; ingredient: Ingredient };

interface Props {
  branch: string;
  open: Open | null;
  stock: StockData | null;
  bought: Ingredient[];
  /** The ingredient shown when `open` is its details drawer. */
  details?: Ingredient;
  onClose: () => void;
  onSaved: () => void;
  onChanged: () => void;
  onOpen: (next: Open) => void;
}

/** Only the drawer for `open` is mounted; mounting opens it. */
export const StockDrawers: React.FC<Props> = ({ branch, open, stock, bought, details, onClose, onSaved, onChanged, onOpen }) => (
  <>
  {open?.kind === 'new' && (
    <IngredientForm branch={branch} onClose={onClose} onSaved={onSaved} />
  )}
  {open?.kind === 'count' && <CountForm branch={branch} ingredients={bought} onClose={onClose} onSaved={onSaved} />}
  {open?.kind === 'buy' && stock && <PurchaseForm branch={branch} stock={stock} initialItem={open.item} onClose={onClose} onSaved={onSaved} />}
  {details && (
    <IngredientDetails
      branch={branch}
      ingredient={details}
      onClose={onClose}
      onChanged={onChanged}
      onBuy={() => onOpen({ kind: 'buy', item: details.item })}
      onRecipe={() => onOpen({ kind: 'made', ingredient: details })}
    />
  )}
  {open?.kind === 'dish' && <RecipeEditor branch={branch} item={open.dish.item} name={open.dish.name} price={open.dish.price} onClose={onClose} onSaved={onSaved} />}
  {open?.kind === 'made' && <RecipeEditor branch={branch} item={open.ingredient.item} name={open.ingredient.name} madeUnit={open.ingredient.unit} onClose={onClose} onSaved={onSaved} />}
  </>
);
