import { useEffect, useRef, useState } from 'react';
import { usePOSStore } from '../store/pos-store';
import { getTableOrderContext, type TableOrderPermissions } from './table-order-context-api';

/** One cart line compared against what was already sent to the kitchen. */
export interface SentOrderLine {
  uniqueId: string;
  id: string;
  name: string;
  price: number;
  comment?: string;
  /** Quantity already sent on the server for this line (0 for this round's additions). */
  baseQty: number;
  /** Current editable quantity in the working cart. */
  curQty: number;
  /** `min(baseQty, curQty)`: the portion still standing as originally sent. */
  confirmedQty: number;
}

interface Baseline {
  orderId: string;
  lines: Map<string, { quantity: number; comment?: string }>;
}

/**
 * Snapshot of the saved order's lines taken right after it finished loading
 * (falling edge of `orderLoading`). Lets the order panel tell items already
 * sent to the kitchen from this round's additions without changing the
 * store's flat cart model.
 */
export function useSentBaseline(): Map<string, { quantity: number; comment?: string }> | null {
  const orderLoading = usePOSStore((s) => s.orderLoading);
  const isUpdatingOrder = usePOSStore((s) => s.isUpdatingOrder);
  const orderId = usePOSStore((s) => s.orderId);
  const [baseline, setBaseline] = useState<Baseline | null>(null);
  const wasLoadingRef = useRef(orderLoading);

  useEffect(() => {
    const wasLoading = wasLoadingRef.current;
    wasLoadingRef.current = orderLoading;
    if (!isUpdatingOrder || !orderId) {
      setBaseline(null);
      return;
    }
    if (orderLoading) return;
    // Capture on load completion, or when an order was opened without a load edge.
    if (wasLoading || baseline?.orderId !== orderId) {
      const { activeOrders } = usePOSStore.getState();
      setBaseline({
        orderId,
        lines: new Map(
          activeOrders.map((i) => [i.uniqueId!, { quantity: i.quantity, comment: i.comment }])
        ),
      });
    }
  }, [orderLoading, isUpdatingOrder, orderId, baseline?.orderId]);

  return baseline && baseline.orderId === orderId && isUpdatingOrder ? baseline.lines : null;
}

/**
 * Server-authoritative permissions for the open table order (same endpoint
 * the table pages use). `null` while loading or when no table is attached
 * (takeaway/delivery edits keep their previous, unrestricted behavior; the
 * backend still re-validates every write).
 */
export function useTableOrderPermissions(): TableOrderPermissions | null {
  const selectedTable = usePOSStore((s) => s.selectedTable);
  const orderId = usePOSStore((s) => s.orderId);
  const isUpdatingOrder = usePOSStore((s) => s.isUpdatingOrder);
  const [result, setResult] = useState<{ key: string; permissions: TableOrderPermissions } | null>(null);
  const key = `${selectedTable ?? ''}|${orderId ?? ''}`;

  useEffect(() => {
    if (!selectedTable || !isUpdatingOrder) return;
    let cancelled = false;
    getTableOrderContext(selectedTable)
      .then((ctx) => {
        if (!cancelled) setResult({ key, permissions: ctx.permissions });
      })
      .catch(() => {
        if (!cancelled) setResult(null);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedTable, isUpdatingOrder, key]);

  return selectedTable && isUpdatingOrder && result?.key === key ? result.permissions : null;
}
