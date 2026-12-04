import * as React from "react";
import { cn } from "../lib/cn";

/** A pulsing placeholder block. Size it with className (h-*, w-*). */
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div aria-hidden="true" className={cn("animate-pulse rounded-md bg-muted", className)} {...props} />;
}

/** Placeholder shaped like a StatCard. */
export function SkeletonCard({ className, hero = false }: { className?: string; hero?: boolean }) {
  return (
    <div
      role="status"
      aria-label="Loading"
      className={cn("rounded-xl border border-border bg-card p-5 shadow-xs", className)}
    >
      <Skeleton className="h-3 w-24" />
      <Skeleton className={cn("mt-4", hero ? "h-10 w-48" : "h-7 w-32")} />
      <Skeleton className="mt-3 h-3 w-20" />
    </div>
  );
}

/** Placeholder for a list or table body. */
export function SkeletonRows({ rows = 5, className }: { rows?: number; className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={cn("divide-y divide-border", className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-4 px-4 py-3.5">
          <Skeleton className="h-4 w-1/4" />
          <Skeleton className="h-4 flex-1" />
          <Skeleton className="h-4 w-16" />
        </div>
      ))}
    </div>
  );
}

/** Placeholder for a chart panel. */
export function SkeletonChart({ className }: { className?: string }) {
  return (
    <div role="status" aria-label="Loading" className={cn("flex h-64 items-end gap-2 px-2", className)}>
      {[40, 65, 50, 80, 60, 90, 55, 70, 45, 60].map((h, i) => (
        <Skeleton key={i} className="flex-1 rounded-b-none" style={{ height: `${h}%` }} />
      ))}
    </div>
  );
}
