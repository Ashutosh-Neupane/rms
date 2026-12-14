import { useMemo } from 'react';
import { Input, Select, SelectItem } from '@trevo/ui';
import type { IrdPeriods } from './irdApi';
import type { IrdPeriodValue } from './irdPeriod';

interface Props {
  periods: IrdPeriods;
  value: IrdPeriodValue;
  onChange: (value: IrdPeriodValue) => void;
  /** Hide the single-month choices (the VAT summary works on a whole year or a custom range). */
  allowMonth?: boolean;
}

export function IrdPeriodFilter({ periods, value, onChange, allowMonth = true }: Props) {
  const fy = useMemo(() => periods.fiscal_years.find((y) => y.start_year === value.fiscalYear), [periods, value.fiscalYear]);
  return (
    <div className="flex flex-wrap items-end gap-3 max-sm:flex-col max-sm:items-stretch">
      <label className="block w-36 max-sm:w-full">
        <span className="mb-1 block text-caption text-muted-foreground">Fiscal year (BS)</span>
        <Select
          size="sm"
          value={String(value.fiscalYear)}
          onValueChange={(v) => onChange({ ...value, fiscalYear: Number(v) })}
        >
          {periods.fiscal_years.map((y) => (
            <SelectItem key={y.start_year} value={String(y.start_year)}>
              {y.label}
            </SelectItem>
          ))}
        </Select>
      </label>
      <label className="block w-44 max-sm:w-full">
        <span className="mb-1 block text-caption text-muted-foreground">Month</span>
        <Select
          size="sm"
          value={String(value.month)}
          onValueChange={(v) => onChange({ ...value, month: v === 'all' || v === 'custom' ? v : Number(v) })}
        >
          <SelectItem value="all">Whole fiscal year</SelectItem>
          {allowMonth &&
            fy?.months.map((m) => (
              <SelectItem key={m.bs_month} value={String(m.bs_month)}>
                {m.name}
              </SelectItem>
            ))}
          <SelectItem value="custom">Custom date range</SelectItem>
        </Select>
      </label>
      {value.month === 'custom' && (
        <>
          <label className="block">
            <span className="mb-1 block text-caption text-muted-foreground">From (AD)</span>
            <Input
              type="date"
              size="sm"
              value={value.customFrom}
              onChange={(e) => onChange({ ...value, customFrom: e.target.value })}
            />
          </label>
          <label className="block">
            <span className="mb-1 block text-caption text-muted-foreground">To (AD)</span>
            <Input
              type="date"
              size="sm"
              value={value.customTo}
              onChange={(e) => onChange({ ...value, customTo: e.target.value })}
            />
          </label>
        </>
      )}
    </div>
  );
}
