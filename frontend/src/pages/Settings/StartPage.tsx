import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { parseFrappeError } from '@trevo/core';
import { Button, Card, SkeletonCard, cn, showToast } from '@trevo/ui';
import { AlertTriangle, CheckCircle2 } from 'lucide-react';
import { fetchReadiness, type Readiness } from '../../services/readiness';
import { SettingsHeader } from './SettingsHome';

interface Step {
  group: string;
  title: string;
  why: string;
  action: { label: string; to: string } | null;
}

/** The five things a new restaurant does, in order. Each one is a group of the Ready to open? checks, so the two never disagree. */
const STEPS: Step[] = [
  { group: 'Your restaurant', title: 'Your restaurant', why: 'Your PAN number, your tables and the kitchen where tickets are cooked.', action: { label: 'Open restaurant details', to: '/branch' } },
  { group: 'Menu and stock', title: 'Your menu', why: 'Your dishes with real prices, and recipes so stock and profit are right.', action: { label: 'Import your menu', to: '/settings/import-menu' } },
  { group: 'People', title: 'Your people', why: 'One sign-in for each person: manager, cashier, waiter and kitchen.', action: { label: 'Add staff', to: '/user' } },
  { group: 'Money and the day', title: 'Money', why: 'VAT, the ways guests can pay, and the hour your business day ends.', action: { label: 'Open payments', to: '/settings/payments' } },
  { group: 'The server', title: 'Safe to run', why: 'A recent backup, a secure address for phones and background jobs. Your technician sets these up.', action: null },
];

export const StartPage: React.FC = () => {
  const [data, setData] = useState<Readiness | null>(null);
  const navigate = useNavigate();

  useEffect(() => {
    fetchReadiness()
      .then(setData)
      .catch((e: unknown) => showToast.error(parseFrappeError(e)));
  }, []);

  const steps = STEPS.map((step, i) => {
    const lines = data ? data.lines.filter((l) => l.group === step.group) : [];
    return { ...step, number: i + 1, lines, open: lines.filter((l) => l.status === 'todo') };
  });
  const firstOpen = steps.find((s) => s.open.length > 0);

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <SettingsHeader title="First-day guide" subtitle="Five steps from a new Trevo to your first real day. Do them in order; each one ticks itself off." />
      {data === null ? (
        <SkeletonCard />
      ) : (
        <>
          <ol className="space-y-3">
            {steps.map((s) => {
              const done = s.open.length === 0;
              const current = s === firstOpen;
              return (
                <li key={s.group}>
                  <Card className={cn('p-5', current && 'border-primary-300 ring-2 ring-primary-100')}>
                    <div className="flex items-start gap-4">
                      <span
                        className={cn('flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold', done ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-800')}
                        aria-hidden="true"
                      >
                        {done ? <CheckCircle2 className="h-5 w-5" /> : s.number}
                      </span>
                      <div className="min-w-0 flex-1">
                        <h2 className="text-base font-semibold text-gray-900">
                          Step {s.number}: {s.title} <span className="sr-only">{done ? '(done)' : '(to do)'}</span>
                        </h2>
                        <p className="text-sm text-gray-600">{s.why}</p>
                        {s.open.length > 0 && (
                          <ul className="mt-3 space-y-2">
                            {s.open.map((l) => (
                              <li key={l.id} className="flex items-start gap-2 text-sm text-gray-800">
                                <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                                <span className="flex-1">
                                  <b>{l.title}.</b> {l.detail}
                                </span>
                                {l.to && (
                                  <Button type="button" size="sm" variant="outline" onClick={() => navigate(l.to as string)}>
                                    Fix
                                  </Button>
                                )}
                              </li>
                            ))}
                          </ul>
                        )}
                        {done && <p className="mt-2 text-sm font-medium text-green-700">All done.</p>}
                        {!done && s.action && (
                          <Button type="button" className="mt-4" variant={current ? 'default' : 'outline'} onClick={() => navigate(s.action!.to)}>
                            {s.action.label}
                          </Button>
                        )}
                      </div>
                    </div>
                  </Card>
                </li>
              );
            })}
          </ol>
          {data.ready ? (
            <Card className="flex flex-wrap items-center justify-between gap-3 border-green-300 bg-green-50 p-5">
              <p className="text-base font-semibold text-gray-900">Every step is done. You are ready to open.</p>
              <Button type="button" onClick={() => window.location.assign('/pos')}>
                Open the POS
              </Button>
            </Card>
          ) : (
            <p className="text-sm text-gray-500">
              The full list, with the small things, is in <b>Ready to open?</b> under Settings.
            </p>
          )}
        </>
      )}
    </div>
  );
};

export default StartPage;
