import React, { useEffect, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Card, Input, Skeleton, SkeletonCard, showToast } from '@trevo/ui';
import { CheckCircle2, QrCode, ShieldCheck } from 'lucide-react';
import { Switch } from '../../components/ui/switch';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_fonepay';

interface FonepaySettings {
  enabled: number;
  mode_of_payment: string | null;
  is_test_mode: number;
  qr_validity_minutes: number;
  merchant_code: string | null;
  username: string | null;
  has_password: boolean;
  has_secret_key: boolean;
  profiles: { name: string; has_fonepay: boolean }[];
}

interface Form {
  enabled: boolean;
  is_test_mode: boolean;
  qr_validity_minutes: string;
  merchant_code: string;
  username: string;
  password: string;
  secret_key: string;
}

const toForm = (s: FonepaySettings): Form => ({
  enabled: !!s.enabled,
  is_test_mode: !!s.is_test_mode,
  qr_validity_minutes: String(s.qr_validity_minutes || 5),
  merchant_code: s.merchant_code || '',
  username: s.username || '',
  password: '',
  secret_key: '',
});

export const PaymentsSettingsPage: React.FC = () => {
  const [saved, setSaved] = useState<FonepaySettings | null>(null);
  const [form, setForm] = useState<Form | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    call
      .get<FrappeResponse<FonepaySettings>>(`${API}.get_settings`)
      .then((r) => {
        setSaved(r.message);
        setForm(toForm(r.message));
      })
      .catch((e: unknown) => showToast.error(parseFrappeError(e)));
  }, []);

  if (!form || !saved) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <Skeleton className="h-8 w-40" />
        <SkeletonCard />
        <SkeletonCard />
      </div>
    );
  }

  const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
  const missing =
    form.enabled &&
    (!form.merchant_code.trim() || !form.username.trim() || (!saved.has_password && !form.password) || (!saved.has_secret_key && !form.secret_key));

  async function save() {
    if (!form) return;
    setSaving(true);
    try {
      const r = await call.post<FrappeResponse<FonepaySettings>>(`${API}.save_settings`, {
        values: JSON.stringify({
          enabled: form.enabled ? 1 : 0,
          is_test_mode: form.is_test_mode ? 1 : 0,
          qr_validity_minutes: parseInt(form.qr_validity_minutes, 10) || 5,
          merchant_code: form.merchant_code.trim(),
          username: form.username.trim(),
          password: form.password,
          secret_key: form.secret_key,
        }),
      });
      setSaved(r.message);
      setForm(toForm(r.message));
      showToast.success('Payment settings saved');
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="Payments" subtitle="How guests can pay at the counter besides cash." />

      <Card className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div className="flex gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-semibold text-gray-900">Fonepay dynamic QR</h2>
              <p className="mt-0.5 text-sm text-gray-500">
                The POS shows a QR with the exact bill amount. The bill settles by itself when Fonepay confirms the payment.
              </p>
            </div>
          </div>
          <Switch checked={form.enabled} onCheckedChange={(v: boolean) => set({ enabled: v })} aria-label="Fonepay on or off" />
        </div>

        {form.enabled && (
          <div className="mt-5 space-y-4 border-t pt-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Merchant code" id="fp-merchant">
                <Input id="fp-merchant" value={form.merchant_code} onChange={(e) => set({ merchant_code: e.target.value })} />
              </Field>
              <Field label="API username" id="fp-user">
                <Input id="fp-user" autoComplete="off" value={form.username} onChange={(e) => set({ username: e.target.value })} />
              </Field>
              <Field label="API password" id="fp-pass" hint={saved.has_password ? 'Saved. Leave blank to keep it.' : undefined}>
                <Input
                  id="fp-pass"
                  type="password"
                  autoComplete="new-password"
                  placeholder={saved.has_password ? '••••••••' : ''}
                  value={form.password}
                  onChange={(e) => set({ password: e.target.value })}
                />
              </Field>
              <Field label="Secret key" id="fp-secret" hint={saved.has_secret_key ? 'Saved. Leave blank to keep it.' : undefined}>
                <Input
                  id="fp-secret"
                  type="password"
                  autoComplete="new-password"
                  placeholder={saved.has_secret_key ? '••••••••' : ''}
                  value={form.secret_key}
                  onChange={(e) => set({ secret_key: e.target.value })}
                />
              </Field>
              <Field label="QR valid for" id="fp-valid">
                <div className="relative">
                  <Input
                    id="fp-valid"
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={form.qr_validity_minutes}
                    onChange={(e) => set({ qr_validity_minutes: e.target.value })}
                    className="pr-12"
                  />
                  <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">min</span>
                </div>
              </Field>
              <label className="flex items-center justify-between gap-3 rounded-lg border px-3 py-2 sm:mt-6">
                <span className="text-sm text-gray-700">
                  Test mode
                  <span className="block text-xs text-gray-500">
                    Uses Fonepay's developer server. It still needs your Fonepay test merchant credentials.
                  </span>
                </span>
                <Switch checked={form.is_test_mode} onCheckedChange={(v: boolean) => set({ is_test_mode: v })} aria-label="Test mode" />
              </label>
            </div>

            <p className="flex items-start gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
              <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-primary-600" />
              Both test and live mode need a merchant code, API username, password, and secret key. The password and secret key are stored
              encrypted and are never shown again. Test mode does not simulate a payment; the POS only marks a bill paid after Fonepay confirms it.
            </p>

            {saved.enabled ? (
              <div>
                <p className="text-xs font-medium text-gray-600">Offered at these tills</p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {saved.profiles.map((p) => (
                    <span
                      key={p.name}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs ${
                        p.has_fonepay ? 'bg-primary-50 text-primary-800' : 'bg-gray-100 text-gray-500'
                      }`}
                    >
                      {p.has_fonepay && <CheckCircle2 className="h-3.5 w-3.5" />}
                      {p.name}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <Button onClick={save} disabled={saving || !!missing}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        </div>
        {missing && (
          <p className="mt-2 text-right text-xs text-amber-700">
            Enter the merchant code, API username, password, and secret key to switch on Fonepay. Use the test account details when Test mode is on.
          </p>
        )}
      </Card>
    </div>
  );
};

function Field({ label, id, hint, children }: { label: string; id: string; hint?: string; children: React.ReactNode }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-sm font-medium text-gray-700">
        {label}
      </label>
      {children}
      {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
    </div>
  );
}

export default PaymentsSettingsPage;
