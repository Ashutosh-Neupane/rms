import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import type { AddProfileValues } from '../components/posprofile/AddProfileForm';
import {
  INVOICE_TIMINGS,
  type CompanyDetails,
  type NamedOption,
  type PosProfileForm,
  type PosProfileOptions,
  type PosProfileRecord,
  type UserOption,
} from '../components/posprofile/profileTypes';

export async function loadProfileOptions(): Promise<PosProfileOptions> {
  const [companies, warehouses, users, payments] = await Promise.all([
    call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', { doctype: 'Company', fields: ['name'] }),
    call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', { doctype: 'Warehouse', fields: ['name'] }),
    call<FrappeResponse<UserOption[]>>('frappe.client.get_list', { doctype: 'User', filters: [['name', 'not in', ['Administrator', 'Guest']]], fields: ['name', 'full_name'] }),
    call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', { doctype: 'Mode of Payment', fields: ['name'] }),
  ]);
  return { companies: companies.message, warehouses: warehouses.message, users: users.message, payments: payments.message };
}

export async function loadProfiles(branchId: string): Promise<PosProfileRecord[]> {
  const list = await call<FrappeResponse<PosProfileRecord[]>>('frappe.client.get_list', {
    doctype: 'POS Profile',
    filters: branchId !== 'all' ? [['branch', '=', branchId]] : [],
    fields: ['name', 'branch', 'company', 'warehouse', 'selling_price_list', 'print_format',
      'custom_enable_discount', 'custom_multiple_cashier_configuration',
      'custom_enable_kot_reprint', 'custom_daily_pos_close', 'custom_edit_order_type',
      'paid_limit', 'table_attention_time', 'custom_reset_order_number_daily', 'disabled'],
    limit: 50,
  });
  return list.message;
}

export async function loadProfileDetails(profileName: string): Promise<{ profile: PosProfileRecord; form: PosProfileForm }> {
  const res = await call<FrappeResponse<PosProfileRecord>>('frappe.client.get', { doctype: 'POS Profile', name: profileName });
  const profile = res.message;
  const form: PosProfileForm = {
    company: profile.company || '',
    warehouse: profile.warehouse || '',
    selling_price_list: profile.selling_price_list || '',
    print_format: profile.print_format || '',
    custom_estimate_print_format: profile.custom_estimate_print_format || '',
    custom_kot_print_format: profile.custom_kot_print_format || '',
    custom_enable_discount: profile.custom_enable_discount || 0,
    custom_enable_kot_reprint: profile.custom_enable_kot_reprint || 0,
    custom_multiple_cashier_configuration: profile.custom_multiple_cashier_configuration || 0,
    custom_daily_pos_close: profile.custom_daily_pos_close || 0,
    custom_edit_order_type: profile.custom_edit_order_type || 0,
    paid_limit: profile.paid_limit || '',
    table_attention_time: profile.table_attention_time || '',
    custom_reset_order_number_daily: profile.custom_reset_order_number_daily || 0,
    custom_sales_invoice_timing: profile.custom_sales_invoice_timing || INVOICE_TIMINGS[0].value,
    applicable_for_users: profile.applicable_for_users || [],
    payments: profile.payments || [],
  };
  return { profile, form };
}

/** The company's currency and cost centre, which a new POS Profile needs. Missing values are left empty. */
async function companyDefaults(company: string): Promise<{ currency: string; costCenter: string }> {
  let currency = '';
  let costCenter = '';
  try {
    const doc = await call<FrappeResponse<CompanyDetails>>('frappe.client.get', { doctype: 'Company', name: company });
    currency = doc.message.default_currency || '';
    costCenter = doc.message.default_cost_center || '';
  } catch (e) {
    console.error('Failed to fetch company details', e);
  }
  if (!costCenter) {
    try {
      const ccList = await call<FrappeResponse<NamedOption[]>>('frappe.client.get_list', {
        doctype: 'Cost Center',
        filters: [['company', '=', company], ['is_group', '=', 0]],
        fields: ['name'],
        limit: 1,
      });
      if (ccList.message.length > 0) costCenter = ccList.message[0].name;
    } catch (e) {
      console.error('Failed to fetch cost center list', e);
    }
  }
  return { currency, costCenter };
}

