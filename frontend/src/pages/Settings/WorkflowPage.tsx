import React, { useEffect, useState } from 'react';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Button, Card, SkeletonCard, Switch, cn, showToast } from '@trevo/ui';
import { SettingsHeader } from './SettingsHome';

const API = 'trevo.trevo.api.trevo_workflow';

interface Workflow {
  preset: string;
  notify_waiter: number;
  track_delivery: number;
  serve_before_payment: number;
}

const PRESETS: { name: string; text: string }[] = [
  { name: 'Simple cafe', text: 'The kitchen taps Ready and the waiter is told. Nothing else to confirm.' },
  { name: 'Restaurant', text: 'The waiter is told, then taps when the food is on the table.' },
  { name: 'Hotel strict', text: 'As Restaurant, and a bill can be paid only after the food is served.' },
];

const SWITCHES: { key: 'notify_waiter' | 'track_delivery' | 'serve_before_payment'; label: string; hint: string }[] = [
  { key: 'notify_waiter', label: 'Tell the waiter when the kitchen marks Ready', hint: 'A message and sound on the waiter phone.' },
  { key: 'track_delivery', label: 'Waiter confirms the food reached the table', hint: 'Shows "Ready · tap when served" until the waiter taps it.' },
  { key: 'serve_before_payment', label: 'Payment only after the food is served', hint: 'Needs the confirmation above.' },
];

export const WorkflowPage: React.FC = () => {
  const [wf, setWf] = useState<Workflow | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    call
      .get<FrappeResponse<Workflow>>(`${API}.get_workflow`)
      .then((r) => setWf(r.message))
      .catch((e: unknown) => showToast.error(parseFrappeError(e)));
  }, []);

  async function save(body: Record<string, string | number>) {
    setBusy(true);
    try {
      const r = await call.post<FrappeResponse<Workflow>>(`${API}.save_workflow`, body);
      setWf(r.message);
      showToast.success('Saved');
    } catch (e) {
      showToast.error(parseFrappeError(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="Kitchen to table" subtitle="How strict the steps are between the kitchen and the guest." />
      {wf === null ? (
        <SkeletonCard />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Preset">
            {PRESETS.map((p) => {
              const on = wf.preset === p.name;
              return (
                <Button
                  key={p.name}
                  variant="ghost"
                  type="button"
                  role="radio"
                  aria-checked={on}
                  disabled={busy}
                  onClick={() => void save({ preset: p.name })}
                  className={cn(
                    'h-auto flex-col items-start justify-start whitespace-normal rounded-xl border p-4 text-start font-normal',
                    on ? 'border-primary bg-primary-50' : 'border-border bg-card hover:bg-muted/60',
                  )}
                >
                  <span className="block font-semibold text-gray-900">{p.name}</span>
                  <span className="mt-1 block text-sm text-gray-600">{p.text}</span>
                </Button>
              );
            })}
          </div>
          <Card className="divide-y divide-border p-0">
            {SWITCHES.map((s) => (
              <div key={s.key} className="flex items-center gap-4 px-4 py-3.5">
                <div className="min-w-0 flex-1">
                  <p id={`wf-${s.key}`} className="font-medium text-gray-900">{s.label}</p>
                  <p className="text-sm text-gray-500">{s.hint}</p>
                </div>
                <Switch
                  aria-labelledby={`wf-${s.key}`}
                  checked={!!wf[s.key]}
                  disabled={busy}
                  onCheckedChange={(v) =>
                    void save({
                      preset: 'Custom',
                      notify_waiter: wf.notify_waiter,
                      track_delivery: wf.track_delivery,
                      serve_before_payment: wf.serve_before_payment,
                      [s.key]: v ? 1 : 0,
                    })
                  }
                />
              </div>
            ))}
          </Card>
          <p className="text-sm text-gray-500">Current: {wf.preset}. Changes apply to new kitchen tickets and new payments.</p>
          <Button variant="outline" onClick={() => void save({ preset: 'Restaurant' })} disabled={busy}>
            Reset to Restaurant
          </Button>
        </>
      )}
    </div>
  );
};

export default WorkflowPage;
