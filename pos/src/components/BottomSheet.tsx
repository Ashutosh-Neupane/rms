import type { ReactNode } from 'react';
import { Dialog, DialogContent, DialogDescription, DialogTitle, cn } from '@trevo/ui';

interface BottomSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  className?: string;
}

/**
 * Phone bottom action sheet built on the shared `Dialog` primitive (focus
 * trap, Esc, scroll lock) — anchored to the bottom edge with safe-area padding.
 */
const BottomSheet = ({ open, onOpenChange, title, description, children, className }: BottomSheetProps) => (
  <Dialog open={open} onOpenChange={onOpenChange} className="items-end sm:items-center">
    <DialogContent
      showCloseButton={false}
      className={cn(
        'mx-0 max-h-[85vh] max-w-none overflow-y-auto rounded-b-none rounded-t-2xl pb-[max(1rem,env(safe-area-inset-bottom))] sm:mx-4 sm:max-w-md sm:rounded-b-xl',
        className
      )}
    >
      <div className="mx-auto mt-2 h-1 w-10 rounded-full bg-gray-300" aria-hidden />
      <div className="px-4 pb-2 pt-3">
        <DialogTitle className="text-base">{title}</DialogTitle>
        {description && <DialogDescription className="mt-0.5">{description}</DialogDescription>}
      </div>
      <div className="px-4 pb-2">{children}</div>
    </DialogContent>
  </Dialog>
);

export default BottomSheet;
