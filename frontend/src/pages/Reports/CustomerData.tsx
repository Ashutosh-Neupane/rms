import { useCallback, useEffect, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { Button, Input, DataTable, type DataTableColumn } from '@trevo/ui';
import { Receipt, Wallet, TrendingUp, Search, UserSearch } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';
import { ReportError, ReportLoading, ReportPrompt, ReportStat } from '../../components/reports/ReportStates';

interface CustomerSuggestion {
  name: string;
  customer_name: string;
  mobile_no: string | null;
}

interface InvoiceRow {
  date: string;
  invoice: string;
  amount: number;
}

interface CustomerDataResult {
  invoices: InvoiceRow[];
  summary: {
    customer_name: string;
    mobile_number: string | null;
    visit_count: number;
    total_spend: number;
    avg_spend: number;
    last_purchase_date: string | null;
  };
}

const columns: DataTableColumn<InvoiceRow>[] = [
  { key: 'date', header: 'Date' },
  { key: 'invoice', header: 'Invoice' },
  { key: 'amount', header: 'Amount', render: (r) => formatCurrency(r.amount), align: 'right' },
];

export function CustomerData() {
  const { activeBranchId } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<CustomerSuggestion[]>([]);
  const [selectedCustomer, setSelectedCustomer] = useState<string | null>(null);
  const [data, setData] = useState<CustomerDataResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await call<{ message: CustomerSuggestion[] }>('trevo.trevo.report_api.customers.search_customers', {
          query,
        });
        setSuggestions(res.message ?? (res as unknown as CustomerSuggestion[]) ?? []);
      } catch {
        setSuggestions([]);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [query]);

  const fetchData = useCallback(async () => {
    if (!selectedCustomer) return;
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: CustomerDataResult }>('trevo.trevo.report_api.customers.get_customer_data', {
        customer: selectedCustomer,
        branch,
        start_date: toApiDate(range.from),
        end_date: toApiDate(range.to),
      });
      setData(res.message ?? (res as unknown as CustomerDataResult));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedCustomer, activeBranchId, range]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Customer Data</h1>
          <p className="mt-1 text-body text-muted-foreground">Per-customer purchase history</p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search customer by name..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedCustomer(null);
              setData(null);
            }}
            className="pl-9"
          />
        {suggestions.length > 0 && !selectedCustomer && (
          <div className="absolute z-10 mt-1 w-full enter-fade overflow-hidden rounded-xl border border-border bg-popover shadow-lg max-h-60 overflow-y-auto">
            {suggestions.map((s) => (
              <Button
                type="button"
                variant="plain"
                size="auto"
                key={s.name}
                onClick={() => {
                  setSelectedCustomer(s.customer_name);
                  setQuery(s.customer_name);
                  setSuggestions([]);
                }}
                className="min-h-11 w-full justify-between rounded-none px-3 py-2 text-sm hover:bg-primary-50 focus-visible:bg-primary-50"
              >
                <span>{s.customer_name}</span>
                {s.mobile_no && <span className="text-sm text-muted-foreground">{s.mobile_no}</span>}
              </Button>
            ))}
          </div>
        )}
      </div>

      {error && <ReportError message={error} />}

      {!selectedCustomer && !error && (
        <ReportPrompt icon={<UserSearch />} title="Pick a customer" text="Search and select a customer to view their history." />
      )}

      {isLoading && <ReportLoading />}

      {data && !isLoading && (
        <>
          <div className="enter-list grid grid-cols-2 sm:grid-cols-3 gap-3 sm:gap-4">
            <ReportStat label="Visits" value={data.summary.visit_count} icon={<Receipt className="w-4 h-4" />} />
            <ReportStat
              label="Total Spend"
              value={formatCurrency(data.summary.total_spend)}
              icon={<Wallet className="w-4 h-4" />}
            />
            <ReportStat
              label="Avg Spend / Visit"
              value={formatCurrency(data.summary.avg_spend)}
              icon={<TrendingUp className="w-4 h-4" />}
            />
          </div>
          <DataTable phoneSummaryKey="amount" exportFileName="customer-data" columns={columns} rows={data.invoices} isLoading={isLoading} />
        </>
      )}
    </div>
  );
}
