import { useSyncExternalStore } from 'react';

/**
 * Tiny external store for the waiter's kitchen-ready alerts. Fed by
 * `useKotReady` (src/lib/useKotReady.ts); read by the Alerts tab, the tab-bar
 * badge and the "Ready" badge on table cards. Last 30 alerts are persisted in
 * localStorage so a page refresh does not lose them.
 */
export interface KotReadyItem {
  item_name: string;
  qty: number;
}

export interface KotReadyPayload {
  kot?: string;
  table?: string | null;
  order_type?: string | null;
  invoice?: string | null;
  production?: string | null;
  items?: KotReadyItem[];
}

export interface CaptainAlert {
  id: string;
  receivedAt: number;
  read: boolean;
  payload: KotReadyPayload;
}

interface AlertState {
  alerts: CaptainAlert[];
  readyTables: Record<string, number>;
}

const STORAGE_KEY = 'trevo.captain.alerts.v1';
const MAX_ALERTS = 30;

const load = (): AlertState => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as AlertState;
      if (Array.isArray(parsed.alerts) && parsed.readyTables) return parsed;
    }
  } catch {
    // corrupt or unavailable storage: start empty
  }
  return { alerts: [], readyTables: {} };
};

let state: AlertState = load();
const listeners = new Set<() => void>();

const commit = (next: AlertState) => {
  state = next;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
  } catch {
    // storage full / private mode: in-memory only
  }
  listeners.forEach((l) => l());
};

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};

export const pushKotReady = (payload: KotReadyPayload) => {
  const now = Date.now();
  const alert: CaptainAlert = {
    id: `${payload.kot ?? 'kot'}-${now}`,
    receivedAt: now,
    read: false,
    payload,
  };
  commit({
    alerts: [alert, ...state.alerts].slice(0, MAX_ALERTS),
    readyTables: payload.table ? { ...state.readyTables, [payload.table]: now } : state.readyTables,
  });
};

export const clearReadyTable = (table: string) => {
  if (!(table in state.readyTables)) return;
  const { [table]: _removed, ...rest } = state.readyTables;
  void _removed;
  commit({ ...state, readyTables: rest });
};

export const markAllAlertsRead = () => {
  if (!state.alerts.some((a) => !a.read)) return;
  commit({ ...state, alerts: state.alerts.map((a) => ({ ...a, read: true })) });
};

export const clearAlerts = () => commit({ alerts: [], readyTables: {} });

export const useCaptainAlerts = (): AlertState => useSyncExternalStore(subscribe, () => state);

export const useUnreadAlertCount = (): number =>
  useSyncExternalStore(subscribe, () => state.alerts.filter((a) => !a.read).length);
