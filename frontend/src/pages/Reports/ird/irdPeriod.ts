import type { IrdPeriods } from './irdApi';

export interface IrdPeriodValue {
  fiscalYear: number;
  /** BS month number (1-12), 'all' for the whole fiscal year, or 'custom'. */
  month: number | 'all' | 'custom';
  customFrom: string;
  customTo: string;
}

export function defaultPeriod(periods: IrdPeriods, wholeYear: boolean): IrdPeriodValue {
  return {
    fiscalYear: periods.current.fiscal_year,
    month: wholeYear ? 'all' : periods.current.bs_month,
    customFrom: periods.today,
    customTo: periods.today,
  };
}

/** AD date range for the selected period, or null while a custom range is incomplete. */
export function resolveRange(periods: IrdPeriods, value: IrdPeriodValue): { from: string; to: string } | null {
  const fy = periods.fiscal_years.find((y) => y.start_year === value.fiscalYear);
  if (!fy) return null;
  if (value.month === 'all') return { from: fy.from_date, to: fy.to_date };
  if (value.month === 'custom') {
    if (!value.customFrom || !value.customTo || value.customFrom > value.customTo) return null;
    return { from: value.customFrom, to: value.customTo };
  }
  const m = fy.months.find((x) => x.bs_month === value.month);
  return m ? { from: m.from_date, to: m.to_date } : null;
}
