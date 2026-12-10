import { useSyncExternalStore } from 'react';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import type { KotReadyItem } from './kot-alerts';

/** A kitchen ticket that is ready but not yet carried to the guest. */
export interface WaitingKot {
  kot: string;
  table: string | null;
  invoice: string | null;
  production: string | null;
  ready_at: string;
  items: KotReadyItem[];
}

let waiting: WaitingKot[] = [];
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());

const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Reload from the server: the list survives refresh and is the same on every phone. */
export async function refreshWaiting(): Promise<void> {
  try {
    const res = await call.get<FrappeResponse<WaitingKot[]>>('trevo.trevo.api.trevo_kot_events.get_waiting_delivery');
    waiting = res.message ?? [];
    emit();
  } catch {
    // offline: keep the last list
  }
}

export async function markDelivered(kot: string): Promise<void> {
  waiting = waiting.filter((k) => k.kot !== kot); // instant
  emit();
  try {
    await call.post('trevo.trevo.api.trevo_kot_events.mark_delivered', { kot });
  } finally {
    void refreshWaiting();
  }
}

export const useWaitingDelivery = (): WaitingKot[] => useSyncExternalStore(subscribe, () => waiting);
