export interface PosProfileRecord {
  name: string;
  branch?: string;
  company?: string;
  warehouse?: string;
  selling_price_list?: string;
  print_format?: string;
  custom_estimate_print_format?: string;
  custom_kot_print_format?: string;
  custom_enable_discount?: number;
  custom_multiple_cashier_configuration?: number;
  custom_enable_kot_reprint?: number;
  custom_daily_pos_close?: number;
  custom_edit_order_type?: number;
  paid_limit?: number;
  table_attention_time?: number;
  custom_reset_order_number_daily?: number;
  custom_sales_invoice_timing?: string;
  disabled?: number;
  applicable_for_users?: ApplicableUser[];
  payments?: PaymentMode[];
}

export interface PaymentMode {
  mode_of_payment?: string;
  default?: number;
}

export interface ApplicableUser {
  name?: string;
  user?: string;
  default?: number;
}

export interface PosProfileForm {
  company: string;
  warehouse: string;
  selling_price_list: string;
  print_format: string;
  custom_estimate_print_format: string;
  custom_kot_print_format: string;
  custom_enable_discount: number;
  custom_enable_kot_reprint: number;
  custom_multiple_cashier_configuration: number;
  custom_daily_pos_close: number;
  custom_edit_order_type: number;
  paid_limit: number | string;
  table_attention_time: number | string;
  custom_reset_order_number_daily: number;
  custom_sales_invoice_timing: string;
  applicable_for_users: ApplicableUser[];
  payments: PaymentMode[];
}

export interface NamedOption {
  name: string;
}

export interface UserOption extends NamedOption {
  full_name?: string;
}

export interface CompanyDetails extends NamedOption {
  default_currency?: string;
  default_cost_center?: string;
}

export interface PosProfileOptions {
  companies: NamedOption[];
  warehouses: NamedOption[];
  users: UserOption[];
  payments: NamedOption[];
}

export type DetailTab = 'details' | 'print_settings' | 'users_payments';
export type PosProfileFlagKey =
  | 'custom_enable_discount'
  | 'custom_enable_kot_reprint'
  | 'custom_multiple_cashier_configuration'
  | 'custom_daily_pos_close'
  | 'custom_edit_order_type'
  | 'custom_reset_order_number_daily';

/** POS Profile.custom_sales_invoice_timing — see trevo/trevo/api/trevo_invoicing.py */
export const INVOICE_TIMINGS = [
  {
    value: 'Right after payment',
    title: 'Right after payment',
    hint: 'Each paid bill becomes a Sales Invoice within seconds. Accounts, stock and IRD sync stay live. Best for VAT-registered restaurants.',
  },
  {
    value: 'At day close',
    title: 'At day close',
    hint: 'Bills are merged into Sales Invoices when the cashier closes the till.',
  },
];

export const createEmptyProfileForm = (): PosProfileForm => ({
  company: '',
  warehouse: '',
  selling_price_list: '',
  print_format: '',
  custom_estimate_print_format: '',
  custom_kot_print_format: '',
  custom_enable_discount: 0,
  custom_enable_kot_reprint: 0,
  custom_multiple_cashier_configuration: 0,
  custom_daily_pos_close: 0,
  custom_edit_order_type: 0,
  paid_limit: '',
  table_attention_time: '',
  custom_reset_order_number_daily: 0,
  custom_sales_invoice_timing: INVOICE_TIMINGS[0].value,
  applicable_for_users: [],
  payments: [],
});
