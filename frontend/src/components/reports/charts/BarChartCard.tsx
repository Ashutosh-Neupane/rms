import { lazy, Suspense } from "react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@trevo/ui";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  chartColor,
  SkeletonChart,
  type ChartConfig,
} from "@trevo/ui";
import { formatCompactCurrency, formatCurrency } from "@trevo/core";
import { useIsPhone } from "../useIsPhone";

export interface BarChartCardProps {
  title: string;
  description?: string;
  data: ReadonlyArray<object>;
  xKey: string;
  yKeys: string[];
  labels?: Record<string, string>;
  /** Horizontal bars (category on the Y axis), good for long names / top-N lists. */
  horizontal?: boolean;
  /** Values are money (default) or plain counts. */
  money?: boolean;
  height?: number;
}

interface BarChartContentsProps {
  /** Set by the ResponsiveContainer around the chart; must reach the chart or it draws at size 0. */
  width?: number;
  height?: number;
  data: object[];
  xKey: string;
  yKeys: string[];
  horizontal: boolean;
  phone: boolean;
  formatAxis: (value: number) => string;
  formatValue: (value: number | string) => string;
}

const LazyBarChart = lazy(async () => {
  const { Bar, BarChart, CartesianGrid, XAxis, YAxis } = await import("recharts");
  return {
    default: function BarChartContents({
      width,
      height,
      data,
      xKey,
      yKeys,
      horizontal,
      phone,
      formatAxis,
      formatValue,
    }: BarChartContentsProps) {
      return (
        <BarChart
          width={width}
          height={height}
          data={data}
          layout={horizontal ? "vertical" : "horizontal"}
          margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
        >
          <CartesianGrid vertical={horizontal} horizontal={!horizontal} strokeDasharray="3 3" />
          <XAxis
            type={horizontal ? "number" : "category"}
            dataKey={horizontal ? undefined : xKey}
            tickFormatter={horizontal ? formatAxis : undefined}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={phone ? 24 : 16}
            interval="preserveStartEnd"
          />
          <YAxis
            type={horizontal ? "category" : "number"}
            dataKey={horizontal ? xKey : undefined}
            tickFormatter={horizontal
              ? (value: string) => (value.length > (phone ? 12 : 18) ? `${value.slice(0, phone ? 11 : 17)}…` : value)
              : formatAxis}
            width={horizontal ? (phone ? 84 : 120) : phone ? 58 : 64}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip cursor content={<ChartTooltipContent valueFormatter={formatValue} />} />
          {yKeys.length > 1 && <ChartLegend verticalAlign="bottom" content={<ChartLegendContent />} />}
          {yKeys.map((key) => (
            <Bar
              key={key}
              dataKey={key}
              fill={`var(--color-${key})`}
              radius={horizontal ? [0, 4, 4, 0] : [4, 4, 0, 0]}
              maxBarSize={horizontal ? 22 : 48}
              isAnimationActive={false}
            />
          ))}
        </BarChart>
      );
    },
  };
});

export function BarChartCard({
  title,
  description,
  data,
  xKey,
  yKeys,
  labels,
  horizontal = false,
  money = true,
  height,
}: BarChartCardProps) {
  const phone = useIsPhone();
  const config: ChartConfig = Object.fromEntries(
    yKeys.map((key, i) => [key, { label: labels?.[key] ?? key, color: chartColor(i) }])
  );
  const fmtAxis = (v: number) => (money ? formatCompactCurrency(v) : String(v));
  const fmtValue = (v: number | string) => (money ? formatCurrency(Number(v)) : String(v));
  const h = height ?? (horizontal ? Math.max(220, data.length * (phone ? 32 : 36) + 24) : phone ? 220 : 280);

  return (
    <Card padding="none" className="enter-fade rounded-xl shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="pt-2">
        <Suspense fallback={<SkeletonChart />}>
          <ChartContainer config={config} className="aspect-auto w-full" style={{ height: h }}>
            <LazyBarChart
              data={data as object[]}
              xKey={xKey}
              yKeys={yKeys}
              horizontal={horizontal}
              phone={phone}
              formatAxis={fmtAxis}
              formatValue={fmtValue}
            />
          </ChartContainer>
        </Suspense>
      </CardContent>
    </Card>
  );
}
