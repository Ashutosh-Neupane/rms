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
  type ChartConfig,
} from "@ury/ui";
import { useIsPhone } from "../useIsPhone";
import { formatCompactCurrency, formatCurrency } from "@ury/core";
import { CartesianGrid, Line, LineChart, XAxis, YAxis } from "recharts";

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

export function LineChartCard({ title, description, data, xKey, yKeys, labels, money = true, height }: LineChartCardProps) {
  const phone = useIsPhone();
  const config: ChartConfig = Object.fromEntries(
    yKeys.map((key, i) => [key, { label: labels?.[key] ?? key, color: chartColor(i) }])
  );
  const showDots = data.length > 0 && data.length < 20;

  return (
    <Card padding="none" className="rounded-xl shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
        {description && <CardDescription>{description}</CardDescription>}
      </CardHeader>
      <CardContent className="pt-2">
        <ChartContainer config={config} className="aspect-auto w-full" style={{ height: height ?? (phone ? 220 : 280) }}>
          <LineChart data={data as object[]} margin={{ top: 8, right: 12, bottom: 0, left: 0 }}>
            <CartesianGrid vertical={false} strokeDasharray="3 3" />
            <XAxis dataKey={xKey} tickLine={false} axisLine={false} tickMargin={8} minTickGap={phone ? 32 : 24} interval="preserveStartEnd" />
            <YAxis
              tickFormatter={(v: number) => (money ? formatCompactCurrency(v) : String(v))}
              width={phone ? 48 : 56}
              tickLine={false}
              axisLine={false}
            />
            <ChartTooltip
              content={<ChartTooltipContent valueFormatter={(v) => (money ? formatCurrency(Number(v)) : String(v))} />}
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
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
