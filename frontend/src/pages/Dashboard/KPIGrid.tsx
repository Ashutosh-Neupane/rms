import React from 'react';
import { formatCurrency } from '@ury/core';
import { SkeletonCard, StatCard } from '@ury/ui';
import { Receipt, Armchair, ChefHat, Wallet } from 'lucide-react';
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

/** Today's sales is the hero; orders, average bill and floor status sit beside it. */
export const KPIGrid: React.FC<KPIGridProps> = ({ summary, comparison, loading }) => {
  if (loading && !summary) {
    return (
      <section className="grid gap-4 lg:grid-cols-3">
        <SkeletonCard hero className="lg:col-span-2" />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
          <SkeletonCard />
          <SkeletonCard />
        </div>
      </section>
    );
  }

  const trend = comparison?.today.slice(0, comparison.currentHour + 1) ?? [];
  const hourlyTrend = trend.some((v) => v > 0) ? trend : undefined;
  const totalTables = summary?.total_tables ?? 0;
  const occupied = summary?.occupied_tables ?? 0;
  const pending = summary?.pending_kitchen_orders ?? 0;

  // No sales yet today: a big empty hero card looks broken, so show one compact row.
  if (!hourlyTrend) {
    return (
      <section className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-5">
        <StatCard
          label="Today's sales"
          value={formatCurrency(summary?.today_sales ?? 0)}
          delta={deltaVsYesterday(comparison)}
          icon={<Wallet />}
        />
        <StatCard label="Orders" value={summary?.today_orders ?? 0} icon={<Receipt />} />
        <StatCard label="Average bill" value={formatCurrency(summary?.avg_order_value ?? 0)} icon={<Wallet />} />
        <StatCard label="Tables in use" value={`${occupied} of ${totalTables}`} icon={<Armchair />} />
        <StatCard label="Waiting in kitchen" value={pending} icon={<ChefHat />} />
      </section>
    );
  }

  return (
    <section className="space-y-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <StatCard
          size="hero"
          className="lg:col-span-2"
          label="Today's sales"
          value={formatCurrency(summary?.today_sales ?? 0)}
          delta={deltaVsYesterday(comparison)}
          icon={<Wallet />}
          sparkline={hourlyTrend}
        />
        <div className="grid grid-cols-2 gap-4 lg:grid-cols-1">
          <StatCard label="Orders" value={summary?.today_orders ?? 0} icon={<Receipt />} />
          <StatCard label="Average bill" value={formatCurrency(summary?.avg_order_value ?? 0)} icon={<Wallet />} />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
        <StatCard
          label="Tables in use"
          value={`${occupied} of ${totalTables}`}
          icon={<Armchair />}
        />
        <StatCard label="Waiting in kitchen" value={pending} icon={<ChefHat />} />
      </div>
    </section>
  );
};

export default KPIGrid;
