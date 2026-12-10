import { call } from '@trevo/core';

const API = 'trevo.trevo.report_api.ird';

export type IrdReportKey = 'sales' | 'sales_return' | 'cancellation' | 'materialized' | 'vat_summary';

export interface IrdCompany {
  name: string | null;
  company_name: string | null;
  pan: string | null;
  pan_missing: boolean;
}

export interface IrdPeriod {
  from_date: string;
  to_date: string;
  from_bs: string;
  to_bs: string;
  fiscal_year: string;
}

export interface IrdMonth {
  bs_year: number;
  bs_month: number;
  name: string;
  label: string;
  from_date: string;
  to_date: string;
}

export interface IrdFiscalYear {
  start_year: number;
  label: string;
  from_date: string;
  to_date: string;
  months: IrdMonth[];
}

export interface IrdPeriods {
  today: string;
  today_bs: string;
  current: { fiscal_year: number; bs_year: number; bs_month: number };
  fiscal_years: IrdFiscalYear[];
  company: IrdCompany;
}

export interface IrdResponse<Row, Totals> {
  report: IrdReportKey;
  company: IrdCompany;
  period: IrdPeriod;
  rows: Row[];
  totals: Totals;
}

export interface BillRow {
  doctype: string;
  invoice: string;
  date: string;
  date_bs: string;
  customer_name: string;
  pan: string;
  total_sales: number;
  exempt: number;
  taxable: number;
  vat: number;
  branch: string | null;
  return_against?: string | null;
  reason?: string;
  cancelled_by?: string;
  cancelled_on?: string;
  printed?: boolean;
}
export interface BillTotals {
  total_sales: number;
  exempt: number;
  taxable: number;
  vat: number;
  bills: number;
  printed?: number;
}

export interface MaterializedRow {
  fiscal_year: string;
  bill_no: string;
  customer_name: string;
  pan: string;
  date: string;
  date_bs: string;
  amount: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
  sync_with_ird: string;
  is_printed: string;
  is_active: string;
  printed_time: string;
  entered_by: string;
  printed_by: string;
  is_realtime: string;
}
export interface MaterializedTotals {
  bills: number;
  active: number;
  amount: number;
  discount: number;
  taxable: number;
  tax: number;
  total: number;
}

export interface VatRow {
  month: string;
  bills: number;
  total_sales: number;
  exempt: number;
  taxable: number;
  vat: number;
  return_bills: number;
  return_taxable: number;
  return_vat: number;
  net_taxable: number;
  net_vat: number;
}
export type VatTotals = Omit<VatRow, 'month'>;

export interface IrdQuery {
  from_date: string;
  to_date: string;
  branch?: string;
}

export async function fetchPeriods(): Promise<IrdPeriods> {
  const res = await call.get<{ message: IrdPeriods }>(`${API}.get_fiscal_periods`);
  return res.message;
}

export async function fetchReport<T>(method: string, query: IrdQuery): Promise<T> {
  const res = await call.get<{ message: T }>(`${API}.${method}`, { ...query });
  return res.message;
}

/** URL of the IRD-layout Excel file; the browser sends the session cookie. */
export function excelUrl(report: IrdReportKey, query: IrdQuery): string {
  const params = new URLSearchParams({ report, from_date: query.from_date, to_date: query.to_date });
  if (query.branch) params.set('branch', query.branch);
  return `/api/method/${API}.download_ird_excel?${params.toString()}`;
}
