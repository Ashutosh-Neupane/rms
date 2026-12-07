import * as React from "react";
import { ArrowDownRight, ArrowUpRight, Minus } from "lucide-react";
import { Area, AreaChart } from "recharts";
import { cn } from "../lib/cn";
import { ChartContainer } from "./chart";

export interface StatCardProps {
  label: string;
  value: React.ReactNode;
  delta?: {
    value: string;
    direction: "up" | "down" | "flat";
    /** e.g. "vs yesterday" */
    hint?: string;
  };
  icon?: React.ReactNode;
  /** Optional trend line drawn under the value. */
  sparkline?: number[];
  /** Hero cards use the display size for the value. */
  size?: "default" | "hero";
  className?: string;
}

const deltaIcon = { up: ArrowUpRight, down: ArrowDownRight, flat: Minus };
const deltaColor = {
  up: "bg-primary-50 text-primary-700",
  down: "bg-red-50 text-red-700",
  flat: "bg-muted text-muted-foreground",
};

export const StatCard = React.forwardRef<HTMLDivElement, StatCardProps>(
  ({ label, value, delta, icon, sparkline, size = "default", className }, ref) => {
    const DeltaIcon = delta ? deltaIcon[delta.direction] : null;
    const data = sparkline?.map((v, i) => ({ i, v }));
    return (
      <div
        ref={ref}
        className={cn("rounded-xl border border-border bg-card p-4 shadow-xs sm:p-5", className)}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-body font-medium text-muted-foreground">{label}</span>
          {icon ? (
            <span className="hidden h-9 w-9 shrink-0 items-center sm:inline-flex justify-center rounded-lg bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100 [&_svg]:h-4 [&_svg]:w-4">
              {icon}
            </span>
          ) : null}
        </div>
        <div
          className={cn(
            "mt-1.5 break-words tabular-nums text-foreground",
            size === "hero" ? "text-display" : "text-title"
          )}
        >
          {value}
        </div>
        {delta && DeltaIcon ? (
          <div className="mt-2 flex items-center gap-2 text-caption">
            <span className={cn("inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 font-semibold", deltaColor[delta.direction])}>
              <DeltaIcon className="h-3 w-3" aria-hidden="true" />
              {delta.value}
            </span>
            {delta.hint && <span className="text-muted-foreground">{delta.hint}</span>}
          </div>
        ) : null}
        {data && data.length > 1 ? (
          <ChartContainer
            config={{ v: { color: "hsl(var(--chart-1))" } }}
            className="mt-3 aspect-auto h-10 w-full"
            aria-hidden="true"
          >
            <AreaChart data={data} margin={{ top: 2, right: 0, bottom: 0, left: 0 }}>
              <Area
                dataKey="v"
                type="monotone"
                stroke="var(--color-v)"
                fill="var(--color-v)"
                fillOpacity={0.12}
                strokeWidth={2}
                isAnimationActive={false}
              />
            </AreaChart>
          </ChartContainer>
        ) : null}
      </div>
    );
  }
);
StatCard.displayName = "StatCard";
