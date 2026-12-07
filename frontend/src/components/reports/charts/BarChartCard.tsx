import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@ury/ui";
import {
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
  ChartTooltip,
  ChartTooltipContent,
  chartColor,
  type ChartConfig,
} from "@ury/ui";
import { formatCompactCurrency, formatCurrency } from "@ury/core";
import { useIsPhone } from "../useIsPhone";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";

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
    <Card padding="none" className="rounded-xl shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="pt-2">
        <ChartContainer config={config} className="aspect-auto w-full" style={{ height: h }}>
          <BarChart
            data={data as object[]}
            layout={horizontal ? "vertical" : "horizontal"}
            margin={{ top: 8, right: 12, bottom: 0, left: 0 }}
          >
            <CartesianGrid vertical={horizontal} horizontal={!horizontal} strokeDasharray="3 3" />
            {/* Recharts only sees axes that are direct children (no fragments). */}
            <XAxis
              type={horizontal ? "number" : "category"}
              dataKey={horizontal ? undefined : xKey}
              tickFormatter={horizontal ? fmtAxis : undefined}
              tickLine={false}
              axisLine={false}
              tickMargin={8}
              minTickGap={phone ? 24 : 16}
              interval="preserveStartEnd"
            />
            <YAxis
              type={horizontal ? "category" : "number"}
              dataKey={horizontal ? xKey : undefined}
              tickFormatter={horizontal ? (v: string) => (v.length > (phone ? 12 : 18) ? `${v.slice(0, phone ? 11 : 17)}…` : v) : fmtAxis}
              width={horizontal ? (phone ? 84 : 120) : phone ? 48 : 56}
              tickLine={false}
              axisLine={false}
            />
            <ChartTooltip cursor content={<ChartTooltipContent valueFormatter={fmtValue} />} />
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
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
