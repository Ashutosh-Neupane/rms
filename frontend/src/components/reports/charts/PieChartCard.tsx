import { lazy, Suspense } from "react";
import {
  Card,
  CardContent,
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
import { formatCurrency } from "@trevo/core";

export interface PieChartCardProps {
  title: string;
  data: ReadonlyArray<object>;
  dataKey: string;
  nameKey: string;
}

interface PieChartContentsProps {
  data: Record<string, unknown>[];
  dataKey: string;
  nameKey: string;
  phone: boolean;
  /** Set by the ResponsiveContainer around the chart; must reach the chart or it draws at size 0. */
  width?: number;
  height?: number;
}

const LazyPieChart = lazy(async () => {
  const { Cell, Pie, PieChart } = await import("recharts");
  return {
    default: function PieChartContents({ data, dataKey, nameKey, phone, width, height }: PieChartContentsProps) {
      return (
        <PieChart width={width} height={height}>
          <ChartTooltip
            content={<ChartTooltipContent hideLabel valueFormatter={(value) => formatCurrency(Number(value))} />}
          />
          <Pie
            data={data}
            dataKey={dataKey}
            nameKey={nameKey}
            innerRadius={phone ? 48 : 60}
            outerRadius={phone ? 78 : 95}
            paddingAngle={2}
            isAnimationActive={false}
            label={({ percent }: { percent?: number }) => `${((percent ?? 0) * 100).toFixed(0)}%`}
          >
            {data.map((row, index) => (
              <Cell key={String(row[nameKey])} fill={chartColor(index)} />
            ))}
          </Pie>
          <ChartLegend verticalAlign="bottom" content={<ChartLegendContent />} />
        </PieChart>
      );
    },
  };
});

export function PieChartCard({ title, data, dataKey, nameKey }: PieChartCardProps) {
  const phone = useIsPhone();
  const rows = data as Record<string, unknown>[];
  const config: ChartConfig = Object.fromEntries(
    rows.map((r, i) => [String(r[nameKey]), { label: String(r[nameKey]), color: chartColor(i) }])
  );

  return (
    <Card padding="none" className="enter-fade rounded-xl shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        <Suspense fallback={<SkeletonChart />}>
          <ChartContainer config={config} className={phone ? "aspect-auto h-64 w-full" : "aspect-auto h-72 w-full"}>
            <LazyPieChart data={rows} dataKey={dataKey} nameKey={nameKey} phone={phone} />
          </ChartContainer>
        </Suspense>
      </CardContent>
    </Card>
  );
}
