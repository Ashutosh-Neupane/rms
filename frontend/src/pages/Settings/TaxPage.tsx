import React, { useEffect, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Card, Input, Select, SelectItem, SkeletonCard, showToast } from '@trevo/ui';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_tax';
type Mode = 'off' | 'included' | 'added';
interface TaxSettings {
  mode: Mode;
  rate: number;
  template: string | null;
}

const HELP: Record<Mode, string> = {
  off: 'No tax on new bills.',
  included: 'Prices already include VAT. The bill shows how much of the total is VAT.',
  added: 'VAT is added on top of the prices at billing.',
};

export const TaxPage: React.FC = () => {
  const [saved, setSaved] = useState<TaxSettings | null>(null);
  const [mode, setMode] = useState<Mode>('included');
  const [rate, setRate] = useState('13');
  const [busy, setBusy] = useState(false);

  const apply = (s: TaxSettings) => {
    setSaved(s);
    setMode(s.mode);
    if (s.mode !== 'off') setRate(String(s.rate));
  };

  useEffect(() => {
    call
      .get<FrappeResponse<TaxSettings>>(`${API}.get_tax_settings`)
      .then((r) => apply(r.message))
      .catch((e: unknown) => showToast.error(parseFrappeError(e)));
  }, []);

  async function save() {
    setBusy(true);
    try {
      const r = await call.post<FrappeResponse<TaxSettings>>(`${API}.save_tax_settings`, { mode, rate: Number(rate) || 0 });
      apply(r.message);
      showToast.success('Saved. New orders use this.');
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="Tax (VAT)" subtitle="How VAT works on your bills." />
      {saved === null ? (
        <SkeletonCard />
      ) : (
        <Card className="space-y-4 p-5">
          <div className="space-y-1.5">
            <label htmlFor="tax-mode" className="block font-semibold text-gray-900">VAT is</label>
            <Select id="tax-mode" value={mode} onValueChange={(v) => setMode(v as Mode)} className="sm:max-w-xs">
              <SelectItem value="included">Included in prices</SelectItem>
              <SelectItem value="added">Added on top</SelectItem>
              <SelectItem value="off">Off</SelectItem>
            </Select>
            <p className="text-sm text-gray-500">{HELP[mode]}</p>
          </div>
          {mode !== 'off' && (
            <div className="space-y-1.5">
              <label htmlFor="tax-rate" className="block font-semibold text-gray-900">VAT rate (%)</label>
              <Input id="tax-rate" type="number" inputMode="decimal" min="0" max="30" step="0.01" value={rate} onChange={(e) => setRate(e.target.value)} className="sm:max-w-[10rem]" />
              <p className="text-sm text-gray-500">Nepal VAT is 13%.</p>
            </div>
          )}
          <p className="text-sm text-gray-500">Bills already made keep the tax they had. Only new orders change.</p>
          <Button onClick={() => void save()} disabled={busy}>Save</Button>
        </Card>
      )}
    </div>
  );
};

export default TaxPage;
