import { useCallback, useEffect, useState } from 'react';
import {
  Button,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  Spinner,
  showToast,
} from '@trevo/ui';
import { call, formatCurrency, parseFrappeError } from '@trevo/core';
import { t } from '../i18n';
import { usePOSStore } from '../store/pos-store';
import { useRootStore } from '../store/root-store';
import ClosingPaymentList from './ClosingPaymentList';
import ChecklistGateDialog from './ChecklistGateDialog';
import { getChecklist } from '../lib/checklist-api';
import {
  closeSession,
  closeSubCashierSession,
  getClosingSummary,
  getOpenPosOpeningEntries,
  getSubCashierSummary,
  reopenCancelledOrders,
  waitForPosting,
  type ClosingSummary,
  type OpenPosOpeningEntry,
} from '../lib/pos-closing-api';

interface POSClosingDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called once the session is closed and the Closing checklist is done or skipped. */
  onClosingSubmitted?: () => void | Promise<void>;
  /** Close this session (e.g. one left open from a previous day) instead of the user's own. */
  openingEntryName?: string;
  /** The counter of that session, when it is not the counter of this screen. */
  openingProfileName?: string;
}

interface Session {
  entry: OpenPosOpeningEntry;
  isSubCashier: boolean;
  end: string;
  summary: ClosingSummary;
}

type Step = 'count' | 'confirm' | 'closing' | 'posting' | 'swept' | 'checklist';

const pad = (value: number) => String(value).padStart(2, '0');

