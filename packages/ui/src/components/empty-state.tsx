import * as React from "react";
import { cn } from "../lib/cn";

export interface EmptyStateProps {
  icon?: React.ReactNode;
  title: React.ReactNode;
  /** One sentence telling the user what to do next. */
  text?: React.ReactNode;
  action?: React.ReactNode;
  className?: string;
}

export function EmptyState({ icon, title, text, action, className }: EmptyStateProps) {
  return (
    <div
      className={cn(
        "flex flex-col items-center justify-center rounded-xl border border-border bg-card px-6 py-12 text-center shadow-xs",
        className
      )}
    >
      {icon && (
        <span className="mb-4 inline-flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary-700 ring-1 ring-inset ring-primary-100 [&_svg]:h-6 [&_svg]:w-6">
          {icon}
        </span>
      )}
      <h3 className="text-heading text-foreground">{title}</h3>
      {text && <p className="mt-1 max-w-sm text-body text-muted-foreground">{text}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
