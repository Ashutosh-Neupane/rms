import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { Loader2 } from 'lucide-react';
import { Button, Spinner, cn, showToast } from '@trevo/ui';
import BottomSheet from './BottomSheet';
import type { Table } from '../lib/table-api';

interface MoveTableSheetProps {
  open: boolean;
  sourceTable: string;
  tables: Table[];
  loading: boolean;
  onClose: () => void;
  onConfirm: (destination: string) => Promise<void>;
}

/** Move the order to a vacant table, picked from a bottom sheet grouped by room. */
const MoveTableSheet = ({
  open,
  sourceTable,
  tables,
  loading,
  onClose,
  onConfirm,
}: MoveTableSheetProps) => {
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setSelected(null);
  }, [open]);

  const groups = useMemo(() => {
    const map = new Map<string, Table[]>();
    [...tables]
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }))
      .forEach((t) => map.set(t.restaurant_room, [...(map.get(t.restaurant_room) ?? []), t]));
    return Array.from(map.entries()).sort(([a], [b]) => a.localeCompare(b));
  }, [tables]);

  const confirm = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await onConfirm(selected);
    } catch (err) {
      showToast.error(err instanceof Error ? err.message : 'Failed to move the table.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <BottomSheet
      open={open}
      onOpenChange={(o) => !o && !busy && onClose()}
      title={`Move table ${sourceTable}`}
      description="Pick a free table"
    >
      {loading ? (
        <Spinner message="Loading free tables…" />
      ) : groups.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">No free tables right now.</p>
      ) : (
        <div className="max-h-[50vh] space-y-4 overflow-y-auto overscroll-contain">
          {groups.map(([room, list]) => (
            <section key={room}>
              <h3 className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{room}</h3>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {list.map((t, i) => (
                  <Button
                    key={t.name}
                    variant="outline"
                    onClick={() => setSelected(t.name)}
                    aria-pressed={selected === t.name}
                    style={{ '--i': i } as CSSProperties}
                    className={cn(
                      'animate-rise h-auto min-h-12 whitespace-normal break-words px-2 py-2 text-center leading-tight',
                      selected === t.name && 'border-primary bg-primary-50 font-semibold text-primary-800 ring-1 ring-primary hover:bg-primary-50'
                    )}
                  >
                    {t.name}
                  </Button>
                ))}
              </div>
            </section>
          ))}
        </div>
      )}
      <div className="mt-3 grid grid-cols-2 gap-2">
        <Button variant="outline" className="h-12" onClick={onClose} disabled={busy}>
          Cancel
        </Button>
        <Button className="h-12" disabled={!selected || busy} onClick={confirm}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : selected ? `Move to ${selected}` : 'Move'}
        </Button>
      </div>
    </BottomSheet>
  );
};

export default MoveTableSheet;
