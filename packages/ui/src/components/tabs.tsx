import * as React from "react"
import * as TabsPrimitive from "@radix-ui/react-tabs"
import { cn } from "../lib/cn"
import { useScrollFade } from "./scroll-fade"

const Tabs = TabsPrimitive.Root

const TabsList = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.List>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.List>
>(({ className, style, ...props }, forwarded) => {
  // Narrow screens: the row scrolls sideways with a soft fade instead of squeezing the labels.
  const { ref, style: fade } = useScrollFade<HTMLDivElement>(forwarded)
  return (
    <TabsPrimitive.List
      ref={ref}
      style={{ ...fade, ...style }}
      className={cn(
        "inline-flex max-w-full items-center gap-1 overflow-x-auto overscroll-x-contain rounded-xl bg-gray-100 p-1 text-muted-foreground [scrollbar-width:none] [&::-webkit-scrollbar]:hidden",
        className
      )}
      {...props}
    />
  )
})
TabsList.displayName = "TabsList"

const TabsTrigger = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Trigger>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Trigger>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Trigger
    ref={ref}
    className={cn(
      // 44px tall everywhere (comfortable for a finger), 40px with a mouse on wide screens.
      "inline-flex h-11 shrink-0 cursor-pointer select-none touch-manipulation items-center justify-center gap-2 whitespace-nowrap rounded-lg px-4 text-sm font-medium transition-[background-color,color,box-shadow] duration-150 ease-out md:h-10 md:px-5 [@media(pointer:coarse)]:h-11",
      "hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 focus-visible:ring-offset-1 ring-offset-gray-100",
      "disabled:pointer-events-none disabled:opacity-50",
      "data-[state=active]:bg-white data-[state=active]:font-semibold data-[state=active]:text-primary-700 data-[state=active]:shadow-sm data-[state=active]:ring-1 data-[state=active]:ring-primary/15",
      "[&_svg]:shrink-0",
      className
    )}
    {...props}
  />
))
TabsTrigger.displayName = "TabsTrigger"

const TabsContent = React.forwardRef<
  React.ElementRef<typeof TabsPrimitive.Content>,
  React.ComponentPropsWithoutRef<typeof TabsPrimitive.Content>
>(({ className, ...props }, ref) => (
  <TabsPrimitive.Content ref={ref} className={cn("mt-4 focus-visible:outline-none", className)} {...props} />
))
TabsContent.displayName = "TabsContent"

export { Tabs, TabsList, TabsTrigger, TabsContent }
