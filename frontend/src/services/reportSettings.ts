import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import type { ConsumableItem, FixedExpenseItem, PercentageExpenseItem } from '../components/reportsettings/ReportSettingsParts';

type NumericValue = number | string;

interface FixedExpenseRecord {
  name?: string;
  expense?: string;
  amount?: NumericValue;
}

interface PercentageExpenseRecord {
  name?: string;
  expense?: string;
  percent?: NumericValue;
  percentage_type?: string;
}

interface ConsumableRecord {
  name?: string;
  material?: string;
  cost_per_unit?: NumericValue;
}

export interface ReportSettingsData {
  name?: string;
  branch?: string;
  modified?: string;
  creation?: string;
  extended_hours?: boolean;
  hours?: number;
  buying_price_list?: string;
  depreciation?: NumericValue;
  electricity_charges?: NumericValue;
  direct_fixed_expenses?: FixedExpenseRecord[];
  indirect_fixed_expenses?: FixedExpenseRecord[];
  percentage_expenses?: PercentageExpenseRecord[];
  employee_costs?: FixedExpenseRecord[];
  monthly_fixed_expenses?: FixedExpenseRecord[];
  consumables?: ConsumableRecord[];
}

interface ReportSettingsChildDoc {
  name?: string;
  doctype: string;
  expense?: string;
  amount?: number;
  percent?: number;
  percentage_type?: string;
  material?: string;
  cost_per_unit?: number;
}

interface ReportSettingsSaveDoc extends ReportSettingsData {
  doctype: 'Trevo Report Settings';
  direct_fixed_expenses: ReportSettingsChildDoc[];
  indirect_fixed_expenses: ReportSettingsChildDoc[];
  percentage_expenses: ReportSettingsChildDoc[];
  employee_costs: ReportSettingsChildDoc[];
  monthly_fixed_expenses: ReportSettingsChildDoc[];
  consumables: ReportSettingsChildDoc[];
}

/** Everything the settings page edits. */
export interface ReportForm {
  extendedHours: boolean;
  hoursOffset: number;
  buyingPriceList: string;
  depreciation: number;
  electricityCharges: number;
  directFixedExpenses: FixedExpenseItem[];
  indirectFixedExpenses: FixedExpenseItem[];
  percentageExpenses: PercentageExpenseItem[];
  employeeCosts: FixedExpenseItem[];
  monthlyFixedExpenses: FixedExpenseItem[];
  consumables: ConsumableItem[];
}

export const defaultReportForm = (): ReportForm => ({
  extendedHours: false,
  hoursOffset: 4,
  buyingPriceList: 'Standard Buying',
  depreciation: 5.0,
  electricityCharges: 1200.0,
  directFixedExpenses: [],
  indirectFixedExpenses: [],
  percentageExpenses: [],
  employeeCosts: [],
  monthlyFixedExpenses: [],
  consumables: [],
});

const parseNumber = (value: NumericValue | undefined): number => {
  const parsed = typeof value === 'number' ? value : Number.parseFloat(value ?? '');
  return Number.isFinite(parsed) ? parsed : 0;
};

/** Rows that came from the server keep their name; new rows get a prefixed temporary id (`df-0`, `pe-1`…). */
const fixedRows = (rows: FixedExpenseRecord[] | undefined, prefix: string): FixedExpenseItem[] =>
  (rows || []).map((item, idx) => ({ id: item.name || `${prefix}-${idx}`, expense: item.expense || '', amount: parseNumber(item.amount) }));

const formFromDoc = (settings: ReportSettingsData): ReportForm => ({
  extendedHours: settings.extended_hours || false,
  hoursOffset: settings.hours || 4,
  buyingPriceList: settings.buying_price_list || 'Standard Buying',
  depreciation: parseNumber(settings.depreciation) || 5.0,
  electricityCharges: parseNumber(settings.electricity_charges) || 1200.0,
  directFixedExpenses: fixedRows(settings.direct_fixed_expenses, 'df'),
  indirectFixedExpenses: fixedRows(settings.indirect_fixed_expenses, 'if'),
  percentageExpenses: (settings.percentage_expenses || []).map((item, idx) => ({
    id: item.name || `pe-${idx}`,
    expense: item.expense || '',
    percent: parseNumber(item.percent),
    percentage_type: item.percentage_type || 'Gross Sales',
  })),
  employeeCosts: fixedRows(settings.employee_costs, 'ec'),
  monthlyFixedExpenses: fixedRows(settings.monthly_fixed_expenses, 'mf'),
  consumables: (settings.consumables || []).map((item, idx) => ({
    id: item.name || `c-${idx}`,
    material: item.material || '',
    cost_per_unit: parseNumber(item.cost_per_unit),
  })),
});

