import * as React from "react"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { cn } from "../lib/cn"

export interface SegmentedOption<T extends string> {
  value: T
  label: React.ReactNode
  icon?: React.ReactNode
  disabled?: boolean
}

interface SegmentedControlProps<T extends string> {
  value: T
  onValueChange: (value: T) => void
  options: SegmentedOption<T>[]
  size?: "sm" | "md"
  className?: string
  itemClassName?: string
  "aria-label"?: string
}

/** Pill-style single-select (iOS / shadcn segmented control), built on Radix ToggleGroup. */
export function SegmentedControl<T extends string>({
  value,
  onValueChange,
  options,
  size = "md",
  className,
  itemClassName,
  ...rest
}: SegmentedControlProps<T>) {
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value}
      // Radix emits "" when the active item is clicked again; ignore so one stays selected.
      onValueChange={(v) => v && onValueChange(v as T)}
      aria-label={rest["aria-label"]}
      className={cn("inline-flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5", className)}
    >
      {options.map((o) => (
        <ToggleGroupPrimitive.Item
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          className={cn(
            "inline-flex cursor-pointer items-center justify-center gap-1.5 whitespace-nowrap rounded-md font-medium text-muted-foreground transition-all duration-150 ease-out",
            "hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:pointer-events-none disabled:opacity-50",
            "data-[state=on]:bg-white data-[state=on]:text-foreground data-[state=on]:shadow-sm",
            size === "sm" ? "h-10 px-3 text-xs md:h-7 md:px-2.5 [@media(pointer:coarse)]:h-11" : "h-10 px-3.5 text-sm md:h-9 [@media(pointer:coarse)]:h-11",
            itemClassName
          )}
        >
          {o.icon}
          {o.label}
        </ToggleGroupPrimitive.Item>
      ))}
    </ToggleGroupPrimitive.Root>
  )
}
