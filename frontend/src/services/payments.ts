import { call } from '@trevo/core';

const API = 'trevo.trevo.api.trevo_payments';

/** One way to pay at the till: an ERPNext Mode of Payment on the billing counters. */
export interface PaymentMethod {
  name: string;
  /** On every active billing counter. */
  on: boolean;
  /** The billing counters it is on. */
  tills: string[];
  cash: boolean;
  suggested: boolean;
}

export interface PaymentMethods {
  methods: PaymentMethod[];
  tills: string[];
  fonepay: { on: boolean; tills: string[] };
  /** Every billing counter lets a named guest pay later. */
  pay_later: boolean;
}

/** A guest who owes money from pay-later bills. */
export interface GuestAccount {
  customer: string;
  customer_name: string;
  mobile: string | null;
  owed: number;
  /** Part already in a Sales Invoice, so it can be collected now. */
  can_collect: number;
  bills: { kind: 'Sales Invoice' | 'POS Invoice'; name: string; date: string; outstanding: number }[];
}

export const paymentMethodsService = {
  load: async () => ((await call.get(`${API}.get_payment_methods`)) as { message: PaymentMethods }).message,
  set: async (name: string, on: boolean) =>
    ((await call.post(`${API}.set_payment_method`, { name, on: on ? 1 : 0 })) as { message: PaymentMethods }).message,
  setPayLater: async (on: boolean) =>
    ((await call.post(`${API}.set_pay_later`, { on: on ? 1 : 0 })) as { message: PaymentMethods }).message,
};

const scope = (branch: string) => (branch && branch !== 'all' ? branch : undefined);

export const guestAccountsService = {
  list: async (branch: string) =>
    ((await call.get(`${API}.get_guest_accounts`, { branch: scope(branch) })) as { message: GuestAccount[] }).message,
  receive: async (branch: string, customer: string, amount: number, mode_of_payment: string) =>
    (
      (await call.post(`${API}.receive_payment`, { branch: scope(branch), customer, amount, mode_of_payment })) as {
        message: { payment_entry: string; accounts: GuestAccount[] };
      }
    ).message,
};
