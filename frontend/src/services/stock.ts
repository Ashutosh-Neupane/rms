import { call } from '@trevo/core';

const API = 'trevo.trevo.api.trevo_stock';

export type StockUnit = 'kg' | 'litre' | 'piece';

/** Amounts and costs are per stock unit: gram, millilitre or piece. */
export interface Ingredient {
  item: string;
  name: string;
  unit: StockUnit;
  made: boolean;
  qty: number | null;
  cost: number | null;
  low_level: number;
  low: boolean;
  used_in: number;
  has_recipe: boolean;
}

export interface StockData {
  day_end_check: boolean;
  counted_today: boolean;
  ingredients: Ingredient[];
  suppliers: string[];
  vat_rate: number | null;
  pending_bills: number;
  /** Ingredients that recipes use but that have no price: their food cost counts as zero. */
  no_price?: string[];
  /** True while the sample restaurant's example ingredient prices are still in use. */
  sample_prices: boolean;
}

export interface DishRecipe {
  item: string;
  name: string;
  price: number;
  course: string | null;
  variant_of: string | null;
  image: string | null;
  ingredients: number;
  cost: number | null;
}

export interface Recipe {
  makes: number;
  lines: { item: string; qty: number }[];
}

export interface Movement {
  voucher: string;
  when: string;
  reason: string;
  qty: number;
  left: number;
  note: string | null;
  can_undo: boolean;
}

export interface UsageRow {
  item: string;
  name: string;
  unit: StockUnit;
  start: number;
  bought: number;
  sold: number;
  wasted: number;
  counted: number;
  end: number;
  sold_value: number;
  wasted_value: number;
  counted_value: number;
}

export interface WastageItem {
  item: string;
  name: string;
  unit: StockUnit;
  left: number;
  left_value: number;
  used: number;
  used_value: number;
  wasted: number;
  staff: number;
  other: number;
  missing: number;
  loss_value: number;
  loss_pct: number;
}

export interface WastageLog {
  when: string;
  name: string;
  unit: StockUnit;
  reason: string;
  qty: number;
  value: number;
  note: string | null;
  by: string;
}

export interface CountRow {
  when: string;
  name: string;
  unit: StockUnit;
  expected: number;
  counted: number;
  diff: number;
  value: number;
  by: string;
}

export interface Wastage {
  empty: boolean;
  stock_value: number;
  used_value: number;
  lost_value: number;
  lost_pct: number;
  reasons: { reason: string; value: number; times: number }[];
  days: { date: string; value: number }[];
  items: WastageItem[];
  log: WastageLog[];
  counts: CountRow[];
}

export const SMALL_UNIT: Record<StockUnit, string> = { kg: 'g', litre: 'ml', piece: 'pcs' };
export const UNIT_SIZE: Record<StockUnit, number> = { kg: 1000, litre: 1000, piece: 1 };
export const BIG_UNIT: Record<StockUnit, string> = { kg: 'kg', litre: 'litre', piece: 'piece' };

/** 1500 g reads "1.5 kg", 20 g reads "20 g". */
export function formatQty(qty: number, unit: StockUnit): string {
  const big = unit !== 'piece' && Math.abs(qty) >= 1000;
  const value = (big ? qty / 1000 : qty).toLocaleString('en-IN', { maximumFractionDigits: 2 });
  return `${value} ${big ? (unit === 'kg' ? 'kg' : 'L') : SMALL_UNIT[unit]}`;
}

const get = async <T>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.get(`${API}.${method}`, args)) as { message: T }).message;
const post = async <T>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.post(`${API}.${method}`, args)) as { message: T }).message;

export const stockService = {
  stock: (branch: string) => get<StockData>('get_stock', { branch }),
  recipes: (branch: string) => get<DishRecipe[]>('get_recipes', { branch }),
  recipe: (item: string) => get<Recipe>('get_recipe', { item }),
  movements: (branch: string, item: string) => get<Movement[]>('get_movements', { branch, item }),
  wastage: (branch: string, start_date: string, end_date: string) => get<Wastage>('get_wastage', { branch, start_date, end_date }),
  dayEndCheck: () => get<boolean>('get_day_end_check', {}),
  setDayEndCheck: (on: boolean) => post<boolean>('set_day_end_check', { on: on ? 1 : 0 }),
  usage: (branch: string, start_date: string, end_date: string) => get<UsageRow[]>('get_usage', { branch, start_date, end_date }),
  saveRecipe: (branch: string, item: string, makes: number, lines: Recipe['lines']) =>
    post<Recipe>('save_recipe', { branch, item, makes, lines: JSON.stringify(lines) }),
  saveIngredient: (
    branch: string,
    values: { name: string; unit: StockUnit; item?: string; made?: number; low_level?: number; opening_qty?: number; cost?: number },
  ) => post<string>('save_ingredient', { branch, ...values }),
  removeIngredient: (item: string) => post<void>('remove_ingredient', { item }),
  purchase: (
    branch: string,
    values: { supplier: string; bill_no: string; paid: number; with_vat: number; lines: { item: string; qty: number; price: number }[] },
  ) => post<string>('add_purchase', { branch, ...values, lines: JSON.stringify(values.lines) }),
  removeStock: (branch: string, item: string, qty: number, reason: string, note: string) =>
    post<string>('remove_stock', { branch, item, qty, reason, note }),
  count: (branch: string, counts: { item: string; qty: number }[]) =>
    post<{ changed: number }>('count_stock', { branch, counts: JSON.stringify(counts) }),
  undo: (branch: string, voucher: string) => post<void>('undo_movement', { branch, voucher }),
  retryBills: (branch: string) => post<{ failed: number }>('retry_now', { branch }),
};
