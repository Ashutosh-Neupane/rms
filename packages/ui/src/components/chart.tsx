import * as React from "react";
import * as RechartsPrimitive from "recharts";
import { cn } from "../lib/cn";

/**
 * Chart primitives following the shadcn/ui "chart" pattern on top of Recharts.
 *
 *   const config = { sales: { label: "Sales", color: "hsl(var(--chart-1))" } } satisfies ChartConfig;
 *   <ChartContainer config={config} className="h-64">
 *     <BarChart data={rows}> ... <Bar dataKey="sales" fill="var(--color-sales)" /> </BarChart>
 *   </ChartContainer>
 *
 * Each config key becomes a `--color-<key>` CSS variable scoped to the chart.
 */

export type ChartConfig = Record<
  string,
  {
    label?: React.ReactNode;
    icon?: React.ComponentType;
    color?: string;
  }
>;

const ChartContext = React.createContext<{ config: ChartConfig } | null>(null);

function useChart() {
  const context = React.useContext(ChartContext);
  if (!context) throw new Error("useChart must be used within a <ChartContainer />");
  return context;
}

/** Default series colours: the Trevo chart palette (see theme.css --chart-N). */
export const chartColor = (index: number) => `hsl(var(--chart-${(index % 5) + 1}))`;

function ChartStyle({ id, config }: { id: string; config: ChartConfig }) {
  const entries = Object.entries(config).filter(([, item]) => item.color);
  if (entries.length === 0) return null;
  const css = `[data-chart="${id}"] {\n${entries
    .map(([key, item]) => `  --color-${key}: ${item.color};`)
    .join("\n")}\n}`;
  return <style dangerouslySetInnerHTML={{ __html: css }} />;
}

export interface ChartContainerProps extends React.ComponentProps<"div"> {
  config: ChartConfig;
  children: React.ComponentProps<typeof RechartsPrimitive.ResponsiveContainer>["children"];
}

const ChartContainer = React.forwardRef<HTMLDivElement, ChartContainerProps>(
  ({ id, className, children, config, ...props }, ref) => {
    const uniqueId = React.useId();
    const chartId = `chart-${id ?? uniqueId.replace(/:/g, "")}`;
    return (
      <ChartContext.Provider value={{ config }}>
        <div
          data-chart={chartId}
          ref={ref}
          className={cn(
            "flex aspect-video justify-center text-caption",
            "[&_.recharts-cartesian-axis-tick_text]:fill-muted-foreground",
            "[&_.recharts-cartesian-grid_line[stroke='#ccc']]:stroke-border/70",
            "[&_.recharts-curve.recharts-tooltip-cursor]:stroke-border",
            "[&_.recharts-rectangle.recharts-tooltip-cursor]:fill-muted/70",
            "[&_.recharts-dot[stroke='#fff']]:stroke-transparent",
            "[&_.recharts-layer]:outline-none [&_.recharts-surface]:outline-none",
            className
          )}
          {...props}
        >
          <ChartStyle id={chartId} config={config} />
          <RechartsPrimitive.ResponsiveContainer>{children}</RechartsPrimitive.ResponsiveContainer>
        </div>
      </ChartContext.Provider>
    );
  }
);
ChartContainer.displayName = "ChartContainer";

const ChartTooltip = RechartsPrimitive.Tooltip;

interface TooltipPayloadItem {
  name?: string | number;
  dataKey?: string | number;
  value?: number | string;
  color?: string;
  payload?: Record<string, unknown> & { fill?: string };
}

export interface ChartTooltipContentProps extends React.ComponentProps<"div"> {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: React.ReactNode;
  labelFormatter?: (label: React.ReactNode, payload: TooltipPayloadItem[]) => React.ReactNode;
  /** Formats each value, e.g. as currency. */
  valueFormatter?: (value: number | string, key: string) => React.ReactNode;
  hideLabel?: boolean;
  hideIndicator?: boolean;
  indicator?: "dot" | "line";
  /** Read the row label from this key of the row instead of the axis label. */
  nameKey?: string;
}

function ChartTooltipContent({
  active,
  payload,
  className,
  indicator = "dot",
  hideLabel = false,
  hideIndicator = false,
  label,
  labelFormatter,
  valueFormatter,
  nameKey,
}: ChartTooltipContentProps) {
  const { config } = useChart();

  if (!active || !payload?.length) return null;

  const heading = hideLabel
    ? null
    : labelFormatter
      ? labelFormatter(label, payload)
      : label;

  return (
    <div
      className={cn(
        "grid min-w-[9rem] items-start gap-1.5 rounded-lg border border-border bg-background px-3 py-2 text-caption shadow-lg",
        className
      )}
    >
      {heading ? <div className="font-semibold text-foreground">{heading}</div> : null}
      <div className="grid gap-1.5">
        {payload.map((item, index) => {
          const key = String(nameKey ?? item.name ?? item.dataKey ?? "value");
          const itemConfig = config[key] ?? config[String(item.dataKey ?? "")];
          const indicatorColor = item.payload?.fill ?? item.color;
          return (
            <div key={`${key}-${index}`} className="flex items-center gap-2">
              {!hideIndicator && (
                <span
                  aria-hidden="true"
                  className={cn("shrink-0 rounded-[2px]", indicator === "dot" ? "h-2.5 w-2.5" : "h-3 w-1")}
                  style={{ backgroundColor: indicatorColor }}
                />
              )}
              <span className="flex-1 text-muted-foreground">{itemConfig?.label ?? item.name}</span>
              {item.value !== undefined && (
                <span className="font-semibold tabular-nums text-foreground">
                  {valueFormatter ? valueFormatter(item.value, key) : item.value}
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

const ChartLegend = RechartsPrimitive.Legend;

interface LegendPayloadItem {
  value?: string | number;
  dataKey?: string | number;
  color?: string;
}

function ChartLegendContent({
  className,
  payload,
  verticalAlign = "bottom",
}: {
  className?: string;
  payload?: LegendPayloadItem[];
  verticalAlign?: "top" | "middle" | "bottom";
}) {
  const { config } = useChart();
  if (!payload?.length) return null;
  return (
    <div
      className={cn(
        "flex flex-wrap items-center justify-center gap-x-4 gap-y-1",
        verticalAlign === "top" ? "pb-3" : "pt-3",
        className
      )}
    >
      {payload.map((item) => {
        const key = String(item.value ?? item.dataKey ?? "value");
        return (
          <div key={key} className="flex items-center gap-1.5 text-caption text-muted-foreground">
            <span aria-hidden="true" className="h-2 w-2 rounded-[2px]" style={{ backgroundColor: item.color }} />
            {config[key]?.label ?? item.value}
          </div>
        );
      })}
    </div>
  );
}

export { ChartContainer, ChartTooltip, ChartTooltipContent, ChartLegend, ChartLegendContent, ChartStyle };
