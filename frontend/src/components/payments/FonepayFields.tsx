import { CheckCircle2, ShieldCheck } from 'lucide-react';
import { Input } from '@trevo/ui';
import { Switch } from '../ui/switch';
import type { FonepayForm, FonepaySettings } from '../../services/fonepay';

interface Props {
  form: FonepayForm;
  saved: FonepaySettings;
  set: (patch: Partial<FonepayForm>) => void;
}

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

/** Credentials, QR validity, test mode and the tills that offer Fonepay. */
export const FonepayFields: React.FC<Props> = ({ form, saved, set }) => (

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
      {form.is_test_mode && (
        <div className="sm:col-span-2">
          <Field label="Test server address" id="fp-test-url" hint="Fonepay gives this with the test account. It must start with https://">
            <Input id="fp-test-url" type="url" inputMode="url" autoComplete="off" value={form.test_api_url} onChange={(e) => set({ test_api_url: e.target.value })} />
          </Field>
        </div>
      )}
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
);