/** 'YYYY-MM-DD HH:mm:ss', the format the server expects. */
const formatDateTime = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
  `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;

const formatStart = (value: string) =>
  new Date(value.replace(' ', 'T')).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  });

/** Nothing went in or out of these, so there is nothing to count. */
const prefillUnused = (summary: ClosingSummary): Record<string, string> =>
  Object.fromEntries(
    summary.payments
      .filter((row) => !row.opening_amount && !row.expected_amount)
      .map((row) => [row.mode_of_payment, '0'])
  );

const POSClosingDialog = ({ open, onOpenChange, onClosingSubmitted, openingEntryName, openingProfileName }: POSClosingDialogProps) => {
  const { posProfile } = usePOSStore();
  const { user } = useRootStore();

  const [session, setSession] = useState<Session | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [counted, setCounted] = useState<Record<string, string>>({});
  const [step, setStep] = useState<Step>('count');
  const [swept, setSwept] = useState<{ closing: string; count: number } | null>(null);
  const [restoring, setRestoring] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const loadSession = useCallback(async (): Promise<Session | null> => {
    if (!posProfile || !user) return null;

    const entries = await getOpenPosOpeningEntries(openingProfileName || posProfile.name);
    const entry = openingEntryName
      ? entries.find((e) => e.name === openingEntryName)
      : // A manager without a session of their own closes the one that is open.
        (entries.find((e) => e.user === user.name) ?? entries[0]);
    if (!entry) throw new Error(t('pos_closing.no_open_entry'));

    // Asked fresh: the cached profile can be older than a change of main cashier.
    let isSubCashier = false;
    if (posProfile.multiple_cashier === 1 && entry.user === user.name) {
      const profile = await call.get<{ message: { owner: string; multiple_cashier: number } }>(
        'trevo.trevo_pos.api.getPosProfile'
      );
      isSubCashier = profile.message.multiple_cashier === 1 && profile.message.owner !== user.name;
    }

    const end = formatDateTime(new Date());
    const summary = isSubCashier ? await getSubCashierSummary(entry, end) : await getClosingSummary(entry.name);
    return { entry, isSubCashier, end, summary };
  }, [posProfile, user, openingEntryName, openingProfileName]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSession(null);
    setLoadError(null);
    setSubmitError(null);
    setStep('count');
    loadSession()
      .then((loaded) => {
        if (cancelled || !loaded) return;
        setSession(loaded);
        setCounted(prefillUnused(loaded.summary));
      })
      .catch((error) => {
        if (!cancelled) setLoadError(parseFrappeError(error, t('pos_closing.load_failed')));
      });
    return () => {
      cancelled = true;
    };
  }, [open, loadSession]);

  const isBusy = step === 'closing' || step === 'posting';
  const missing = (session?.summary.payments ?? [])
    .map((row) => row.mode_of_payment)
    .filter((mode) => (counted[mode] ?? '') === '');

  const handleCountChange = (mode: string, value: string) => {
    // The `min` attribute does not stop typed or pasted negative amounts.
    setCounted((prev) => ({ ...prev, [mode]: value.replace('-', '') }));
    setStep('count');
  };

  const handleOpenChange = (next: boolean) => {
    if (!isBusy) onOpenChange(next);
  };

  const finish = async () => {
    await onClosingSubmitted?.();
    onOpenChange(false);
  };

  const handleSubmit = async () => {
    if (!session || !posProfile) return;
    setStep('closing');
    setSubmitError(null);

    const amounts = Object.fromEntries(Object.entries(counted).map(([mode, value]) => [mode, Number(value) || 0]));
    let swept: { closing: string; count: number } | null = null;
    try {
      if (session.isSubCashier) {
        await closeSubCashierSession(session.entry, session.end, session.summary, amounts);
      } else {
        let closing = await closeSession(session.entry.name, amounts, session.summary.bills);
        if (closing.status === 'Queued') {
          setStep('posting');
          closing = await waitForPosting(closing);
        }
        if (closing.status === 'Queued') throw new Error(t('pos_closing.still_posting'));
        if (closing.status === 'Failed') throw new Error(closing.error || t('pos_closing.posting_failed'));
        if (closing.cancelled_orders) {
          swept = { closing: closing.name, count: closing.cancelled_orders };
          setSwept(swept);
          setStep('swept');
        }
      }
    } catch (error) {
      setSubmitError(parseFrappeError(error, t('pos_closing.submit_failed')));
      setStep('count');
      // The amounts may have changed (e.g. a bill paid meanwhile): show the current ones.
      loadSession()
        .then((latest) => latest && setSession(latest))
        .catch(() => undefined);
      return;
    }

    if (swept) return;
    await afterClosed();
  };

  const afterClosed = async () => {
    if (!posProfile) return;
    const { logStatus } = await getChecklist(posProfile.name, 'Closing').catch(() => ({ logStatus: null }));
    if (logStatus === 'Complete') await finish();
    else setStep('checklist');
  };

  const bringBack = async () => {
    if (!swept) return;
    setRestoring(true);
    try {
      const r = await reopenCancelledOrders(swept.closing);
      showToast.success(t('pos_closing.swept_restored', { count: r.restored.length }));
      if (r.skipped.length) showToast.error(t('pos_closing.swept_skipped', { count: r.skipped.length }));
      setSwept(null);
      await afterClosed();
    } catch (error) {
      showToast.error(parseFrappeError(error, t('pos_closing.swept_failed')));
    } finally {
      setRestoring(false);
    }
  };

  if (step === 'checklist' && posProfile) {
    return (
      <>
        <ChecklistGateDialog posProfile={posProfile.name} checklistType="Closing" onComplete={finish} />
        {/* The session is already closed, so the checklist must not trap the cashier. */}
        <div className="fixed inset-x-0 bottom-6 z-[60] flex justify-center px-4">
          <div className="animate-rise flex flex-wrap items-center justify-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-xl">
            <p className="text-sm text-gray-700">{t('pos_closing.checklist_skip_hint')}</p>
            <Button variant="outline" size="sm" onClick={finish}>
              {t('pos_closing.checklist_skip')}
            </Button>
          </div>
        </div>
      </>
    );
  }

  const summary = session?.summary;

  if (step === 'swept' && swept) {
    return (
      <Dialog open onOpenChange={() => undefined}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('pos_closing.swept_title')}</DialogTitle>
            <DialogDescription>
              {t(swept.count === 1 ? 'pos_closing.swept_one' : 'pos_closing.swept_many', { count: swept.count })}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => void bringBack()} disabled={restoring}>
              {restoring ? t('pos_closing.submitting') : t('pos_closing.swept_undo')}
            </Button>
            <Button onClick={() => void afterClosed()} disabled={restoring}>
              {t('pos_closing.swept_done')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog
      open={open}
      onOpenChange={handleOpenChange}
      // Focus the panel, not the corner X (it showed a focus ring before anyone touched the keyboard).
      onOpenAutoFocus={(e) => {
        e.preventDefault();
        (e.currentTarget as HTMLElement | null)?.focus();
      }}
    >
      <DialogContent size="2xl" onClose={() => handleOpenChange(false)} className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{t('pos_closing.title')}</DialogTitle>
          <DialogDescription>{t('pos_closing.description')}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4 px-6 pb-4">
          {loadError ? (
            <p role="alert" className="py-8 text-center text-sm text-red-700">
              {loadError}
            </p>
          ) : !session || !summary ? (
            <div className="flex justify-center py-12">
              <Spinner message={t('pos_closing.loading')} />
            </div>
          ) : (
            <>
              <div className="animate-rise flex flex-wrap items-end justify-between gap-x-8 gap-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
                <div>
                  <p className="text-sm text-gray-600">{t('pos_closing.sales')}</p>
                  <p className="text-2xl font-semibold tabular-nums text-gray-900">
                    {formatCurrency(summary.grand_total)}
                  </p>
                </div>
                <div className="text-sm text-gray-600 sm:text-right">
                  <p>
                    {t('pos_closing.paid_bills')}:{' '}
                    <span className="font-medium tabular-nums text-gray-900">{summary.bills - (summary.refunds ?? 0)}</span>
                  </p>
                  {!!summary.refunds && (
                    <p>
                      {t('pos_closing.refunds')}:{' '}
                      <span className="font-medium tabular-nums text-gray-900">{summary.refunds}</span>
                    </p>
                  )}
                  <p>{t('pos_closing.open_since', { date: formatStart(session.entry.period_start_date) })}</p>
                </div>
              </div>

              {summary.unpaid_orders > 0 && (
                <p className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
                  {t(
                    session?.isSubCashier
                      ? summary.unpaid_orders === 1
                        ? 'pos_closing.unpaid_one'
                        : 'pos_closing.unpaid_many'
                      : summary.unpaid_orders === 1
                        ? 'pos_closing.unpaid_sweep_one'
                        : 'pos_closing.unpaid_sweep_many',
                    {
                    count: summary.unpaid_orders,
                    total: formatCurrency(summary.unpaid_total),
                  })}
                </p>
              )}

              {summary.payments.length > 0 ? (
                <ClosingPaymentList
                  payments={summary.payments}
                  counted={counted}
                  disabled={isBusy}
                  onChange={handleCountChange}
                />
              ) : (
                <p className="text-sm text-gray-600">{t('pos_closing.nothing_to_count')}</p>
              )}

              {missing.length > 0 && (
                <p className="text-sm text-gray-600">{t('pos_closing.missing', { modes: missing.join(', ') })}</p>
              )}
            </>
          )}

          {submitError && (
            <p role="alert" className="whitespace-pre-line rounded-lg bg-red-50 px-4 py-3 text-sm text-red-800">
              {submitError}
            </p>
          )}
          {step === 'posting' && <p className="text-sm text-gray-600">{t('pos_closing.posting')}</p>}
          {step === 'confirm' && (
            <p className="text-sm font-medium text-gray-900 sm:text-right">{t('pos_closing.confirm_message')}</p>
          )}
        </div>

        <DialogFooter>
          {step === 'confirm' ? (
            <>
              <Button variant="outline" onClick={() => setStep('count')}>
                {t('pos_closing.confirm_back')}
              </Button>
              <Button onClick={handleSubmit}>{t('pos_closing.confirm_submit')}</Button>
            </>
          ) : (
            <>
              <Button variant="outline" onClick={() => handleOpenChange(false)} disabled={isBusy}>
                {t('common.cancel')}
              </Button>
              <Button onClick={() => setStep('confirm')} disabled={isBusy || !session || missing.length > 0}>
                {isBusy ? t('pos_closing.submitting') : t('pos_closing.submit')}
              </Button>
            </>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
};

export default POSClosingDialog;
