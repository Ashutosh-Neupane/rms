import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { Button } from '@ury/ui';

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

const WIDTHS = { md: 'sm:max-w-lg', lg: 'sm:max-w-3xl' };

export const SideDrawer: React.FC<SideDrawerProps> = ({ isOpen, onClose, title, children, size = 'md', footer }) => {
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleEsc = (e: KeyboardEvent) => {
      // Drawers can be stacked (recipe over dish form): Escape closes only the top one.
      const drawers = document.querySelectorAll('[data-side-drawer]');
      if (e.key === 'Escape' && drawers[drawers.length - 1] === rootRef.current) onClose();
    };
    if (isOpen) window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleBackdropClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    onClose();
  };

  const handleContentClick = (e: React.MouseEvent) => {
    e.stopPropagation();
  };

  return createPortal(
    <div
      ref={rootRef}
      data-side-drawer=""
      className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-4"
      onClick={(e) => e.stopPropagation()}
    >
      <div 
        className="absolute inset-0 bg-black/40 transition-opacity backdrop-blur-sm" 
        onClick={handleBackdropClick}
      />
      <div 
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`relative flex max-h-[94vh] w-full flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:max-h-[90vh] sm:rounded-2xl ${WIDTHS[size]}`}
        onClick={handleContentClick}
      >
        <div className="flex items-center justify-between border-b border-gray-100 px-5 py-4 sm:px-6">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <Button variant="outline" size="sm" onClick={onClose} className="p-2 h-auto rounded-full border-none hover:bg-gray-100 bg-transparent text-gray-500 hover:text-gray-900">
            <X className="w-5 h-5" />
          </Button>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-5 sm:px-6">
          {children}
        </div>
        {footer && <div className="border-t border-gray-100 bg-white px-5 py-3 sm:px-6">{footer}</div>}
      </div>
    </div>,
    document.body
  );
};

export default SideDrawer;
