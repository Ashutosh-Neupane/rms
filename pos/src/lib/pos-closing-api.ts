/**
 * Closing a till session.
 *
 * Main / single cashier: `trevo.trevo.api.trevo_closing` works out what should be in the till
 * and creates the POS Closing Entry. Sub-cashier (several cashiers on one till): the
 * Sub POS Closing document.
 */
import { call, db } from '@trevo/core';

export interface OpenPosOpeningEntry {
  name: string;
  period_start_date: string;
  user: string;
  pos_profile: string;
}

export interface ClosingPayment {
  mode_of_payment: string;
  opening_amount: number;
  /** Opening cash plus what was paid in this mode. */
  expected_amount: number;
}

export interface ClosingSummary {
  bills: number;
  /** How many of `bills` are refunds (credit notes). */
  refunds?: number;
  grand_total: number;
  net_total: number;
  total_qty?: number;
  unpaid_orders: number;
  unpaid_total: number;
  payments: ClosingPayment[];
}

export interface ClosingStatus {
  name: string;
  status: string;
  error: string | null;
  /** Unpaid orders cancelled when the day was closed (they can be brought back). */
  cancelled_orders?: number;
}

export interface LastSweep {
  closing: string;
  closed_at: string;
  orders: number;
  total: number;
}

/** The last closing of this till that cancelled unpaid orders, if it can still be undone. */
export async function getLastSweep(): Promise<LastSweep | null> {
  const response = await call.get<{ message?: LastSweep | null }>('trevo.trevo.api.trevo_closing.get_last_sweep');
  return response.message ?? null;
}

export interface ReopenResult {
  restored: string[];
  skipped: string[];
}

/** Undo the cancelling of the unpaid orders of a closing: they are open again, their tables busy again. */
export async function reopenCancelledOrders(closingEntry: string): Promise<ReopenResult> {
  const response = await call.post<{ message: ReopenResult }>('trevo.trevo.api.trevo_closing.reopen_cancelled_orders', {
    pos_closing_entry: closingEntry,
  });
  return response.message;
}

interface SubCashierInvoice {
  grand_total: number;
  net_total: number;
  total_qty: number;
  change_amount: number;
  account_for_change_amount: string;
  payments: { mode_of_payment: string; amount: number; account: string }[];
}

export async function getOpenPosOpeningEntries(posProfile: string): Promise<OpenPosOpeningEntry[]> {
  const response = await call.get<{ message: OpenPosOpeningEntry[] }>(
    'trevo.trevo_pos.api.get_open_pos_opening_entries',
    { pos_profile: posProfile }
  );
  return response.message;
}

export async function getClosingSummary(openingEntry: string): Promise<ClosingSummary> {
  const response = await call.get<{ message: ClosingSummary }>('trevo.trevo.api.trevo_closing.get_closing_summary', {
    pos_opening_entry: openingEntry,
  });
  return response.message;
}

export async function closeSession(
  openingEntry: string,
  counted: Record<string, number>,
  bills: number
): Promise<ClosingStatus> {
  const response = await call.post<{ message: ClosingStatus }>('trevo.trevo.api.trevo_closing.close_session', {
    pos_opening_entry: openingEntry,
    counted,
    bills,
  });
  return response.message;
}

/** Waits while ten or more bills are posted in the background. Gives up after about 2 minutes. */
export async function waitForPosting(closing: ClosingStatus): Promise<ClosingStatus> {
  let current = closing;
  for (let i = 0; i < 60 && current.status === 'Queued'; i++) {
    await new Promise((resolve) => setTimeout(resolve, 2000));
    const response = await call.get<{ message: ClosingStatus }>('trevo.trevo.api.trevo_closing.get_closing_status', {
      name: closing.name,
    });
    current = response.message;
  }
  return current;
}

/** The sub-cashier's own bills and what should be in their drawer. */
export async function getSubCashierSummary(entry: OpenPosOpeningEntry, end: string): Promise<ClosingSummary> {
  const [response, opening] = await Promise.all([
    call.get<{ message: SubCashierInvoice[] }>('trevo.trevo.doctype.sub_pos_closing.sub_pos_closing.get_pos_invoices', {
      start: entry.period_start_date,
      end,
      pos_profile: entry.pos_profile,
      user: entry.user,
    }),
    db.getDoc<{ balance_details?: { mode_of_payment: string; opening_amount: number }[] }>(
      'POS Opening Entry',
      entry.name
    ),
  ]);

  const payments = new Map<string, ClosingPayment>();
  for (const row of opening.balance_details ?? []) {
    const amount = Number(row.opening_amount) || 0;
    payments.set(row.mode_of_payment, {
      mode_of_payment: row.mode_of_payment,
      opening_amount: amount,
      expected_amount: amount,
    });
  }

  let grandTotal = 0;
  let netTotal = 0;
  let totalQty = 0;
  for (const invoice of response.message) {
    grandTotal += Number(invoice.grand_total) || 0;
    netTotal += Number(invoice.net_total) || 0;
    totalQty += Number(invoice.total_qty) || 0;
    // Change is given once per bill, from the first payment on the change account.
    let change = Number(invoice.change_amount) || 0;
    for (const payment of invoice.payments ?? []) {
      let amount = Number(payment.amount) || 0;
      if (change && payment.account === invoice.account_for_change_amount) {
        amount -= change;
        change = 0;
      }
      const row = payments.get(payment.mode_of_payment) ?? {
        mode_of_payment: payment.mode_of_payment,
        opening_amount: 0,
        expected_amount: 0,
      };
      row.expected_amount += amount;
      payments.set(payment.mode_of_payment, row);
    }
  }

  return {
    bills: response.message.length,
    grand_total: grandTotal,
    net_total: netTotal,
    total_qty: totalQty,
    unpaid_orders: 0,
    unpaid_total: 0,
    payments: [...payments.values()],
  };
}

/** Creates the Sub POS Closing already submitted, so a refused attempt leaves no draft. */
export async function closeSubCashierSession(
  entry: OpenPosOpeningEntry,
  end: string,
  summary: ClosingSummary,
  counted: Record<string, number>
): Promise<void> {
  await db.createDoc('Sub POS Closing', {
    docstatus: 1,
    pos_profile: entry.pos_profile,
    pos_opening_entry: entry.name,
    user: entry.user,
    period_start_date: entry.period_start_date,
    period_end_date: end,
    grand_total: summary.grand_total,
    net_total: summary.net_total,
    total_quantity: summary.total_qty ?? 0,
    payment_reconciliation: summary.payments.map((row) => ({
      ...row,
      closing_amount: counted[row.mode_of_payment] ?? 0,
      difference: (counted[row.mode_of_payment] ?? 0) - row.expected_amount,
    })),
  });
}
