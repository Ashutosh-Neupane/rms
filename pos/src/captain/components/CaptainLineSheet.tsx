import { useEffect, useState } from 'react';
import { Minus, Plus, Trash2 } from 'lucide-react';
import { Button, Textarea, showToast } from '@ury/ui';
import BottomSheet from './BottomSheet';
import type { OrderDeltaLine } from '../hooks/useTableOrderContext';

interface CaptainLineSheetProps {
  line: OrderDeltaLine | null;
  canModify: boolean;
  /** `reduce_items` permission: may lower the qty of an item already sent. */
  canReduce: boolean;
  /** `remove_items` permission: may void an item already sent. */
  canRemove: boolean;
  onClose: () => void;
  onSetQty: (line: OrderDeltaLine, qty: number) => void;
  onSaveNote: (line: OrderDeltaLine, note: string) => void;
  onVoid: (line: OrderDeltaLine, reason: string) => void;
}

/**
 * Bottom action sheet for an item already sent to the kitchen: change qty,
 * edit note, void with a required reason. Every control honours the same
 * permission flags the inline buttons used.
 */
const CaptainLineSheet = ({
  line,
  canModify,
  canReduce,
  canRemove,
  onClose,
  onSetQty,
  onSaveNote,
  onVoid,
}: CaptainLineSheetProps) => {
  const [qty, setQty] = useState(1);
  const [note, setNote] = useState('');
  const [voiding, setVoiding] = useState(false);
  const [reason, setReason] = useState('');

  useEffect(() => {
    if (!line) return;
    setQty(line.curQty);
    setNote(line.comment ?? '');
    setVoiding(false);
    setReason('');
  }, [line]);

  if (!line) {
    return (
      <BottomSheet open={false} onOpenChange={onClose} title="">
        {null}
      </BottomSheet>
    );
  }

  // Sent qty can only go down with reduce_items; it can always go up (a new round).
  const minQty = canReduce ? 1 : line.baseQty;
  const qtyChanged = qty !== line.curQty;
  const noteChanged = note.trim() !== (line.comment ?? '');

  const apply = () => {
    if (qtyChanged) onSetQty(line, qty);
    if (noteChanged) onSaveNote(line, note.trim());
    onClose();
  };

  const confirmVoid = () => {
    if (!reason.trim()) {
      showToast.error('Please enter a reason for removing this item.');
      return;
    }
    onVoid(line, reason.trim());
    onClose();
  };

  return (
    <BottomSheet open onOpenChange={(o) => !o && onClose()} title={line.name} description="Sent to kitchen">
      {voiding ? (
        <div className="space-y-3">
          <Textarea
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Reason for removing (required)"
            aria-label="Void reason"
            rows={3}
          />
          <div className="grid grid-cols-2 gap-2">
            <Button variant="outline" className="h-12" onClick={() => setVoiding(false)}>
              Back
            </Button>
            <Button variant="destructive" className="h-12" disabled={!reason.trim()} onClick={confirmVoid}>
              Remove item
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {canModify && (
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-gray-700">Quantity</span>
              <div className="flex items-center gap-3">
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Decrease quantity"
                  className="h-11 w-11 rounded-full"
                  disabled={qty <= minQty}
                  onClick={() => setQty((q) => Math.max(minQty, q - 1))}
                >
                  <Minus className="h-4 w-4" />
                </Button>
                <span className="w-8 text-center text-lg font-semibold tabular-nums">{qty}</span>
                <Button
                  variant="outline"
                  size="icon"
                  aria-label="Increase quantity"
                  className="h-11 w-11 rounded-full"
                  onClick={() => setQty((q) => q + 1)}
                >
                  <Plus className="h-4 w-4" />
                </Button>
              </div>
            </div>
          )}
          {canModify && (
            <Textarea
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Note for the kitchen"
              aria-label="Item note"
              rows={2}
            />
          )}
          <div className="grid gap-2">
            {canModify && (
              <Button className="h-12" disabled={!qtyChanged && !noteChanged} onClick={apply}>
                Save changes
              </Button>
            )}
            {canModify && canRemove && (
              <Button variant="outline" className="h-12 text-red-600" onClick={() => setVoiding(true)}>
                <Trash2 className="me-2 h-4 w-4" />
                Void item...
              </Button>
            )}
            <Button variant="ghost" className="h-12" onClick={onClose}>
              Close
            </Button>
          </div>
        </div>
      )}
    </BottomSheet>
  );
};

export default CaptainLineSheet;
