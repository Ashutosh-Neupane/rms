import React from 'react';
import { formatCurrency } from '@ury/core';
import { Card, Spinner } from '@ury/ui';
import { DashboardSummary } from '../../services/dashboard';
import { ChefHat, MonitorSmartphone } from 'lucide-react';

interface LinkCardProps {
  icon: React.ElementType;
  label: string;
  hint: string;
  href: string;
}

const LinkCard: React.FC<LinkCardProps> = ({ icon: Icon, label, hint, href }) => {
  return (
    <a href={href} className="block outline-none h-full group">
      <Card className="h-full rounded-xl border border-gray-200 bg-white p-4 lg:p-5 shadow-xs transition-all duration-200 hover:shadow-md hover:border-primary">
        <span className="inline-flex h-10 w-10 items-center justify-center rounded-xl bg-primary-50 text-primary group-hover:bg-primary group-hover:text-white transition-colors">
          <Icon className="h-5 w-5" />
        </span>
        <h3 className="mt-3 font-display text-lg lg:text-xl font-bold text-gray-900 leading-tight">{label}</h3>
        <p className="mt-0.5 text-xs text-gray-500">{hint}</p>
      </Card>
    </a>
  );
};

interface KPIGridProps {
  summary: DashboardSummary | null;
  loading: boolean;
}

interface KPICardProps {
  title: string;
  value: string;
  loading?: boolean;
}

const KPICard: React.FC<KPICardProps> = ({ title, value, loading }) => {
  return (
    <Card className="rounded-xl border border-gray-200 bg-white p-4 lg:p-5 shadow-xs">
      <p className="text-[11px] lg:text-xs font-semibold uppercase tracking-wider text-gray-500">{title}</p>
      {loading ? (
        <div className="mt-2 flex items-center space-x-2">
          <Spinner className="w-4 h-4 text-primary" />
          <span className="text-sm text-gray-400">Loading...</span>
        </div>
      ) : (
        <h3 className="mt-2 font-display text-xl lg:text-2xl font-bold text-gray-900 tracking-tight tabular-nums">{value}</h3>
      )}
    </Card>
  );
};

export const KPIGrid: React.FC<KPIGridProps> = ({ summary, loading }) => {
  const todaySales = summary?.today_sales ?? 0;
  const ordersToday = summary?.today_orders ?? 0;
  const occupiedTables = summary?.occupied_tables ?? 0;
  const totalTables = summary?.total_tables ?? 0;
  const aov = summary?.avg_order_value ?? 0;
  const activeCashiers = summary?.active_cashiers ?? 0;
  const pendingOrders = summary?.pending_kitchen_orders ?? 0;
  const totalMenuItems = summary?.total_menu_items ?? 0;

  const occupancyRate = totalTables > 0 ? Math.round((occupiedTables / totalTables) * 100) : 0;

  return (
    <section className="w-full">
      <div className="grid grid-cols-2 gap-3 lg:gap-4 lg:grid-cols-4">
        <LinkCard
          icon={MonitorSmartphone}
          label="Trevo POS"
          hint="Take orders and bill"
          href="/pos"
        />

        <LinkCard
          icon={ChefHat}
          label="Kitchen Display"
          hint="Live orders for cooks"
          href="/kitchen"
        />

        <KPICard
          title="Today's Sales"
          value={formatCurrency(todaySales)}
          loading={loading}
        />

        <KPICard
          title="Orders Today"
          value={ordersToday.toString()}
          loading={loading}
        />

        <KPICard
          title="Table Occupancy"
          value={`${occupancyRate}%`}
          loading={loading}
        />

        <KPICard
          title="Occupied Tables"
          value={`${occupiedTables} / ${totalTables}`}
          loading={loading}
        />

        <KPICard
          title="Average Order Value"
          value={formatCurrency(aov)}
          loading={loading}
        />

        <KPICard
          title="Pending Kitchen Orders"
          value={`${pendingOrders} KOTs`}
          loading={loading}
        />
      </div>
    </section>
  );
};

export default KPIGrid;
