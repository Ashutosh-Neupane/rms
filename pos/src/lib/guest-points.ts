import { call } from '@trevo/core';

/** A guest's points in ERPNext's Loyalty Program. Zero for the walk-in guest or when points are off. */
export interface GuestPoints {
  enabled: boolean;
  points: number;
  /** Rupees one point is worth. */
  point_value: number;
  /** Rupees all the points are worth. */
  amount: number;
  /** A named guest, not the walk-in record. */
  named: boolean;
  /** This counter lets a named guest pay later. */
  pay_later: boolean;
}

export async function getGuestPoints(customer: string, posProfile: string): Promise<GuestPoints | null> {
  if (!customer || !posProfile) return null;
  const r = await call.get<{ message: GuestPoints }>('trevo.trevo.api.trevo_loyalty.get_guest_points', {
    customer,
    pos_profile: posProfile,
  });
  return r.message;
}
