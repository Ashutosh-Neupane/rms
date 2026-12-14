import { useSyncExternalStore } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import { showToast } from '@trevo/ui';
import { syncOrder, type SyncOrderRequest } from './order-api';

/**
 * Orders taken while the phone cannot reach the server. Saved on the phone, sent
 * oldest first when the connection is back. Each one carries its request id, so a
 * send whose reply was lost can never make a second order.
 */
export interface OutboxEntry {
  /** Same value as payload.client_request_id. */
  id: string;
  createdAt: number;
  /** "Table 4" or the order type, for the waiter to recognise it. */
  label: string;
  /** 'order' = a new order; 'append' = extra dishes for an order that is already on the server. */
  kind?: 'order' | 'append';
  payload: SyncOrderRequest;
  /** kind 'append' only. */
  append?: { invoice: string; items: AppendItem[] };
  status: 'waiting' | 'conflict';
  /** Why the server refused it (conflict only). */
  reason?: string;
}

export interface AppendItem {
  item: string;
  item_name: string;
  rate: number;
  qty: number;
  comment?: string;
}

const KEY = 'trevo.outbox.v1';

const load = (): OutboxEntry[] => {
  try {
    const raw = localStorage.getItem(KEY);
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? (parsed as OutboxEntry[]) : [];
  } catch {
    return [];
  }
};

let entries: OutboxEntry[] = load();
const listeners = new Set<() => void>();

const commit = (next: OutboxEntry[]) => {
  entries = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // storage full: stays in memory for this session
  }
  listeners.forEach((l) => l());
};

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** True when the request never got an answer from the server (so it may be retried safely). */
export function isNetworkFailure(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  // With no connection the Frappe client library fails while reading the (missing) reply and throws this
  // TypeError instead of a network error. It is not a refusal from the server, so the order must stay waiting.
  if (err instanceof TypeError) return /reading 'data'|reading 'response'|failed to fetch|network/i.test(err.message);
  const e = err as { response?: { status?: number }; code?: string; message?: string };
  if (e.response) return [502, 503, 504].includes(e.response.status ?? 0);
  return e.code === 'ERR_NETWORK' || e.code === 'ECONNABORTED' || /network error|timeout/i.test(e.message ?? '');
}

export function enqueue(payload: SyncOrderRequest, label: string): void {
  const id = payload.client_request_id;
  if (!id || entries.some((e) => e.id === id)) return;
  commit([...entries, { id, createdAt: Date.now(), label, payload, status: 'waiting' }]);
}

export function enqueueAppend(invoice: string, items: AppendItem[], label: string): void {
  const id = crypto.randomUUID();
  commit([
    ...entries,
    { id, createdAt: Date.now(), label, kind: 'append', payload: { client_request_id: id } as SyncOrderRequest, append: { invoice, items }, status: 'waiting' },
  ]);
}

export function discard(id: string): void {
  commit(entries.filter((e) => e.id !== id));
}

/** Try the conflicting order again (for example after the table was freed). */
export function retry(id: string): void {
  commit(entries.map((e) => (e.id === id ? { ...e, status: 'waiting', reason: undefined } : e)));
  void flush();
}

/** Send it to a different table, then try again. */
export function changeTable(id: string, table: string): void {
  commit(
    entries.map((e) =>
      e.id === id
        ? { ...e, label: `Table ${table}`, payload: { ...e.payload, table }, status: 'waiting', reason: undefined }
        : e,
    ),
  );
  void flush();
}

let flushing = false;

/** Send waiting orders one by one. Stops at the first network failure. */
export async function flush(): Promise<void> {
  if (flushing) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return; // offline: keep everything waiting
  flushing = true;
  try {
    for (const entry of entries.filter((e) => e.status === 'waiting')) {
      try {
        const res =
          entry.kind === 'append' && entry.append
            ? ((await call.post('trevo.trevo.api.trevo_order_requests.add_items_to_order', {
                invoice: entry.append.invoice,
                items: JSON.stringify(entry.append.items),
                client_request_id: entry.id,
              })) as Awaited<ReturnType<typeof syncOrder>>)
            : await syncOrder(entry.payload);
        const failed =
          res?.message && typeof res.message === 'object' && 'status' in res.message && res.message.status === 'Failure';
        if (failed) {
          commit(
            entries.map((e) =>
              e.id === entry.id ? { ...e, status: 'conflict', reason: 'The table already has another order.' } : e,
            ),
          );
          showToast.error(`${entry.label}: needs your attention`);
        } else {
          discard(entry.id);
          const late = Math.round((Date.now() - entry.createdAt) / 60000);
          showToast.success(late >= 2 ? `${entry.label} sent (${late} min late)` : `${entry.label} sent to the kitchen`);
        }
      } catch (err) {
        if (isNetworkFailure(err)) return; // still offline: try again later
        commit(
          entries.map((e) =>
            e.id === entry.id ? { ...e, status: 'conflict', reason: /not permitted/i.test(parseFrappeError(err, '')) ? 'This table already has an order from someone else.' : parseFrappeError(err, 'The server refused this order.') } : e,
          ),
        );
        showToast.error(`${entry.label}: needs your attention`);
      }
    }
  } finally {
    flushing = false;
  }
}

/** Start sending whenever the phone comes back online, and now and then as a safety net. */
export function startOutboxSync(): () => void {
  const run = () => void flush();
  window.addEventListener('online', run);
  const timer = window.setInterval(run, 15000);
  run();
  return () => {
    window.removeEventListener('online', run);
    window.clearInterval(timer);
  };
}

export const useOutbox = (): OutboxEntry[] => useSyncExternalStore(subscribe, () => entries);
