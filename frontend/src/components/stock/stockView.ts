import type { DishRecipe, Ingredient, StockData } from '../../services/stock';

/** What the Stock page shows for the current search and "running low" filter. */
export function stockView(stock: StockData | null, dishes: DishRecipe[] | null, search: string, lowOnly: boolean) {
  const needle = search.trim().toLowerCase();
  const matches = (name: string) => name.toLowerCase().includes(needle);
  const ingredients: Ingredient[] = stock?.ingredients ?? [];
  const allDishes = dishes ?? [];
  return {
    ingredients,
    bought: ingredients.filter((i) => !i.made),
    lowCount: ingredients.filter((i) => i.low).length,
    shownIngredients: ingredients.filter((i) => matches(i.name) && (!lowOnly || i.low)),
    shownDishes: allDishes.filter((d) => matches(d.name)),
    withoutRecipe: allDishes.filter((d) => !d.ingredients).length,
  };
}
