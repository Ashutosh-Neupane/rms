import React from 'react';
import { X } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogHeader, DialogTitle } from '@trevo/ui';

interface SideDrawerProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  /** md: short forms. lg: forms with many sections (dish form). */
  size?: 'md' | 'lg';
  /** Sticky bottom bar (e.g. Cancel / Save) that stays visible while the body scrolls. */
  footer?: React.ReactNode;
}

export const SideDrawer: React.FC<SideDrawerProps> = ({ isOpen, onClose, title, children, size = 'md', footer }) => {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        size={size === 'lg' ? '3xl' : 'lg'}
        showCloseButton={false}
        className="flex max-h-[90vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white p-0 shadow-2xl max-md:max-h-[94dvh] sm:rounded-2xl"
      >
        <DialogHeader className="flex shrink-0 flex-row items-center justify-between space-y-0 border-b border-gray-100 px-5 py-4 sm:px-6">
          <DialogTitle className="text-lg font-semibold text-gray-900">{title}</DialogTitle>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={onClose}
            className="rounded-full border-none bg-transparent text-gray-500 hover:bg-gray-100 hover:text-gray-900"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </Button>
        </DialogHeader>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {children}
        </div>
        {footer && <div className="shrink-0 border-t border-gray-100 bg-white px-5 py-3 sm:px-6">{footer}</div>}
      </DialogContent>
    </Dialog>
  );
};

export default SideDrawer;
