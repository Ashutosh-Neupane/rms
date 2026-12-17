import { useEffect, useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Button, Textarea, showToast } from '@trevo/ui';
import { parseFrappeError } from '@trevo/core';
import BottomSheet from './BottomSheet';
import { clearTable } from '../lib/table-api';

const QUICK_REASONS = ['Guests left', 'Opened by mistake', 'Wrong table'] as const;
const REASON_MAX_LENGTH = 140;

interface ClearTableSheetProps {
  table: string | null;
  onClose: () => void;
  onCleared: () => void;
}

/** Free a table that will not pay (guests left, order opened by mistake). A reason is kept for the manager. */
const ClearTableSheet = ({ table, onClose, onCleared }: ClearTableSheetProps) => {
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (table) setReason('');
  }, [table]);

  const confirm = async () => {
    if (!table) return;
    setBusy(true);
    try {
      await clearTable(table, reason.trim());
      showToast.success(`Table ${table} is free.`);
      onCleared();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not clear the table.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={table !== null}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={`Clear table ${table ?? ''}?`}
      description="Use this when the guests leave without paying. Their order is cancelled with your reason and the table becomes free. An order already sent to the kitchen needs a cashier or manager."
    >
      <div className="mb-3 flex flex-wrap gap-2">
        {QUICK_REASONS.map((r) => (
          <Button key={r} type="button" variant={reason === r ? 'default' : 'outline'} size="sm" onClick={() => setReason(r)} disabled={busy}>
            {r}
          </Button>
        ))}
      </div>
      <Textarea
        value={reason}
        onChange={(e) => setReason(e.target.value)}
        maxLength={REASON_MAX_LENGTH}
        placeholder="Reason (needed when the table has dishes)"
        aria-label="Reason for clearing the table"
        rows={2}
      />
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-12" onClick={onClose} disabled={busy}>
          Keep table
        </Button>
        <Button variant="destructive" className="h-12" onClick={confirm} disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Clear table'}
        </Button>
      </div>
    </BottomSheet>
  );
};

export default ClearTableSheet;
