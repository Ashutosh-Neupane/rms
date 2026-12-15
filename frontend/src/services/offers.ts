import { call } from '@trevo/core';

const OFFERS = 'trevo.trevo.api.trevo_offers';
const POINTS = 'trevo.trevo.api.trevo_loyalty';

/**
 * percent / amount / price: on chosen dishes.
 * bogo: buy `buy` of a dish, get `get` more of it free. free_dish: buy `buy`, get `get` of `free_dish` free.
 * bill_percent: bills from `min_amount` get `value`% off. bill_free: bills from `min_amount` get `get` of `free_dish` free.
 */
export type OfferKind = 'percent' | 'amount' | 'price' | 'bogo' | 'free_dish' | 'bill_percent' | 'bill_free';

export type Weekday = 'Mon' | 'Tue' | 'Wed' | 'Thu' | 'Fri' | 'Sat' | 'Sun';
export const WEEKDAYS: Weekday[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export interface OfferInput {
  name?: string;
  title: string;
  kind: OfferKind;
  value: number;
  dishes: string[];
  valid_from: string | null;
  valid_upto: string | null;
  min_qty: number;
  buy: number;
  get: number;
  free_dish: string | null;
  min_amount: number;
  days: Weekday[];
  /** HH:MM, both or neither (happy hour). */
  from_time: string | null;
  to_time: string | null;
  /** A code the guest gives the cashier (money-off offers only); empty: the offer is for everyone. */
  coupon: string | null;
  /** How many bills may use the code; 0 = no limit. */
  coupon_uses: number;
}

/** An ERPNext Pricing Rule, as the Offers page shows it. */
export interface Offer extends OfferInput {
  name: string;
  active: boolean;
  coupon_used: number;
}

/** A code typed on the payment screen: the bill's new totals. */
export interface CouponState {
  code: string | null;
  title: string | null;
  grand_total: number;
  discount_amount: number;
}

export const couponService = {
  get: (invoice: string) => get<CouponState>(`${OFFERS}.get_coupon`, { invoice }),
  apply: (invoice: string, code: string) => post<CouponState>(`${OFFERS}.apply_coupon`, { invoice, code }),
  remove: (invoice: string) => post<CouponState>(`${OFFERS}.remove_coupon`, { invoice }),
};

export interface OfferDish {
  item: string;
  item_name: string;
  course: string | null;
  rate: number;
}

/** The company's ERPNext Loyalty Program, as the Guest points page shows it. */
export interface PointsSettings {
  enabled: boolean;
  rupees_per_point: number;
  point_value: number;
  expiry_days: number;
  guests: number;
}

const scope = (branch: string) => (branch && branch !== 'all' ? branch : undefined);
const get = async <T>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.get(method, args)) as { message: T }).message;
const post = async <T>(method: string, args: Record<string, unknown>): Promise<T> =>
  ((await call.post(method, args)) as { message: T }).message;

export const offersService = {
  list: (branch: string) => get<Offer[]>(`${OFFERS}.get_offers`, { branch: scope(branch) }),
  dishes: (branch: string) => get<OfferDish[]>(`${OFFERS}.get_dishes`, { branch: scope(branch) }),
  save: (branch: string, offer: OfferInput) =>
    post<Offer>(`${OFFERS}.save_offer`, { branch: scope(branch), ...offer, dishes: JSON.stringify(offer.dishes), days: JSON.stringify(offer.days) }),
  setActive: (branch: string, name: string, active: boolean) =>
    post<Offer>(`${OFFERS}.set_offer_active`, { branch: scope(branch), name, active: active ? 1 : 0 }),
  remove: (branch: string, name: string) => post<void>(`${OFFERS}.delete_offer`, { branch: scope(branch), name }),
};

export const pointsService = {
  settings: (branch: string) => get<PointsSettings>(`${POINTS}.get_settings`, { branch: scope(branch) }),
  save: (branch: string, values: Omit<PointsSettings, 'guests'>) =>
    post<PointsSettings>(`${POINTS}.save_settings`, { branch: scope(branch), ...values, enabled: values.enabled ? 1 : 0 }),
};
