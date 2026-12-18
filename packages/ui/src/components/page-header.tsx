import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { cn } from "../lib/cn";

export interface PageHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Buttons etc. shown on the right (wraps under the title on phones). */
  actions?: React.ReactNode;
  /** Renders a "Back" link above the title. */
  back?: { href: string; label?: string; onClick?: React.MouseEventHandler<HTMLAnchorElement> };
  className?: string;
  /** Extra classes for the actions box, e.g. "max-sm:w-full" so a search field spans the phone. */
  actionsClassName?: string;
}

/** Page title block used at the top of every dashboard page. */
export function PageHeader({ title, description, actions, back, className, actionsClassName }: PageHeaderProps) {
  return (
    <header className={cn("mb-6 space-y-2 sm:mb-8", className)}>
      {back && (
        <a
          href={back.href}
          onClick={back.onClick}
          className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground sm:min-h-0 [@media(pointer:coarse)]:min-h-11 transition-colors hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          {back.label ?? "Back"}
        </a>
      )}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-title text-foreground">{title}</h1>
          {description && <p className="mt-1 text-body text-muted-foreground">{description}</p>}
        </div>
        {actions && <div className={cn("flex flex-wrap items-center gap-2", actionsClassName)}>{actions}</div>}
      </div>
    </header>
  );
}
