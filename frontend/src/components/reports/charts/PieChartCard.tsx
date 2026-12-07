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
  type ChartConfig,
} from "@ury/ui";
import { useIsPhone } from "../useIsPhone";
import { formatCurrency } from "@ury/core";
import { Cell, Pie, PieChart } from "recharts";

export interface PieChartCardProps {
  title: string;
  data: ReadonlyArray<object>;
  dataKey: string;
  nameKey: string;
}

export function PieChartCard({ title, data, dataKey, nameKey }: PieChartCardProps) {
  const phone = useIsPhone();
  const rows = data as Record<string, unknown>[];
  const config: ChartConfig = Object.fromEntries(
    rows.map((r, i) => [String(r[nameKey]), { label: String(r[nameKey]), color: chartColor(i) }])
  );

  return (
    <Card padding="none" className="rounded-xl shadow-xs">
      <CardHeader className="pb-2">
        <CardTitle>{title}</CardTitle>
      </CardHeader>
      <CardContent className="pt-2">
        <ChartContainer config={config} className={phone ? "aspect-auto h-64 w-full" : "aspect-auto h-72 w-full"}>
          <PieChart>
            <ChartTooltip
              content={<ChartTooltipContent hideLabel valueFormatter={(v) => formatCurrency(Number(v))} />}
            />
            <Pie
              data={rows}
              dataKey={dataKey}
              nameKey={nameKey}
              innerRadius={phone ? 48 : 60}
              outerRadius={phone ? 78 : 95}
              paddingAngle={2}
              isAnimationActive={false}
              label={({ percent }: { percent?: number }) => `${((percent ?? 0) * 100).toFixed(0)}%`}
            >
              {rows.map((r, i) => (
                <Cell key={String(r[nameKey])} fill={chartColor(i)} />
              ))}
            </Pie>
            <ChartLegend verticalAlign="bottom" content={<ChartLegendContent />} />
          </PieChart>
        </ChartContainer>
      </CardContent>
    </Card>
  );
}
