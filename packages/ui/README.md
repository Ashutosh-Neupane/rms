# @trevo/ui — design tokens and shared components

Source-linked (no build). Import from `@trevo/ui`; the Tailwind preset is `@trevo/ui/tailwind-preset`, CSS variables are in `src/styles/theme.css`.

## Tokens
- **Font:** Inter everywhere (`font-sans`; `font-display` is an alias). Apps load it in their `index.html`.
- **Type scale** (size / line height / weight): `text-display` 32/40/700 (hero numbers), `text-title` 24/32/600 (page titles), `text-heading` 17/24/600 (card and section titles), `text-body` 14/22/400 (copy, cells, controls), `text-caption` 12/16/500 (hints, labels, table headers). Avoid ad-hoc `text-[13px]`.
- **Radius:** `rounded-xl` for cards and panels, `rounded-lg` for controls (`--radius` = 0.5rem).
- **Shadows:** `shadow-xs` (resting cards) < `shadow-sm` < `shadow` < `shadow-md` (hover) < `shadow-lg` < `shadow-xl` (dialogs).
- **Colours:** `primary-*` is Trevo emerald; `border`, `muted`, `foreground` etc. are semantic. Chart series use `--chart-1..5` (`chartColor(i)`).

## Components
`PageHeader`, `EmptyState`, `Skeleton` / `SkeletonCard` / `SkeletonRows` / `SkeletonChart`, `StatCard` (delta, icon, sparkline, `size="hero"`),
`DataTable` (cards under `sm`, `exportFileName` adds an Export CSV button; also exported as `ResponsiveTable`).

Charts follow the shadcn/ui pattern on Recharts: `ChartContainer` (config -> `--color-<key>` vars), `ChartTooltip` + `ChartTooltipContent`, `ChartLegend` + `ChartLegendContent`.
Recharts finds axes only as direct children of the chart, so never wrap `XAxis`/`YAxis` in a fragment.

Plain `<table>` list pages can opt into the phone card layout with `class="responsive-table"` and a `data-label` on each `<td>` (see theme.css).

## shadcn primitives (Radix-based)
`Sheet` (side: right/left/top/bottom; bottom = mobile drawer), `Tabs`, `ToggleGroup`, `SegmentedControl` (pill single-select: `options`, `value`, `onValueChange`),
`ScrollArea`, `Tooltip` (wrap app in `TooltipProvider`), `Popover`, `DropdownMenu`, `Separator`, `Avatar`, `Switch`, `Command` (cmdk: `CommandInput/List/Item/...`).
Status colours: `Badge` variants `success` (free) / `warning` (occupied) / `info` (billed) / `danger`. `azure-*` is true blue (`blue-*`/`sky-*` are remapped to the brand emerald).
Cards are `rounded-xl` + `shadow-xs`.
