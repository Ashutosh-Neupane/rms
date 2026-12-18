import * as React from "react";
import { Download } from "lucide-react";
import { cn } from "../lib/cn";
import { Button } from "./button";
import { SkeletonRows } from "./skeleton";

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render?: (row: T) => React.ReactNode;
  align?: "left" | "right";
  /** Plain-text value used for CSV export (defaults to the raw field). */
  csv?: (row: T) => string | number;
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  isLoading?: boolean;
  emptyMessage?: React.ReactNode;
  className?: string;
  /** Shows an "Export CSV" button; the value is the downloaded file's base name. */
  exportFileName?: string;
  /** Phones: a column shown on the right of each card's title line (e.g. the row's total). */
  phoneSummaryKey?: string;
  /** Phones: only these columns show in each card; the others fold under "More". Default: all. */
  phoneKeys?: string[];
}

function cellText<T>(column: DataTableColumn<T>, row: T): string | number {
  if (column.csv) return column.csv(row);
  const value = (row as Record<string, unknown>)[column.key];
  return typeof value === "number" ? value : String(value ?? "");
}

function toCsv<T>(columns: DataTableColumn<T>[], rows: T[]): string {
  const escape = (v: string | number) => `"${String(v).replace(/"/g, '""')}"`;
  const lines = [columns.map((c) => escape(c.header)).join(",")];
  for (const row of rows) lines.push(columns.map((c) => escape(cellText(c, row))).join(","));
  return lines.join("\n");
}

function downloadCsv(name: string, content: string) {
  const blob = new Blob(["﻿" + content], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${name}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

/**
 * Report/list table. From `sm` up it is a normal table; on phones every row
 * becomes a card (first column as the title, the rest as label/value pairs),
 * so nothing scrolls sideways.
 */
export function DataTable<T>({
  columns,
  rows,
  isLoading,
  emptyMessage = "No results found.",
  className,
  exportFileName,
  phoneSummaryKey,
  phoneKeys,
}: DataTableProps<T>) {
  const [first, ...others] = columns;
  const summary = phoneSummaryKey ? others.find((c) => c.key === phoneSummaryKey) : undefined;
  const rest = others.filter((c) => c !== summary);
  const shown = phoneKeys ? rest.filter((c) => phoneKeys.includes(c.key)) : rest;
  const folded = phoneKeys ? rest.filter((c) => !phoneKeys.includes(c.key)) : [];
  const renderCell = (column: DataTableColumn<T>, row: T) =>
    column.render ? column.render(row) : String((row as Record<string, unknown>)[column.key] ?? "");

  return (
    <div className={cn("space-y-2", className)}>
      {exportFileName && rows.length > 0 && !isLoading && (
        <div className="flex justify-end">
          <Button
            variant="outline"
            size="xs"
            type="button"
            onClick={() => downloadCsv(exportFileName, toCsv(columns, rows))}
          >
            <Download className="me-1.5 h-3.5 w-3.5" />
            Export CSV
          </Button>
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        {isLoading ? (
          <SkeletonRows rows={5} />
        ) : rows.length === 0 ? (
          <div className="p-10 text-center text-body text-muted-foreground">{emptyMessage}</div>
        ) : (
          <>
            {/* Phones: one card per row */}
            <ul className="divide-y divide-border sm:hidden">
              {rows.map((row, rowIndex) => (
                <li key={rowIndex} className="space-y-1.5 px-4 py-3">
                  {first && (
                    <div className="flex items-baseline justify-between gap-3">
                      <div className="min-w-0 text-body font-semibold text-foreground">{renderCell(first, row)}</div>
                      {summary && (
                        <div className="shrink-0 text-end text-body font-semibold tabular-nums text-foreground">
                          <span className="sr-only">{summary.header}: </span>
                          {renderCell(summary, row)}
                        </div>
                      )}
                    </div>
                  )}
                  {shown.map((column) => (
                    <div key={column.key} className="flex items-baseline justify-between gap-3 text-caption">
                      <span className="text-muted-foreground">{column.header}</span>
                      <span className="text-end font-medium tabular-nums text-foreground">{renderCell(column, row)}</span>
                    </div>
                  ))}
                  {folded.length > 0 && (
                    <details className="group/more text-caption">
                      <summary className="inline-flex min-h-9 cursor-pointer list-none items-center gap-1 font-medium text-primary-700 [&::-webkit-details-marker]:hidden">
                        <span className="group-open/more:hidden">More</span>
                        <span className="hidden group-open/more:inline">Less</span>
                      </summary>
                      <div className="space-y-1.5 pb-1">
                        {folded.map((column) => (
                          <div key={column.key} className="flex items-baseline justify-between gap-3">
                            <span className="text-muted-foreground">{column.header}</span>
                            <span className="text-end font-medium tabular-nums text-foreground">{renderCell(column, row)}</span>
                          </div>
                        ))}
                      </div>
                    </details>
                  )}
                </li>
              ))}
            </ul>

            <div className="hidden w-full overflow-x-auto sm:block">
              <table className="w-full text-body">
                <thead className="border-b border-border bg-muted/50">
                  <tr>
                    {columns.map((column) => (
                      <th
                        key={column.key}
                        className={cn(
                          "h-10 whitespace-nowrap px-4 align-middle text-[11px] font-semibold uppercase tracking-wider text-muted-foreground",
                          column.align === "right" ? "text-right" : "text-left"
                        )}
                      >
                        {column.header}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {rows.map((row, rowIndex) => (
                    <tr key={rowIndex} className="transition-colors hover:bg-muted/40">
                      {columns.map((column) => (
                        <td
                          key={column.key}
                          className={cn(
                            "px-4 py-3.5 align-middle tabular-nums",
                            column.align === "right" ? "text-right tabular-nums" : "text-left"
                          )}
                        >
                          {renderCell(column, row)}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

/** Alias: DataTable already renders cards on phones. */
export const ResponsiveTable = DataTable;
