import React, { useEffect, useState } from 'react';
import { parseFrappeError } from '@trevo/core';
import { Button, Card, Skeleton, SkeletonCard, showToast } from '@trevo/ui';
import { QrCode } from 'lucide-react';
import { Switch } from '../../components/ui/switch';
import { SettingsHeader } from './SettingsHome';
import { FonepayFields } from '../../components/payments/FonepayFields';
import { WaysToPay } from '../../components/payments/WaysToPay';
import { fonepayIncomplete, fonepayService, toFonepayForm, type FonepayForm, type FonepaySettings } from '../../services/fonepay';

export const PaymentsSettingsPage: React.FC = () => {
  const [saved, setSaved] = useState<FonepaySettings | null>(null);
  const [form, setForm] = useState<FonepayForm | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fonepayService
      .load()
      .then((settings) => {
        setSaved(settings);
        setForm(toFonepayForm(settings));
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

  const set = (patch: Partial<FonepayForm>) => setForm({ ...form, ...patch });
  const missing = fonepayIncomplete(form, saved);

  async function save() {
    if (!form) return;
    setSaving(true);
    try {
      const settings = await fonepayService.save(form);
      setSaved(settings);
      setForm(toFonepayForm(settings));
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

      <WaysToPay fonepayOn={Boolean(saved.enabled)} />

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
              {!saved.enabled && (
                <p className="mt-2 text-sm text-amber-800">
                  Off. To switch it on you need a Fonepay merchant account: ask your bank or Fonepay for the merchant code, API
                  username, password and secret key (and test details to try it first with Test mode).
                </p>
              )}
            </div>
          </div>
          <Switch checked={form.enabled} onCheckedChange={(v: boolean) => set({ enabled: v })} aria-label="Fonepay on or off" />
        </div>

        {form.enabled && <FonepayFields form={form} saved={saved} set={set} />}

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

export default PaymentsSettingsPage;
