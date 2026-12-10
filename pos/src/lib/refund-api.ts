import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

export interface RefundItemOption {
  name: string;
  item_name: string;
  qty: number;
}

export interface RefundManagerOption {
  user: string;
  full_name: string;
}

export interface RefundOptions {
  items: RefundItemOption[];
  managers: RefundManagerOption[];
  cash_available: boolean;
  original_available: boolean;
}

export interface RefundItemSelection {
  name: string;
  qty: number;
}

export interface RefundPreview {
  refund_amount: number;
}

export interface CreateRefundResponse {
  return_invoice: string;
  refund_amount: number;
}

export async function getRefundOptions(invoice: string): Promise<RefundOptions> {
  const response = await call.get<FrappeResponse<RefundOptions>>(
    'trevo.trevo.api.trevo_refunds.get_refund_options',
    { invoice },
  );
  return response.message;
}

export async function previewRefund(
  invoice: string,
  items: RefundItemSelection[],
): Promise<RefundPreview> {
  const response = await call.post<FrappeResponse<RefundPreview>>(
    'trevo.trevo.api.trevo_refunds.preview_refund',
    { invoice, items },
  );
  return response.message;
}

export async function createRefund(payload: {
  invoice: string;
  items: RefundItemSelection[];
  reason: string;
  refund_method: 'cash' | 'original';
  manager: string;
  pin: string;
}): Promise<CreateRefundResponse> {
  const response = await call.post<FrappeResponse<CreateRefundResponse>>(
    'trevo.trevo.api.trevo_refunds.create_refund',
    payload,
  );
  return response.message;
}
