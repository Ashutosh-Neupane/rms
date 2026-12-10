import { useEffect, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@trevo/ui';
import BottomSheet from './BottomSheet';

interface PaxPromptSheetProps {
  table: string | null;
  onCancel: () => void;
  onConfirm: (pax: number) => void;
}

const MIN_PAX = 1;
const MAX_PAX = 50;

/** Small "how many guests?" prompt shown when a free table is opened. */
const PaxPromptSheet = ({ table, onCancel, onConfirm }: PaxPromptSheetProps) => {
  const [pax, setPax] = useState(2);

  useEffect(() => {
    if (table) setPax(2);
  }, [table]);

  return (
    <BottomSheet
      open={table !== null}
      onOpenChange={(o) => !o && onCancel()}
      title={`Table ${table ?? ''}: how many guests?`}
    >
      <div className="flex items-center justify-center gap-6 py-4">
        <Button
          variant="outline"
          size="icon"
          aria-label="Fewer guests"
          className="h-14 w-14 rounded-full"
          disabled={pax <= MIN_PAX}
          onClick={() => setPax((p) => Math.max(MIN_PAX, p - 1))}
        >
          <Minus className="h-6 w-6" />
        </Button>
        <span className="w-12 text-center text-4xl font-bold tabular-nums">{pax}</span>
        <Button
          variant="outline"
          size="icon"
          aria-label="More guests"
          className="h-14 w-14 rounded-full"
          disabled={pax >= MAX_PAX}
          onClick={() => setPax((p) => Math.min(MAX_PAX, p + 1))}
        >
          <Plus className="h-6 w-6" />
        </Button>
      </div>
      <Button className="h-12 w-full text-base" onClick={() => onConfirm(pax)}>
        Start order
      </Button>
    </BottomSheet>
  );
};

export default PaxPromptSheet;
