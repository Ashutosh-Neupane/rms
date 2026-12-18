import { useCallback, useEffect, useState } from 'react';
import { call } from '@trevo/core';
import { Button, DataTable, type DataTableColumn } from '@trevo/ui';
import { Users } from 'lucide-react';
import { useBranchContext } from '../../context/BranchContext';
import { DateRangeFilter, type DateRangeValue } from '../../components/reports/DateRangeFilter';
import { toApiDate } from '../../lib/reportDate';
import { startOfMonth, endOfDay } from 'date-fns';
import { ReportError, ReportStat } from '../../components/reports/ReportStates';

interface CustomerRow {
  customer_id: string;
  customer_name: string;
  mobile_number: string | null;
  visit_count: number;
  first_visit: string;
  last_visit: string;
}

interface DaywiseCustomerDetailsData {
  customers: CustomerRow[];
  total_count: number;
}

const columns: DataTableColumn<CustomerRow>[] = [
  { key: 'customer_name', header: 'Name' },
  { key: 'mobile_number', header: 'Mobile', render: (r) => r.mobile_number || '—' },
  { key: 'visit_count', header: 'Visits', align: 'right' },
  { key: 'first_visit', header: 'First Visit' },
  { key: 'last_visit', header: 'Last Visit' },
];

export function DaywiseCustomerDetails() {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [range, setRange] = useState<DateRangeValue>(() => ({
    from: startOfMonth(new Date()),
    to: endOfDay(new Date()),
  }));
  const [data, setData] = useState<DaywiseCustomerDetailsData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    setIsLoading(true);
    try {
      setError(null);
      const branch = activeBranchId === 'all' ? undefined : activeBranchId;
      const res = await call<{ message: DaywiseCustomerDetailsData }>(
        'trevo.trevo.report_api.customers.get_daywise_customer_details',
        { branch, start_date: toApiDate(range.from), end_date: toApiDate(range.to) },
      );
      setData(res.message ?? (res as unknown as DaywiseCustomerDetailsData));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load report data.');
    } finally {
      setIsLoading(false);
    }
  }, [activeBranchId, range]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const exportCsv = () => {
    if (!data) return;
    const header = 'Customer Name,Mobile,Visits,First Visit,Last Visit\n';
    const body = data.customers
      .map((c) => `"${c.customer_name}",${c.mobile_number ?? ''},${c.visit_count},${c.first_visit},${c.last_visit}`)
      .join('\n');
    const blob = new Blob([header + body], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `customers-${toApiDate(range.from)}-to-${toApiDate(range.to)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">Daywise Customer Details</h1>
          <p className="mt-1 text-body text-muted-foreground">
            Customer contact list {isMultiBranch && activeBranchId === 'all' ? '· All Branches' : ''}
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={exportCsv}
            disabled={!data || data.customers.length === 0}
          >
            Export CSV
          </Button>
          <DateRangeFilter value={range} onChange={setRange} />
        </div>
      </div>

      {error && <ReportError message={error} />}

      {data && <ReportStat label="Unique Customers" value={data.total_count} icon={<Users className="w-4 h-4" />} />}

      <DataTable exportFileName="daywise-customer-details" columns={columns} rows={data?.customers ?? []} isLoading={isLoading} />
    </div>
  );
}
