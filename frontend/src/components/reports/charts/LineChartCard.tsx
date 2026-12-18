import { lazy, Suspense } from "react";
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
  chartColor,
  SkeletonChart,
  type ChartConfig,
} from "@trevo/ui";
import { useIsPhone } from "../useIsPhone";
import { formatCompactCurrency, formatCurrency } from "@trevo/core";

export interface LineChartCardProps {
  title: string;
  description?: string;
  data: ReadonlyArray<object>;
  xKey: string;
  yKeys: string[];
  labels?: Record<string, string>;
  money?: boolean;
  height?: number;
}

interface LineChartContentsProps {
  /** Set by the ResponsiveContainer around the chart; must reach the chart or it draws at size 0. */
  width?: number;
  height?: number;
  data: object[];
  xKey: string;
  yKeys: string[];
  phone: boolean;
  money: boolean;
}

const LazyLineChart = lazy(async () => {
  const { CartesianGrid, Line, LineChart, XAxis, YAxis } = await import("recharts");
  return {
    default: function LineChartContents({
      width,
      height,
      data,
      xKey,
      yKeys,
      phone,
      money,
    }: LineChartContentsProps) {
      const showDots = data.length > 0 && data.length < 20;
      return (
        <LineChart
          width={width}
          height={height} data={data} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} strokeDasharray="3 3" />
          <XAxis
            dataKey={xKey}
            tickLine={false}
            axisLine={false}
            tickMargin={8}
            minTickGap={phone ? 32 : 24}
            interval="preserveStartEnd"
          />
          <YAxis
            tickFormatter={(value: number) => (money ? formatCompactCurrency(value) : String(value))}
            width={phone ? 58 : 64}
            tickLine={false}
            axisLine={false}
          />
          <ChartTooltip
            content={
              <ChartTooltipContent
                valueFormatter={(value) => (money ? formatCurrency(Number(value)) : String(value))}
              />
            }
          />
          {yKeys.length > 1 && <ChartLegend verticalAlign="bottom" content={<ChartLegendContent />} />}
          {yKeys.map((key) => (
            <Line
              key={key}
              dataKey={key}
              type="monotone"
              stroke={`var(--color-${key})`}
              strokeWidth={2.5}
              dot={showDots ? { r: 3, fill: `var(--color-${key})` } : false}
              activeDot={{ r: 5 }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      );
    },
  };
});

export function LineChartCard({ title, description, data, xKey, yKeys, labels, money = true, height }: LineChartCardProps) {
  const phone = useIsPhone();
  const config: ChartConfig = Object.fromEntries(
    yKeys.map((key, i) => [key, { label: labels?.[key] ?? key, color: chartColor(i) }])
  );

  return (
    <Card padding="none" className="enter-fade rounded-xl shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="pt-2">
        <Suspense fallback={<SkeletonChart />}>
          <ChartContainer
            config={config}
            className="aspect-auto w-full"
            style={{ height: height ?? (phone ? 220 : 280) }}
          >
            <LazyLineChart
              data={data as object[]}
              xKey={xKey}
              yKeys={yKeys}
              phone={phone}
              money={money}
            />
          </ChartContainer>
        </Suspense>
      </CardContent>
    </Card>
  );
}
