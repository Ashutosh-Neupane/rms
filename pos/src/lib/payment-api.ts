import { call } from '@trevo/core';

interface PaymentMode {
  mode_of_payment: string;
  opening_amount: number;
}

interface PaymentModeResponse {
  message: PaymentMode[];
}

export const getPaymentModes = async (): Promise<string[]> => {
  // Asked fresh each time the payment screen opens (one small request), so a way to pay the manager
  // switches on shows at once, without staff closing the tab.
  try {
    const response = await call.get<PaymentModeResponse>("trevo.trevo_pos.api.getModeOfPayment");
    return response.message.map((mode: PaymentMode) => mode.mode_of_payment);
  } catch (error) {
    console.error('Failed to fetch payment modes:', error);
    throw error;
  }
}; 
/** Payment methods that are real cash: only these can give change. */
export const getCashModes = async (): Promise<string[]> => {
  const response = await call.get<{ message: { mode_of_payment: string; type?: string }[] }>(
    "trevo.trevo_pos.api.getModeOfPayment"
  );
  return response.message.filter((mode) => mode.type === "Cash").map((mode) => mode.mode_of_payment);
};
