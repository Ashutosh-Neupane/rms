import type { Ingredient } from '../../services/stock';

interface CostLine {
  item: string;
  qty: string;
}

/** Cost of a recipe from its lines. `price` is the dish's selling price (0 for something made in the kitchen). */
export function recipeCost(lines: CostLine[], byItem: Map<string, Ingredient>, makes: string, price?: number) {
  const filled = lines.filter((l) => l.item);
  const batchCost = filled.reduce((sum, l) => sum + (byItem.get(l.item)?.cost ?? 0) * (Number(l.qty) || 0), 0);
  const portions = Number(makes) || 0;
  const unitCost = portions > 0 ? batchCost / portions : 0;
  return {
    filled,
    incomplete: filled.some((l) => !(Number(l.qty) > 0)),
    unknownCost: filled.some((l) => !byItem.get(l.item)?.cost),
    batchCost,
    portions,
    unitCost,
    percent: price ? (unitCost / price) * 100 : 0,
    isEmpty: filled.length === 0,
  };
}
