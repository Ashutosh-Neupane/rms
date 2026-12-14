import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import type { AggregatorSetting } from '../components/aggregators/AggregatorParts';

interface BranchAggregatorData {
  custom_aggregator_settings?: AggregatorSetting[];
}

function isDuplicateEntryError(error: unknown): boolean {
  if (typeof error !== 'object' || error === null) return false;
  const record = error as Record<string, unknown>;
  const response = record.responseJSON;
  const responseRecord = typeof response === 'object' && response !== null ? (response as Record<string, unknown>) : {};
  const errorType = record.exc_type ?? responseRecord.exc_type;
  return errorType === 'DuplicateEntryError' || parseFrappeError(error, '').toLowerCase().includes('already exists');
}

/** Creates the record, or does nothing when it is already there. */
async function insertIfMissing(doc: Record<string, unknown>): Promise<void> {
  try {
    await call('frappe.client.insert', { doc });
  } catch (error: unknown) {
    if (!isDuplicateEntryError(error)) throw error;
  }
}

async function defaultCurrency(): Promise<string> {
  try {
    const res = await call<FrappeResponse<string>>('frappe.client.get_single_value', { doctype: 'Global Defaults', field: 'default_currency' });
    return res.message || 'NPR';
  } catch {
    return 'NPR';
  }
}

export const aggregatorService = {
  /** A delivery app needs a customer to bill, a price list and a way of payment. Make the missing ones. */
  async ensureRecords(name: string): Promise<void> {
    await insertIfMissing({ doctype: 'Customer', customer_name: name, customer_group: 'Commercial', territory: 'All Territories' });
    await insertIfMissing({ doctype: 'Price List', price_list_name: name, selling: 1, currency: await defaultCurrency() });
    await insertIfMissing({ doctype: 'Mode of Payment', mode_of_payment: name, type: 'Bank' });
  },

  async ensureCustomer(name: string): Promise<void> {
    await insertIfMissing({ doctype: 'Customer', customer_name: name, customer_group: 'Commercial', territory: 'All Territories' });
  },

  async list(branch: string): Promise<AggregatorSetting[]> {
    const res = await call<FrappeResponse<BranchAggregatorData>>('frappe.client.get', { doctype: 'Branch', name: branch });
    return [...(res.message.custom_aggregator_settings || [])];
  },

  async save(branch: string, settings: AggregatorSetting[]): Promise<void> {
    await call('frappe.client.set_value', { doctype: 'Branch', name: branch, fieldname: { custom_aggregator_settings: settings } });
  },
};
