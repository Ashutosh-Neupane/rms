import { useSyncExternalStore } from 'react';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

const API = 'trevo.trevo.api.trevo_guest_orders';

/** A guest's order from the table QR that waits for a waiter to accept it. */
export interface GuestOrder {
  name: string;
  table: string;
  summary: string;
  amount: number;
  dish_count: number;
  requested_at: string;
  seconds_waiting: number;
}

interface GuestState {
  /** Guest QR ordering is switched on for this restaurant (so the table menu offers "Let guests order"). */
  on: boolean;
  orders: GuestOrder[];
  /** Tables the waiter opened for guests, worked out by the server so phone and server clocks cannot disagree. */
  openTables: string[];
}

let state: GuestState = { on: false, orders: [], openTables: [] };
const listeners = new Set<() => void>();
const emit = () => listeners.forEach((l) => l());
const subscribe = (l: () => void) => {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
};

/** Reload from the server: the list is the same on every phone and survives a refresh. */
export async function refreshGuestOrders(): Promise<GuestOrder[]> {
  try {
    const res = await call.get<FrappeResponse<{ on: boolean; orders: GuestOrder[]; open_tables: string[] }>>(`${API}.get_guest_orders`);
    const m = res.message;
    state = { on: !!m?.on, orders: m?.orders ?? [], openTables: m?.open_tables ?? [] };
    emit();
  } catch {
    // offline or not allowed: keep the last list
  }
  return state.orders;
}

const post = (method: string, args: Record<string, unknown>) => call.post(`${API}.${method}`, args);

export async function acceptGuestOrder(name: string): Promise<void> {
  try {
    await post('accept_guest_order', { name });
  } finally {
    void refreshGuestOrders();
  }
}

export async function declineGuestOrder(name: string, reason: string): Promise<void> {
  try {
    await post('decline_guest_order', { name, reason });
  } finally {
    void refreshGuestOrders();
  }
}

export async function setTableOpenForGuests(table: string, open: boolean): Promise<void> {
  try {
    await post(open ? 'open_table_for_guests' : 'close_table_for_guests', { table });
  } finally {
    void refreshGuestOrders();
  }
}

export const useGuestOrders = (): GuestState => useSyncExternalStore(subscribe, () => state);
