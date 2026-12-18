import React from 'react';
import { formatCurrency } from '@trevo/core';
import { SkeletonCard, cn } from '@trevo/ui';
import { ArrowDownRight, ArrowUpRight, Minus } from 'lucide-react';
import { useCountUp } from './useCountUp';
import type { DashboardSummary, HourlyComparison } from '../../services/dashboard';

interface KPIGridProps {
  summary: DashboardSummary | null;
  comparison: HourlyComparison | null;
  loading: boolean;
}

/** Percent change vs yesterday, as a StatCard delta. */
function deltaVsYesterday(comparison: HourlyComparison | null) {
  if (!comparison) return undefined;
  const { todaySoFar, yesterdaySoFar } = comparison;
  if (yesterdaySoFar <= 0) {
    return todaySoFar > 0 ? { value: 'New', direction: 'up' as const, hint: 'no sales yesterday by now' } : undefined;
  }
  const pct = ((todaySoFar - yesterdaySoFar) / yesterdaySoFar) * 100;
  const rounded = Math.round(Math.abs(pct) * 10) / 10;
  return {
    value: `${rounded}%`,
    direction: pct > 0.05 ? ('up' as const) : pct < -0.05 ? ('down' as const) : ('flat' as const),
    hint: 'vs same time yesterday',
  };
}

const DELTA_STYLE = {
  up: { icon: ArrowUpRight, tone: 'text-primary-700' },
  down: { icon: ArrowDownRight, tone: 'text-red-700' },
  flat: { icon: Minus, tone: 'text-muted-foreground' },
};

function Figure({ label, value, className }: { label: string; value: React.ReactNode; className?: string }) {
  return (
    <div className={cn('bg-card px-4 py-3.5 sm:px-5', className)}>
      <dt className="text-caption text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 text-heading tabular-nums text-foreground">{value}</dd>
    </div>
  );
}

/**
 * One panel answers "how is today going": sales on the left, the other numbers beside it.
 * A single border and hairlines instead of five equal boxes.
 */
/** The animated value while counting, the exact value once there. */
const settle = (v: number, target: number) => (v === target ? target : Math.round(v));

const KPIGrid: React.FC<KPIGridProps> = ({ summary, comparison, loading }) => {
  const salesTarget = summary?.today_sales ?? 0;
  const ordersTarget = summary?.today_orders ?? 0;
  const avgTarget = summary?.avg_order_value ?? 0;
  const sales = useCountUp(summary ? salesTarget : 0);
  const orders = useCountUp(summary ? ordersTarget : 0);
  const avg = useCountUp(summary ? avgTarget : 0);

  if (loading && !summary) {
    return <SkeletonCard hero />;
  }

  const delta = deltaVsYesterday(comparison);
  const Delta = delta ? DELTA_STYLE[delta.direction].icon : null;
  const totalTables = summary?.total_tables ?? 0;

  return (
    <section
      aria-label="Today"
      className="enter-fade grid overflow-hidden rounded-xl border border-border bg-card shadow-xs lg:grid-cols-[minmax(0,1.1fr)_minmax(0,2fr)]"
    >
      <div className="border-b border-border p-4 sm:p-5 lg:border-b-0 lg:border-e">
        <p className="text-caption text-muted-foreground">Today&apos;s sales</p>
        <p className="mt-1 text-display tabular-nums text-foreground">{formatCurrency(settle(sales, salesTarget))}</p>
        {delta && Delta ? (
          <p className={cn('mt-1.5 flex items-center gap-1 text-caption font-medium', DELTA_STYLE[delta.direction].tone)}>
            <Delta className="h-3.5 w-3.5" aria-hidden="true" />
            {delta.value}
            <span className="font-normal text-muted-foreground">{delta.hint}</span>
          </p>
        ) : null}
      </div>
      <dl className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4">
        <Figure label="Orders" value={settle(orders, ordersTarget)} />
        <Figure label="Average bill" value={formatCurrency(settle(avg, avgTarget))} />
        <Figure label="Tables in use" value={`${summary?.occupied_tables ?? 0} of ${totalTables}`} />
        <Figure label="Waiting in kitchen" value={summary?.pending_kitchen_orders ?? 0} />
      </dl>
    </section>
  );
};

export default KPIGrid;
