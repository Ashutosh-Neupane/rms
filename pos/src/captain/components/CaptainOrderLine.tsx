import { Minus, Plus, MessageSquare, RotateCcw } from 'lucide-react';
import { Button, cn } from '@ury/ui';
import { formatCurrency } from '@ury/core';
import type { OrderDeltaLine } from '../hooks/useTableOrderContext';

interface CaptainOrderLineProps {
  line: OrderDeltaLine;
  /** 'confirmed' = Already Ordered row, 'delta' = New/Changed row, 'reduction' = Reduction pending row. */
  variant: 'confirmed' | 'delta' | 'reduction';
  disabled?: boolean;
  onIncrement?: () => void;
  onDecrement?: () => void;
  onRestore?: () => void;
  /** Edit the note (the visible note icon, and the New/Changed row tap). */
  onEditNote?: () => void;
  /** Open the line action sheet (qty / note / void) — sent rows. */
  onOpenActions?: () => void;
}

const STATUS_LABEL = {
  confirmed: 'Sent to kitchen',
  delta: 'Not sent yet',
  reduction: 'Removed (tap to undo)',
} as const;

/**
 * Single row in the delta-aware order list. 44px minimum touch targets; sent
 * rows open a bottom action sheet on tap, unsent rows have inline +/-.
 */
const CaptainOrderLine: React.FC<CaptainOrderLineProps> = ({
  line,
  variant,
  disabled,
  onIncrement,
  onDecrement,
  onRestore,
  onEditNote,
  onOpenActions,
}) => {
  const displayQty =
    variant === 'confirmed' ? line.confirmedQty : variant === 'reduction' ? Math.abs(line.delta) : line.delta;
  const sign = variant === 'delta' ? '+' : variant === 'reduction' ? '-' : '';
  const onMain = variant === 'reduction' ? onRestore : variant === 'confirmed' ? onOpenActions : onEditNote;

  return (
    <div
      className={cn(
        'flex items-center gap-1 rounded-lg py-1 ps-1 pe-2',
        variant === 'delta' && 'bg-blue-50',
        variant === 'reduction' && 'bg-red-50',
        variant === 'confirmed' && 'bg-white'
      )}
    >
      <Button
        variant="ghost"
        onClick={onMain}
        disabled={disabled || !onMain}
        className="h-auto min-h-[44px] flex-1 flex-col items-start justify-center whitespace-normal px-2 py-2 text-start font-normal hover:bg-transparent"
      >
        <span
          className={cn(
            'text-sm font-medium',
            variant === 'delta' && 'text-blue-900',
            variant === 'reduction' && 'text-red-900 line-through decoration-red-400',
            variant === 'confirmed' && 'text-gray-900'
          )}
        >
          {sign}
          {displayQty} &times; {line.name}
        </span>
        <span
          className={cn(
            'text-xs',
            variant === 'confirmed' && 'text-emerald-700',
            variant === 'delta' && 'text-blue-700',
            variant === 'reduction' && 'text-red-700'
          )}
        >
          {STATUS_LABEL[variant]} · {formatCurrency(line.price * displayQty)}
        </span>
        {line.comment && (
          <span className="mt-0.5 flex items-center gap-1 text-xs text-gray-600">
            <MessageSquare className="h-3 w-3" />
            {line.comment}
          </span>
        )}
      </Button>

      <div className="flex shrink-0 items-center">
        {variant !== 'reduction' && onEditNote && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onEditNote}
            disabled={disabled}
            aria-label={line.comment ? 'Edit note' : 'Add note'}
            className={cn('h-11 w-11', line.comment ? 'text-blue-600' : 'text-gray-400')}
          >
            <MessageSquare className="h-5 w-5" />
          </Button>
        )}

        {variant === 'delta' && onDecrement && onIncrement && (
          <>
            <Button
              variant="outline"
              size="icon"
              onClick={onDecrement}
              disabled={disabled}
              className="h-11 w-11 rounded-full"
              aria-label="Decrease"
            >
              <Minus className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="icon"
              onClick={onIncrement}
              disabled={disabled}
              className="ms-1 h-11 w-11 rounded-full"
              aria-label="Increase"
            >
              <Plus className="h-4 w-4" />
            </Button>
          </>
        )}

        {variant === 'reduction' && onRestore && (
          <Button
            variant="outline"
            size="icon"
            onClick={onRestore}
            disabled={disabled}
            className="h-11 w-11 rounded-full"
            aria-label="Undo removal"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        )}
      </div>
    </div>
  );
};

export default CaptainOrderLine;
