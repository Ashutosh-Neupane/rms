import React from 'react';
import { formatCurrency } from '@trevo/core';
import { Card, CardContent, CardDescription, CardHeader, CardTitle, EmptyState, SkeletonRows } from '@trevo/ui';
import { UtensilsCrossed } from 'lucide-react';
import type { TopItemToday } from '../../services/dashboard';

interface Props {
  items: TopItemToday[];
  loading: boolean;
}

/** Today's best sellers, with a bar showing each dish's share of the leader. */
const TopDishes: React.FC<Props> = ({ items, loading }) => {
  const max = Math.max(1, ...items.map((i) => i.amount));
  return (
    <Card padding="none" className="rounded-xl shadow-xs">
      <CardHeader>
        <CardTitle>Top dishes today</CardTitle>
        <CardDescription>By sales amount</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <SkeletonRows rows={5} className="-mx-4" />
        ) : items.length === 0 ? (
          <EmptyState icon={<UtensilsCrossed />} title="Nothing sold yet" text="Your best sellers appear after the first bill." className="py-10" />
        ) : (
          <ol className="enter-list space-y-4">
            {items.map((item, index) => (
              <li key={item.item_code} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 truncate text-body font-medium text-foreground">
                    <span className="me-2 text-muted-foreground tabular-nums">{index + 1}</span>
                    {item.item_name}
                  </span>
                  <span className="shrink-0 text-body font-semibold tabular-nums text-foreground">
                    {formatCurrency(item.amount)}
                  </span>
                </div>
                <div className="flex items-center gap-3">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                    <div className="enter-bar h-full rounded-full bg-primary" style={{ width: `${(item.amount / max) * 100}%` }} />
                  </div>
                  <span className="w-14 shrink-0 text-end text-caption text-muted-foreground tabular-nums">{item.qty} sold</span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </CardContent>
    </Card>
  );
};

export default TopDishes;
