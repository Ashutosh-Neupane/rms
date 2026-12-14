import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

const API = 'trevo.trevo.api.trevo_fonepay';

export interface FonepaySettings {
  enabled: number;
  mode_of_payment: string | null;
  is_test_mode: number;
  qr_validity_minutes: number;
  test_api_url: string | null;
  merchant_code: string | null;
  username: string | null;
  has_password: boolean;
  has_secret_key: boolean;
  profiles: { name: string; has_fonepay: boolean }[];
}

export interface FonepayForm {
  enabled: boolean;
  is_test_mode: boolean;
  qr_validity_minutes: string;
  test_api_url: string;
  merchant_code: string;
  username: string;
  password: string;
  secret_key: string;
}

export const toFonepayForm = (s: FonepaySettings): FonepayForm => ({
  enabled: !!s.enabled,
  is_test_mode: !!s.is_test_mode,
  qr_validity_minutes: String(s.qr_validity_minutes || 5),
  test_api_url: s.test_api_url || '',
  merchant_code: s.merchant_code || '',
  username: s.username || '',
  password: '',
  secret_key: '',
});

/** True when Fonepay is switched on but a credential is still missing (a saved one counts). */
export const fonepayIncomplete = (form: FonepayForm, saved: FonepaySettings): boolean =>
  form.enabled &&
  (!form.merchant_code.trim() || !form.username.trim() || (!saved.has_password && !form.password) || (!saved.has_secret_key && !form.secret_key));

export const fonepayService = {
  async load(): Promise<FonepaySettings> {
    return (await call.get<FrappeResponse<FonepaySettings>>(`${API}.get_settings`)).message;
  },

  async save(form: FonepayForm): Promise<FonepaySettings> {
    const r = await call.post<FrappeResponse<FonepaySettings>>(`${API}.save_settings`, {
      values: JSON.stringify({
        enabled: form.enabled ? 1 : 0,
        is_test_mode: form.is_test_mode ? 1 : 0,
        qr_validity_minutes: parseInt(form.qr_validity_minutes, 10) || 5,
        test_api_url: form.test_api_url.trim(),
        merchant_code: form.merchant_code.trim(),
        username: form.username.trim(),
        password: form.password,
        secret_key: form.secret_key,
      }),
    });
    return r.message;
  },
};
