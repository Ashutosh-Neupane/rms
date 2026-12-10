import { call, parseFrappeError } from '@trevo/core';

export interface Aggregator {
  customer: string;
}

export interface GetAggregatorsResponse {
  message: Aggregator[];
}

export async function getAggregators(): Promise<Aggregator[]> {
  try {
    const response = await call.get<GetAggregatorsResponse>(
      'trevo.trevo_pos.api.getAggregator'
    );
    return response.message;
  } catch (error) {
    console.error('Failed to fetch aggregators:', error);
    throw new Error(parseFrappeError(error, 'Could not load the delivery partners.'));
  }
} 