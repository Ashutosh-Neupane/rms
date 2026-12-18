import React from 'react';
import { formatCompactCurrency, formatCurrency } from '@trevo/core';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  EmptyState,
  SkeletonChart,
  type ChartConfig,
} from '@trevo/ui';
import { BarChart3 } from 'lucide-react';
import { Area, CartesianGrid, ComposedChart, Line, XAxis, YAxis } from 'recharts';
import type { HourlyComparison } from '../../services/dashboard';

const config = {
  today: { label: 'Today', color: 'hsl(var(--chart-1))' },
  yesterday: { label: 'Yesterday', color: 'hsl(var(--chart-2))' },
} satisfies ChartConfig;

/** Draw the lines in once (500ms); people who reduce motion get the finished chart. */
const animate = typeof window === 'undefined' || !window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

const hourLabel = (h: number) => `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;

interface Props {
  comparison: HourlyComparison | null;
  loading: boolean;
}

/** Hour-by-hour sales today, with yesterday as a dashed line for reference. */
const SalesHourlyChart: React.FC<Props> = ({ comparison, loading }) => {
  const points = React.useMemo(() => {
    if (!comparison) return [];
    const { today, yesterday, currentHour } = comparison;
    const active = [...today, ...yesterday].map((v, i) => (v > 0 ? i % 24 : -1)).filter((h) => h >= 0);
    const lo = Math.min(9, ...(active.length ? active : [9]));
    const hi = Math.max(currentHour, ...active, lo + 6);
    return Array.from({ length: Math.min(hi, 23) - lo + 1 }, (_, i) => {
      const hour = lo + i;
      return {
        hour: hourLabel(hour),
        today: hour <= currentHour ? today[hour] : null,
        yesterday: yesterday[hour],
      };
    });
  }, [comparison]);

  const hasSales = points.some((p) => (p.today ?? 0) > 0 || p.yesterday > 0);

  return (
    <Card padding="none" className="rounded-xl shadow-xs">
      <CardHeader>
        <CardTitle>Sales by hour</CardTitle>
        <CardDescription>Today against yesterday, hour by hour</CardDescription>
      </CardHeader>
      <CardContent>
        {loading ? (
          <SkeletonChart />
        ) : !comparison || !hasSales ? (
          <EmptyState
            icon={<BarChart3 />}
            title="No sales to chart yet"
            text="Bills paid today will show up here, hour by hour."
            className="py-10"
          />
        ) : (
          <ChartContainer config={config} className="enter-fade aspect-auto h-64 w-full">
            <ComposedChart data={points} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
              <defs>
                <linearGradient id="fillToday" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="var(--color-today)" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="var(--color-today)" stopOpacity={0.03} />
                </linearGradient>
              </defs>
              <CartesianGrid vertical={false} strokeDasharray="3 3" />
              <XAxis dataKey="hour" tickLine={false} axisLine={false} tickMargin={8} minTickGap={20} />
              <YAxis tickFormatter={(v: number) => formatCompactCurrency(v)} width={56} tickLine={false} axisLine={false} />
              <ChartTooltip content={<ChartTooltipContent valueFormatter={(v) => formatCurrency(Number(v))} />} />
              <ChartLegend content={<ChartLegendContent />} />
              <Area
                dataKey="today"
                type="monotone"
                stroke="var(--color-today)"
                strokeWidth={2.5}
                fill="url(#fillToday)"
                connectNulls={false}
                isAnimationActive={animate}
                animationDuration={500}
                animationEasing="ease-out"
              />
              <Line
                dataKey="yesterday"
                type="monotone"
                stroke="var(--color-yesterday)"
                strokeWidth={2}
                strokeDasharray="5 4"
                dot={false}
                isAnimationActive={animate}
                animationDuration={500}
                animationEasing="ease-out"
              />
            </ComposedChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
};

export default SalesHourlyChart;
