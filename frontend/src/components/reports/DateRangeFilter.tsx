import { TrevoDateRangePicker, type DateRangeValue } from '../setup/DatePicker';
import { ReportBarItem } from './ReportBar';

export type { DateRangeValue };

export interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (range: DateRangeValue) => void;
  className?: string;
}

/** The date range picker; it lives in the sticky report bar so it stays visible while scrolling. */
export function DateRangeFilter({ value, onChange, className }: DateRangeFilterProps) {
  return (
    <ReportBarItem className="min-w-0 flex-1 sm:flex-none max-sm:[&>div>button]:min-h-11 max-sm:[&>div>button]:px-2.5">
      <TrevoDateRangePicker value={value} onChange={onChange} className={className} />
    </ReportBarItem>
  );
}