/** The branch's saved settings and the form made from them (defaults if none are saved yet). */
export async function loadReportSettings(branch: string): Promise<{ doc: ReportSettingsData | null; form: ReportForm }> {
  const found = await call<FrappeResponse<ReportSettingsData[]>>('frappe.client.get_list', {
    doctype: 'Trevo Report Settings',
    filters: [['branch', '=', branch]],
    fields: ['name'],
    limit: 1,
  });
  const list = found.message || [];
  if (list.length === 0) return { doc: null, form: defaultReportForm() };
  const full = await call<FrappeResponse<ReportSettingsData>>('frappe.client.get', { doctype: 'Trevo Report Settings', name: list[0].name });
  return { doc: full.message, form: formFromDoc(full.message) };
}

const trimmed = (text: string | undefined) => (text || '').trim();

const savedComparable = (doc: ReportSettingsData) => ({
    extended_hours: doc.extended_hours ? 1 : 0,
    hours: doc.hours || 4,
    buying_price_list: doc.buying_price_list || 'Standard Buying',
    depreciation: parseNumber(doc.depreciation),
    electricity_charges: parseNumber(doc.electricity_charges),
    fixed: [doc.direct_fixed_expenses, doc.indirect_fixed_expenses, doc.employee_costs, doc.monthly_fixed_expenses].map((rows) =>
      (rows || []).map((item): [string, number] => [trimmed(item.expense), parseNumber(item.amount)]),
    ),
    percentage: (doc.percentage_expenses || []).map((item): [string, number, string] => [trimmed(item.expense), parseNumber(item.percent), item.percentage_type || 'Gross Sales']),
    consumables: (doc.consumables || []).map((item): [string, number] => [trimmed(item.material), parseNumber(item.cost_per_unit)]),
});

const formComparable = (form: ReportForm) => ({
    extended_hours: form.extendedHours ? 1 : 0,
    hours: form.hoursOffset,
    buying_price_list: form.buyingPriceList,
    depreciation: parseNumber(form.depreciation),
    electricity_charges: parseNumber(form.electricityCharges),
    fixed: [form.directFixedExpenses, form.indirectFixedExpenses, form.employeeCosts, form.monthlyFixedExpenses].map((rows) =>
      rows.map((item): [string, number] => [trimmed(item.expense), parseNumber(item.amount)]),
    ),
    percentage: form.percentageExpenses.map((item): [string, number, string] => [trimmed(item.expense), parseNumber(item.percent), item.percentage_type || 'Gross Sales']),
    consumables: form.consumables.map((item): [string, number] => [trimmed(item.material), parseNumber(item.cost_per_unit)]),
});

/** True when the form differs from what is saved. A branch with nothing saved yet always counts as changed. */
export function reportFormChanged(doc: ReportSettingsData | null, form: ReportForm): boolean {
  if (!doc) return true;
  return JSON.stringify(savedComparable(doc)) !== JSON.stringify(formComparable(form));
}

/** A row added in the page has a temporary id with this prefix; the server must name it itself. */
const childName = (id: string, prefix: string) => (id.startsWith(`${prefix}-`) ? undefined : id);

const fixedChildren = (rows: FixedExpenseItem[], prefix: string): ReportSettingsChildDoc[] =>
  rows.map((item) => ({ name: childName(item.id, prefix), doctype: 'Trevo Fixed Expenses', expense: item.expense, amount: item.amount }));

export async function saveReportSettings(branch: string, doc: ReportSettingsData | null, form: ReportForm): Promise<void> {
  const docToSave: ReportSettingsSaveDoc = {
    // Spread the originally-fetched doc first so standard Frappe metadata
    // (owner, creation, modified, docstatus, idx, etc.) round-trips correctly —
    // frappe.client.save's set-once/optimistic-lock checks reject a payload
    // missing any of these, and whitelisting them one at a time chases each
    // check in turn instead of fixing the actual problem.
    ...(doc || {}),
    doctype: 'Trevo Report Settings',
    branch,
    extended_hours: form.extendedHours,
    hours: form.hoursOffset,
    buying_price_list: form.buyingPriceList,
    depreciation: form.depreciation,
    electricity_charges: form.electricityCharges,
    direct_fixed_expenses: fixedChildren(form.directFixedExpenses, 'df'),
    indirect_fixed_expenses: fixedChildren(form.indirectFixedExpenses, 'if'),
    percentage_expenses: form.percentageExpenses.map((item) => ({
      name: childName(item.id, 'pe'),
      doctype: 'Trevo Variable Expenses',
      expense: item.expense,
      percent: item.percent,
      percentage_type: item.percentage_type,
    })),
    employee_costs: fixedChildren(form.employeeCosts, 'ec'),
    monthly_fixed_expenses: fixedChildren(form.monthlyFixedExpenses, 'mf'),
    consumables: form.consumables.map((item) => ({
      name: childName(item.id, 'c'),
      doctype: 'Trevo Materials',
      material: item.material,
      cost_per_unit: item.cost_per_unit,
    })),
  };

  if (doc) {
    docToSave.name = doc.name;
    docToSave.modified = doc.modified;
    docToSave.creation = doc.creation;
    await call('frappe.client.save', { doc: docToSave });
  } else {
    await call('frappe.client.insert', { doc: docToSave });
  }
}