export async function createProfile(values: AddProfileValues): Promise<void> {
  const defaults = values.company ? await companyDefaults(values.company) : { currency: '', costCenter: '' };
  await call('frappe.client.insert', {
    doc: {
      doctype: 'POS Profile',
      name: values.name,
      pos_profile_name: values.name,
      company: values.company,
      warehouse: values.warehouse,
      branch: values.branch || undefined,
      selling_price_list: values.selling_price_list || 'Standard Selling',
      currency: defaults.currency || undefined,
      cost_center: defaults.costCenter || undefined,
      print_format: values.print_format || undefined,
      custom_kot_naming_series: values.custom_kot_naming_series || undefined,
      applicable_for_users: values.applicable_for_users.filter((u) => u.user).map((u) => ({ user: u.user, default: u.default })),
      payments: values.payments.filter((p) => p.mode_of_payment).map((p) => ({ mode_of_payment: p.mode_of_payment, default: p.default })),
    },
  });
}

/** The form in a fixed shape, used to tell whether anything was changed. */
export function normalizeProfileForm(form: PosProfileForm) {
  return {
    company: form.company || '',
    warehouse: form.warehouse || '',
    selling_price_list: form.selling_price_list || '',
    print_format: form.print_format || '',
    custom_estimate_print_format: form.custom_estimate_print_format || '',
    custom_kot_print_format: form.custom_kot_print_format || '',
    custom_enable_discount: form.custom_enable_discount ? 1 : 0,
    custom_enable_kot_reprint: form.custom_enable_kot_reprint ? 1 : 0,
    custom_multiple_cashier_configuration: form.custom_multiple_cashier_configuration ? 1 : 0,
    custom_daily_pos_close: form.custom_daily_pos_close ? 1 : 0,
    custom_edit_order_type: form.custom_edit_order_type ? 1 : 0,
    paid_limit: form.paid_limit || '',
    table_attention_time: form.table_attention_time || '',
    custom_reset_order_number_daily: form.custom_reset_order_number_daily ? 1 : 0,
    custom_sales_invoice_timing: form.custom_sales_invoice_timing || '',
    applicable_for_users: (form.applicable_for_users || [])
      .filter((user) => user.user)
      .map((user) => ({ user: user.user, default: user.default ? 1 : 0 })),
    payments: (form.payments || [])
      .filter((payment) => payment.mode_of_payment)
      .map((payment) => ({ mode_of_payment: payment.mode_of_payment, default: payment.default ? 1 : 0 })),
  };
}

export async function saveProfile(name: string, form: PosProfileForm): Promise<void> {
  await call('frappe.client.set_value', {
    doctype: 'POS Profile',
    name,
    fieldname: {
      company: form.company,
      warehouse: form.warehouse,
      selling_price_list: form.selling_price_list,
      print_format: form.print_format,
      custom_estimate_print_format: form.custom_estimate_print_format,
      custom_kot_print_format: form.custom_kot_print_format,
      custom_enable_discount: form.custom_enable_discount,
      custom_enable_kot_reprint: form.custom_enable_kot_reprint,
      custom_multiple_cashier_configuration: form.custom_multiple_cashier_configuration,
      custom_daily_pos_close: form.custom_daily_pos_close,
      custom_edit_order_type: form.custom_edit_order_type,
      paid_limit: form.paid_limit,
      table_attention_time: form.table_attention_time,
      custom_reset_order_number_daily: form.custom_reset_order_number_daily,
      custom_sales_invoice_timing: form.custom_sales_invoice_timing,
    },
  });
  if (form.applicable_for_users && form.applicable_for_users.length > 0) {
    await call('frappe.client.set_value', {
      doctype: 'POS Profile',
      name,
      fieldname: { applicable_for_users: form.applicable_for_users.filter((user) => user.user) },
    });
  }
  if (form.payments && form.payments.length > 0) {
    await call('frappe.client.set_value', {
      doctype: 'POS Profile',
      name,
      fieldname: { payments: form.payments.filter((payment) => payment.mode_of_payment) },
    });
  }
}
