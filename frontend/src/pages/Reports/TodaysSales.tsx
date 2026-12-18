import { useCallback, useEffect, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { Receipt, ReceiptText, Wallet, Percent, Sigma, Equal, BadgePercent } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { toApiDate } from '../../lib/reportDate';
import { ReportBarItem } from '../../components/reports/ReportBar';
import { DatePicker } from '../../components/setup/DatePicker';
import { EmptyState } from '@trevo/ui';
import { ReportError, ReportLoading, ReportStat } from '../../components/reports/ReportStates';

interface TodaySalesData {
  branch: string | null;
  query_date: string;
  day_of_week: string;
  total_invoices: number;
  item_total: number;
  total_taxes_and_charges: number;
  grand_total: number;
  round_off: number;
  discounts: number;
  cash_discounts: number;
  /** Pay-later balance still owed by guests (not a discount). */
  on_account?: number;
  /** Loyalty points the guests paid with. */
  points_used?: number;
  last_updated_at: string;
}

const REFRESH_INTERVAL_MS = 15000;

const TodayStats: React.FC<{ data: TodaySalesData; isToday: boolean }> = ({ data, isToday }) => (
  <div className="space-y-4">
    {data.total_invoices === 0 && data.grand_total === 0 && (
      <EmptyState
        className="enter-fade py-8"
        icon={<ReceiptText />}
        title={isToday ? 'No bills yet today' : 'No bills on this day'}
        text={isToday ? 'Paid bills show up here as soon as the first one is settled. This page refreshes by itself.' : 'Pick another date to see a busier day.'}
      />
    )}
    <div className="enter-list grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-3 gap-3 sm:gap-4">
      <ReportStat label="Total Invoices" value={data.total_invoices} icon={<Receipt className="w-4 h-4" />} />
      <ReportStat
        label="Item Total"
        value={formatCurrency(data.item_total)}
        icon={<Wallet className="w-4 h-4" />}
      />
      <ReportStat
        label="Total Taxes & Charges"
        value={formatCurrency(data.total_taxes_and_charges)}
        icon={<Percent className="w-4 h-4" />}
      />
      <ReportStat
        label="Grand Total"
        value={formatCurrency(data.grand_total)}
        icon={<Sigma className="w-4 h-4" />}
        className="border-primary-200"
      />
      <ReportStat
        label="Round Off"
        value={formatCurrency(data.round_off)}
        icon={<Equal className="w-4 h-4" />}
      />
      <ReportStat
        label="Discounts"
        value={formatCurrency(data.discounts)}
        icon={<BadgePercent className="w-4 h-4" />}
      />
      <ReportStat
        label="Short / extra cash"
        value={formatCurrency(data.cash_discounts)}
        icon={<BadgePercent className="w-4 h-4" />}
        delta={
          data.cash_discounts !== 0
            ? { value: data.cash_discounts < 0 ? 'given away' : 'owed to house', direction: data.cash_discounts < 0 ? 'down' : 'up' }
            : undefined
        }
      />
      <ReportStat
        label="On account (pay later)"
        value={formatCurrency(data.on_account ?? 0)}
        icon={<Wallet className="w-4 h-4" />}
      />
      {Boolean(data.points_used) && (
        <ReportStat
          label="Paid with points"
          value={formatCurrency(data.points_used ?? 0)}
          icon={<BadgePercent className="w-4 h-4" />}
        />
      )}
    </div>
  </div>
);

const TodayHeader: React.FC<{ data: TodaySalesData | null; date: string; onDate: (date: string) => void; showAllBranches: boolean }> = ({ data, date, onDate, showAllBranches }) => (
  <div className="flex flex-wrap items-start justify-between gap-3">
    <div className="min-w-0">
      <h1 className="text-title text-foreground">Today's Sales</h1>
      <p className="mt-1 text-body text-muted-foreground">
        {data ? `${data.day_of_week}, ${data.query_date}` : 'Live sales snapshot'}
        {showAllBranches ? ' · All Branches' : ''}
      </p>
    </div>
    <ReportBarItem className="flex items-center gap-3">
      <DatePicker
        id="todays-sales-date"
        value={date}
        maxDate={toApiDate(new Date())}
        onChange={(_id, val) => onDate(val)}
        className="w-36"
      />
      {data && (
        <span className="text-sm text-muted-foreground">
          Updated {new Date(data.last_updated_at).toLocaleTimeString()}
        </span>
      )}
    </ReportBarItem>
  </div>
);

export function TodaysSales() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [date, setDate] = useState<string>(() => toApiDate(new Date()));
  const [data, setData] = useState<TodaySalesData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: TodaySalesData }>('trevo.trevo.report_api.sales.get_today_sales', {
        branch,
        date,
      });
      setData(res.message ?? (res as unknown as TodaySalesData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, date]);

  useEffect(() => {
    setIsLoading(true);
    fetchData();
  }, [fetchData]);

  useEffect(() => {
    const isToday = date === toApiDate(new Date());
    if (!isToday) return;
    const interval = setInterval(fetchData, REFRESH_INTERVAL_MS);
    return () => clearInterval(interval);
  }, [date, fetchData]);

  return (
    <div className="space-y-6">
      <TodayHeader data={data} date={date} onDate={setDate} showAllBranches={isMultiBranch && activeBranchId === 'all'} />

      {error && <ReportError message={error} />}

      {isLoading && !data && <ReportLoading cards={7} chart={false} />}
      {data && <TodayStats data={data} isToday={date === toApiDate(new Date())} />}
    </div>
  );
}
