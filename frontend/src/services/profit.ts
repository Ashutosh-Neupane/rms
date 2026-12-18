import { call } from '@trevo/core';

const API = 'trevo.trevo.api.trevo_pnl';

interface DayCost {
  name: string;
  expense_date: string;
  branch: string | null;
  title: string;
  kind: CostKind | null;
  amount: number;
  /** The ERPNext Journal Entry that puts this cost in the books. */
  journal_entry: string | null;
}

export const COST_KINDS = ['Salary', 'Rent', 'Electricity, gas, water', 'Other'] as const;
export type CostKind = (typeof COST_KINDS)[number];

export interface Profit {
  bills: number;
  sales: number;
  sales_with_vat: number;
  food_used: number;
  food_wasted: number;
  /** Stock counts: negative when the shelf held less than the books said (a loss). */
  food_counted?: number;
  /** What guests paid with loyalty points: a cost to the restaurant. */
  points_used?: number;
  /** Ingredients used in recipes that have no price (food cost is booked as zero). */
  no_price?: string[];
  food_known: boolean;
  /** True while ingredient prices are the sample restaurant's examples. */
  sample_prices: boolean;
  costs: number;
  expenses: DayCost[];
  profit: number;
}

const get = async <T>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.get(`${API}.${method}`, args)) as { message: T }).message;
const post = async <T>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.post(`${API}.${method}`, args)) as { message: T }).message;

export const profitService = {
  profit: (branch: string, start_date: string, end_date: string) => get<Profit>('get_profit', { branch, start_date, end_date }),
  addCost: (branch: string, values: { title: string; kind: CostKind; amount: number; expense_date: string }) => post<string>('add_expense', { branch, ...values }),
  removeCost: (name: string) => post<void>('remove_expense', { name }),
};
