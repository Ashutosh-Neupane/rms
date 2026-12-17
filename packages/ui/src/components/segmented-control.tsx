import * as React from "react"
import * as ToggleGroupPrimitive from "@radix-ui/react-toggle-group"
import { cn } from "../lib/cn"
import { useScrollFade } from "./scroll-fade"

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
  const { ref, style: fade } = useScrollFade<HTMLDivElement>()
  return (
    <ToggleGroupPrimitive.Root
      type="single"
      value={value}
      // Radix emits "" when the active item is clicked again; ignore so one stays selected.
      onValueChange={(v) => v && onValueChange(v as T)}
      aria-label={rest["aria-label"]}
      ref={ref}
      style={fade}
      className={cn("inline-flex max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain rounded-xl bg-gray-100 p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden", className)}
    >
      {options.map((o) => (
        <ToggleGroupPrimitive.Item
          key={o.value}
          value={o.value}
          disabled={o.disabled}
          className={cn(
            "inline-flex shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center gap-1.5 whitespace-nowrap rounded-lg font-medium text-muted-foreground transition-all duration-150 ease-out",
            "hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1 ring-offset-gray-100 disabled:pointer-events-none disabled:opacity-50",
            "data-[state=on]:bg-white data-[state=on]:font-semibold data-[state=on]:text-primary-700 data-[state=on]:shadow-sm data-[state=on]:ring-1 data-[state=on]:ring-primary/15",
            size === "sm" ? "h-11 px-3.5 text-sm md:h-9 [@media(pointer:coarse)]:h-11" : "h-11 px-4 text-sm md:h-10 [@media(pointer:coarse)]:h-11",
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
