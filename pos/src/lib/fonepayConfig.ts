import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

const API = 'trevo.trevo.api.trevo_fonepay';

export interface FonepayConfig {
  enabled: number;
  mode_of_payment: string | null;
}

let configPromise: Promise<FonepayConfig> | null = null;

/** Fonepay on/off and its payment mode, fetched once per page load. */
export function getFonepayConfig(): Promise<FonepayConfig> {
  configPromise ??= call
    .get<FrappeResponse<FonepayConfig>>(`${API}.get_config`)
    .then((r) => r.message)
    .catch(() => {
      configPromise = null;
      return { enabled: 0, mode_of_payment: null };
    });
  return configPromise;
}
