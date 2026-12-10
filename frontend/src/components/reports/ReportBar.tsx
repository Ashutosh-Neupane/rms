import { createContext, useContext, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { SlidersHorizontal } from 'lucide-react';
import { Button, Sheet, SheetContent, SheetFooter, SheetHeader, SheetTitle } from '@trevo/ui';
import { useIsPhone } from './useIsPhone';

const SlotContext = createContext<HTMLElement | null>(null);

/**
 * Wraps every report route. Renders one sticky bar at the top of the scrolling
 * area; report filters (date range, extra filters) portal into it, so they stay
 * reachable while the page scrolls.
 */
export function ReportBarProvider({ children }: { children: ReactNode }) {
  const [slot, setSlot] = useState<HTMLElement | null>(null);
  return (
    <SlotContext.Provider value={slot}>
      <div
        ref={setSlot}
        // Sticky offsets start inside <main>'s padding; the negative top joins the bar to the top bar.
        className="sticky -top-4 z-20 -mx-4 -mt-4 mb-5 flex flex-wrap items-center gap-2 border-b border-border bg-background/95 px-4 py-2 backdrop-blur empty:hidden lg:-top-6 lg:-mx-6 lg:-mt-6 lg:px-6"
      />
      {children}
    </SlotContext.Provider>
  );
}

/** Renders its children in the sticky bar (or in place when there is no bar). */
export function ReportBarItem({ children, className }: { children: ReactNode; className?: string }) {
  const slot = useContext(SlotContext);
  const node = <div className={className}>{children}</div>;
  return slot ? createPortal(node, slot) : node;
}

/**
 * Extra report filters. Inline in the sticky bar from `sm` up; on phones they
 * collapse behind one "Filters" button that opens a bottom sheet.
 */
export function ReportFilters({ children, title = 'Filters' }: { children: ReactNode; title?: string }) {
  const phone = useIsPhone();
  const [open, setOpen] = useState(false);
  if (!phone) {
    return <ReportBarItem className="flex flex-wrap items-center gap-2">{children}</ReportBarItem>;
  }
  return (
    <ReportBarItem>
      <Button type="button" variant="outline" className="h-11 min-w-11 gap-1.5" onClick={() => setOpen(true)} aria-label="Open filters">
        <SlidersHorizontal className="h-4 w-4" />
        <span>{title}</span>
      </Button>
      <Sheet open={open} onOpenChange={setOpen}>
        <SheetContent side="bottom" className="pb-[max(1rem,env(safe-area-inset-bottom))]">
          <SheetHeader>
            <SheetTitle>{title}</SheetTitle>
          </SheetHeader>
          <div className="space-y-3 px-4 pb-2 [&_input]:min-h-11 [&_input]:text-base [&_button]:min-h-11">{children}</div>
          <SheetFooter className="px-4">
            <Button type="button" className="h-11 w-full" onClick={() => setOpen(false)}>
              Done
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </ReportBarItem>
  );
}
