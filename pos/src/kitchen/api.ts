import { call, parseFrappeError } from '@trevo/core';

export type KotType = 'New Order' | 'Order Modified' | 'Duplicate' | 'Cancelled' | 'Partially cancelled';

export interface KotItem {
  name: string;
  item: string;
  item_name: string;
  quantity: string | number;
  cancelled_qty?: string | number | null;
  comments?: string | null;
  course?: string | null;
  serve_priority?: number | null;
  indicate_course?: 0 | 1;
}

export interface Kot {
  name: string;
  invoice: string;
  restaurant_table?: string | null;
  custom_merged_tables?: string | null;
  table_takeaway?: 0 | 1;
  customer_name?: string | null;
  date: string;
  time: string;
  type: KotType;
  order_status: string;
  /** Step in the Frappe Workflow "Trevo Kitchen Flow" (Ordered, Cooking, … Ready, Served). */
  workflow_state?: string | null;
  production: string;
  comments?: string | null;
  order_no?: string | null;
  user?: string | null;
  is_aggregator?: 0 | 1;
  aggregator_id?: string | null;
  start_time_serv?: string | null;
  start_time_prep?: string | null;
  production_time?: string | number | null;
  kot_items: KotItem[];
}

export interface KotBoard {
  KOT: Kot[];
  Branch: string;
  kot_alert_time: number | null;
  audio_alert: 0 | 1 | null;
  daily_order_number: 0 | 1 | null;
  /** Sent with the served list: how long Recall works after an order is marked ready (manager setting). */
  recall_minutes?: number;
}

export interface ProductionUnit {
  name: string;
  disable?: 0 | 1;
  branch?: string;
}

const unwrap = <T>(res: unknown): T => ((res as { message?: unknown } | null)?.message ?? res) as T;

export async function fetchActiveKots(): Promise<KotBoard> {
  return unwrap<KotBoard>(await call.get('trevo.trevo.api.trevo_kot_display.kot_list', {}));
}

export async function fetchServedKots(): Promise<KotBoard> {
  return unwrap<KotBoard>(await call.get('trevo.trevo.api.trevo_kot_display.served_kot_list', {}));
}

export async function fetchProductionUnits(): Promise<ProductionUnit[]> {
  const res = await call.get('frappe.client.get_list', {
    doctype: 'Trevo Production Unit',
    fields: ['name', 'disable', 'branch'],
    order_by: 'name asc',
    limit_page_length: 0,
  });
  return unwrap<ProductionUnit[]>(res) || [];
}

export const serveKot = (name: string) =>
  call.post('trevo.trevo.api.trevo_kot_display.serve_kot', { name });

export const startKot = (name: string) =>
  call.post('trevo.trevo.api.trevo_kot_display.start_kot', { name });

/** A kitchen step between Ordered and Ready, as set in Settings → Kitchen to table. */
export interface KitchenStep {
  state: string;
  action: string;
  who: 'kitchen' | 'manager';
}

export async function fetchKitchenSteps(): Promise<KitchenStep[]> {
  const r = unwrap<{ steps: KitchenStep[] }>(await call.get('trevo.trevo.api.trevo_kitchen_flow.get_kitchen_flow', {}));
  return r?.steps ?? [];
}

/** Take the ticket's next kitchen step (the Frappe Workflow checks who may). */
export const advanceKot = async (name: string) =>
  unwrap<{ state: string }>(await call.post('trevo.trevo.api.trevo_kitchen_flow.advance_kot', { name }));

/** The next kitchen step for a ticket, or null when only Ready is left. */
export function nextKitchenStep(kot: Kot, steps: KitchenStep[]): KitchenStep | null {
  const current = kot.workflow_state || 'Ordered';
  if (current === 'Ordered') return steps[0] ?? null;
  const i = steps.findIndex((s) => s.state === current);
  return i >= 0 ? (steps[i + 1] ?? null) : null;
}

export const recallKot = (name: string) =>
  call.post('trevo.trevo.api.trevo_kot_display.recall_kot', { name });

export const confirmCancelledKot = (name: string) =>
  call.post('trevo.trevo.api.trevo_kot_display.confirm_cancel_kot', { name });

/** Same as serve / confirm, but the browser finishes the request even if the page is going away. */
export const finishKotOnExit = (name: string, cancelled: boolean) => {
  const method = cancelled ? 'confirm_cancel_kot' : 'serve_kot';
  void fetch(`/api/method/trevo.trevo.api.trevo_kot_display.${method}`, {
    method: 'POST',
    keepalive: true,
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json', 'X-Frappe-CSRF-Token': window.csrf_token ?? '' },
    body: JSON.stringify({ name }),
  });
};

export const notifyDelay = (id: string) =>
  call.post('trevo.trevo.api.trevo_kot_notification.order_delay_notification', { id });

export function errorText(err: unknown, fallback: string): string {
  return parseFrappeError(err, fallback);
}

// ---- helpers shared by the board -------------------------------------------------

export const isCancelType = (t: KotType) => t === 'Cancelled' || t === 'Partially cancelled';

export const isTakeaway = (k: Kot) => !k.restaurant_table || k.table_takeaway === 1;

export function tableLabel(k: Kot): string {
  if (isTakeaway(k)) return 'Takeaway';
  const partners = (k.custom_merged_tables || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  return [k.restaurant_table, ...partners].join(' + ');
}

export function itemQty(item: KotItem, type: KotType): number {
  const q = Number(item.quantity) || 0;
  return isCancelType(type) ? q - (Number(item.cancelled_qty) || 0) : q;
}

/** When the ticket was raised, as epoch ms (server and kitchen share a time zone). */
export function kotStartedAt(k: Kot): number {
  const time = (k.time || '00:00:00').split('.')[0];
  const d = new Date(`${k.date}T${time}`);
  return Number.isNaN(d.getTime()) ? Date.now() : d.getTime();
}

export function orderNumber(k: Kot, daily: boolean): string {
  return daily && k.order_no ? String(k.order_no) : (k.invoice || '').slice(-4);
}
