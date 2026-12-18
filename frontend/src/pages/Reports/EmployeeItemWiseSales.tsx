import { useCallback, useEffect, useState } from 'react';
import { call, formatCurrency } from '@trevo/core';
import { Button, Input, DataTable, type DataTableColumn } from '@trevo/ui';
import { Package, Wallet, Search, UserSearch } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';
import { ReportError, ReportLoading, ReportPrompt, ReportStat } from '../../components/reports/ReportStates';

interface EmployeeSuggestion {
  name: string;
  full_name: string;
}

interface ItemRow {
  item_code: string;
  item_name: string;
  item_group: string | null;
  qty: number;
  amount: number;
}

interface EmployeeItemWiseSalesData {
  employee_name: string;
  items: ItemRow[];
  summary: { total_qty: number; total_amount: number };
}

const columns: DataTableColumn<ItemRow>[] = [
  { key: 'item_name', header: 'Item' },
  { key: 'item_group', header: 'Group', render: (r) => r.item_group || '—' },
  { key: 'qty', header: 'Qty', align: 'right' },
  { key: 'amount', header: 'Amount', render: (r) => formatCurrency(r.amount), align: 'right' },
];

export function EmployeeItemWiseSales() {
  const { activeBranchId } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [query, setQuery] = useState('');
  const [suggestions, setSuggestions] = useState<EmployeeSuggestion[]>([]);
  const [selectedEmployee, setSelectedEmployee] = useState<string | null>(null);
  const [data, setData] = useState<EmployeeItemWiseSalesData | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (query.length < 2) {
      setSuggestions([]);
      return;
    }
    const timeout = setTimeout(async () => {
      try {
        const res = await call<{ message: EmployeeSuggestion[] }>('trevo.trevo.report_api.employees.search_employees', {
          query,
        });
        setSuggestions(res.message ?? (res as unknown as EmployeeSuggestion[]) ?? []);
      } catch {
        setSuggestions([]);
      }
    }, 250);
    return () => clearTimeout(timeout);
  }, [query]);

  const fetchData = useCallback(async () => {
    if (!selectedEmployee) return;
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: EmployeeItemWiseSalesData }>(
        'trevo.trevo.report_api.employees.get_employee_item_wise_sales',
        { employee: selectedEmployee, branch, start_date: toApiDate(range.from), end_date: toApiDate(range.to) },
      );
      setData(res.message ?? (res as unknown as EmployeeItemWiseSalesData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [selectedEmployee, activeBranchId, range]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Employee Item Wise Sales</h1>
          <p className="mt-1 text-body text-muted-foreground">Item breakdown per employee</p>
        </div>
        <DateRangeFilter value={range} onChange={setRange} />
      </div>

      <div className="relative max-w-sm">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="text"
            placeholder="Search employee by name..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedEmployee(null);
              setData(null);
            }}
            className="pl-9"
          />
        {suggestions.length > 0 && !selectedEmployee && (
          <div className="absolute z-10 mt-1 w-full enter-fade overflow-hidden rounded-xl border border-border bg-popover shadow-lg max-h-60 overflow-y-auto">
            {suggestions.map((s) => (
              <Button
                type="button"
                variant="plain"
                size="auto"
                key={s.name}
                onClick={() => {
                  setSelectedEmployee(s.name);
                  setQuery(s.full_name);
                  setSuggestions([]);
                }}
                className="min-h-11 w-full justify-start rounded-none px-3 py-2 text-sm hover:bg-primary-50 focus-visible:bg-primary-50"
              >
                {s.full_name}
              </Button>
            ))}
          </div>
        )}
      </div>

      {error && <ReportError message={error} />}

      {!selectedEmployee && !error && (
        <ReportPrompt icon={<UserSearch />} title="Pick an employee" text="Search and select an employee to view their item breakdown." />
      )}

      {isLoading && <ReportLoading />}

      {data && !isLoading && (
        <>
          <div className="enter-list grid grid-cols-2 sm:grid-cols-2 gap-3 sm:gap-4">
            <ReportStat label="Total Qty" value={data.summary.total_qty} icon={<Package className="w-4 h-4" />} />
            <ReportStat
              label="Total Amount"
              value={formatCurrency(data.summary.total_amount)}
              icon={<Wallet className="w-4 h-4" />}
            />
          </div>
          <DataTable phoneSummaryKey="amount" phoneKeys={['qty']} exportFileName="employee-item-wise-sales" columns={columns} rows={data.items} isLoading={isLoading} />
        </>
      )}
    </div>
  );
}
