import { useEffect, useMemo, useState } from 'react';
import { Printer, RotateCcw, ShieldCheck } from 'lucide-react';
import { Button, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, Input, Select, SelectItem, Textarea, showToast } from '@trevo/ui';
import { formatCurrency, parseFrappeError } from '@trevo/core';
import {
  createRefund,
  getRefundOptions,
  previewRefund,
  type RefundItemSelection,
  type RefundOptions,
} from '../lib/refund-api';
import { t } from '../i18n';

// The Sales Invoice made at closing holds a 140-character return reason (the server enforces the same).
const REASON_MAX_LENGTH = 140;

interface RefundDialogProps {
  open: boolean;
  invoice: string;
  onOpenChange: (open: boolean) => void;
  onRefundCreated: (returnInvoice: string) => Promise<void>;
  onPrintRefund: (returnInvoice: string) => Promise<void>;
}

type RefundMethod = 'cash' | 'original';

export default function RefundDialog({
  open,
  invoice,
  onOpenChange,
  onRefundCreated,
  onPrintRefund,
}: RefundDialogProps) {
  const [options, setOptions] = useState<RefundOptions | null>(null);
  const [quantities, setQuantities] = useState<Record<string, string>>({});
  const [reason, setReason] = useState('');
  const [method, setMethod] = useState<RefundMethod>('original');
  const [manager, setManager] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [previewAmount, setPreviewAmount] = useState<number | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [createdInvoice, setCreatedInvoice] = useState<string | null>(null);
  const [createdAmount, setCreatedAmount] = useState<number | null>(null);

  const selectedItems = useMemo<RefundItemSelection[]>(
    () =>
      Object.entries(quantities)
        .map(([name, value]) => ({ name, qty: Number(value) }))
        .filter((item) => Number.isFinite(item.qty) && item.qty > 0),
    [quantities],
  );
  // Asking for more than was sold is refused by the server; say so on the dish instead of calling it.
  const tooMany = useMemo(
    () => new Set((options?.items ?? []).filter((item) => Number(quantities[item.name]) > item.qty).map((item) => item.name)),
    [options, quantities],
  );

  useEffect(() => {
    if (!open) return;
    let active = true;
    setOptions(null);
    setQuantities({});
    setReason('');
    setPin('');
    setManager('');
    setPreviewAmount(null);
    setCreatedInvoice(null);
    setCreatedAmount(null);
    setError(null);
    setLoading(true);

    getRefundOptions(invoice)
      .then((result) => {
        if (!active) return;
        setOptions(result);
        setMethod(result.original_available ? 'original' : 'cash');
        if (result.managers.length === 1) setManager(result.managers[0].user);
      })
      .catch((cause: unknown) => {
        if (active) setError(parseFrappeError(cause, t('refund.load_failed')));
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [invoice, open]);

  useEffect(() => {
    if (!open || createdInvoice || selectedItems.length === 0 || tooMany.size > 0) {
      setPreviewAmount(null);
      setPreviewLoading(false);
      return;
    }

    let active = true;
    const timer = window.setTimeout(() => {
      setPreviewLoading(true);
      previewRefund(invoice, selectedItems)
        .then((result) => {
          if (active) {
            setPreviewAmount(result.refund_amount);
            setError(null);
          }
        })
        .catch((cause: unknown) => {
          if (active) {
            setPreviewAmount(null);
            setError(parseFrappeError(cause, t('refund.preview_failed')));
          }
        })
        .finally(() => {
          if (active) setPreviewLoading(false);
        });
    }, 250);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [createdInvoice, invoice, open, selectedItems, tooMany]);

  const cashAvailable = options?.cash_available === true;
  const originalAvailable = options?.original_available === true;
  const noManagers = options !== null && options.managers.length === 0;
  const canSubmit =
    !!options &&
    selectedItems.length > 0 &&
    previewAmount !== null &&
    !!reason.trim() &&
    !!manager &&
    /^\d{4,6}$/.test(pin) &&
    !saving &&
    !previewLoading &&
    (method === 'cash' ? cashAvailable : originalAvailable);

  async function handleSubmit() {
    if (!canSubmit) return;
    setSaving(true);
    setError(null);
    try {
      const result = await createRefund({
        invoice,
        items: selectedItems,
        reason: reason.trim(),
        refund_method: method,
        manager,
        pin,
      });
      setCreatedInvoice(result.return_invoice);
      setCreatedAmount(result.refund_amount);
      setPin('');
      await onRefundCreated(result.return_invoice);
    } catch (cause) {
      setError(parseFrappeError(cause, t('refund.save_failed')));
    } finally {
      setSaving(false);
    }
  }

  async function handlePrint() {
    if (!createdInvoice) return;
    setPrinting(true);
    try {
      await onPrintRefund(createdInvoice);
    } catch (cause) {
      showToast.error(parseFrappeError(cause, t('refund.print_failed')));
    } finally {
      setPrinting(false);
    }
  }

  function handleOpenChange(nextOpen: boolean) {
    if (saving || printing) return;
    onOpenChange(nextOpen);
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-h-dialog-max-h w-full max-w-xl overflow-y-auto bg-white">
        <DialogHeader>
          <DialogTitle>{createdInvoice ? t('refund.saved_title') : t('refund.title')}</DialogTitle>
          <DialogDescription>
            {createdInvoice ? t('refund.saved_description') : t('refund.description')}
          </DialogDescription>
        </DialogHeader>

        {createdInvoice ? (
          <div className="space-y-5">
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-center">
              <p className="text-sm font-medium text-emerald-900">{t('refund.credit_note')}</p>
              <p className="mt-1 break-all text-sm text-emerald-800">{createdInvoice}</p>
              {createdAmount !== null && (
                <p className="mt-3 text-2xl font-bold tabular-nums text-emerald-950">
                  {formatCurrency(createdAmount)}
                </p>
              )}
            </div>
            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button type="button" variant="outline" className="w-full cursor-pointer sm:w-auto" onClick={() => onOpenChange(false)}>
                {t('common.done')}
              </Button>
              <Button type="button" className="w-full cursor-pointer gap-2 sm:w-auto" onClick={handlePrint} disabled={printing}>
                <Printer className="h-4 w-4" />
                {printing ? t('refund.printing') : t('refund.print_slip')}
              </Button>
            </DialogFooter>
          </div>
        ) : loading ? (
          <div className="flex items-center justify-center py-10 text-sm text-muted-foreground">
            {t('common.loading')}
          </div>
        ) : (
          <div className="space-y-5">
            {error && (
              <div role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {error}
              </div>
            )}

            {options && options.items.length === 0 ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
                {t('refund.nothing_left')}
              </div>
            ) : (
              <section className="space-y-2" aria-label={t('refund.dishes')}>
                <h3 className="text-sm font-semibold text-gray-900">{t('refund.dishes')}</h3>
                <div className="divide-y rounded-xl border border-gray-200">
                  {options?.items.map((item) => (
                    <label key={item.name} className="flex items-center justify-between gap-4 p-3">
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-medium text-gray-900">{item.item_name}</span>
                        <span className={tooMany.has(item.name) ? 'text-xs font-medium text-red-700' : 'text-xs text-gray-500'}>
                          {tooMany.has(item.name) ? t('refund.too_many', { qty: item.qty }) : t('refund.remaining_qty', { qty: item.qty })}
                        </span>
                      </span>
                      <Input
                        aria-label={t('refund.qty_to_return', { item: item.item_name })}
                        type="number"
                        inputMode="decimal"
                        min="0"
                        max={item.qty}
                        step="0.01"
                        value={quantities[item.name] ?? ''}
                        onChange={(event) => setQuantities((current) => ({ ...current, [item.name]: event.target.value }))}
                        className="w-24 shrink-0 text-right"
                        disabled={saving}
                      />
                    </label>
                  ))}
                </div>
              </section>
            )}

            <div className="rounded-xl border border-gray-200 bg-gray-50 p-4">
              <div className="flex items-center justify-between gap-4 text-sm">
                <span className="font-medium text-gray-700">{t('refund.estimated_refund')}</span>
                <span className="font-bold tabular-nums text-gray-950">
                  {previewLoading ? t('common.loading') : previewAmount === null ? '—' : formatCurrency(previewAmount)}
                </span>
              </div>
              <p className="mt-1 text-xs text-gray-500">{t('refund.calculated_note')}</p>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <label htmlFor="refund-method" className="text-sm font-medium text-gray-800">{t('refund.refund_method')}</label>
                <Select
                  id="refund-method"
                  value={method}
                    onValueChange={(value) => {
                      if (value === 'cash' || value === 'original') setMethod(value);
                    }}
                  disabled={saving || (!cashAvailable && !originalAvailable)}
                  placeholder={t('refund.choose_method')}
                >
                  {cashAvailable && <SelectItem value="cash">{t('refund.cash')}</SelectItem>}
                  {originalAvailable && <SelectItem value="original">{t('refund.original_method')}</SelectItem>}
                </Select>
              </div>
              <div className="space-y-1.5">
                <label htmlFor="refund-manager" className="text-sm font-medium text-gray-800">{t('refund.manager')}</label>
                <Select
                  id="refund-manager"
                  value={manager}
                  onValueChange={setManager}
                  disabled={saving || noManagers}
                  placeholder={t('refund.choose_manager')}
                >
                  {options?.managers.map((entry) => (
                    <SelectItem key={entry.user} value={entry.user}>{entry.full_name}</SelectItem>
                  ))}
                </Select>
              </div>
            </div>

            {method === 'original' && (
              <p className="rounded-lg border border-blue-200 bg-blue-50 px-3 py-2 text-xs text-blue-900">
                {t('refund.qr_note')}
              </p>
            )}

            <div className="space-y-1.5">
              <label htmlFor="refund-reason" className="text-sm font-medium text-gray-800">{t('refund.reason')}</label>
              <Textarea
                id="refund-reason"
                value={reason}
                onChange={(event) => setReason(event.target.value)}
                maxLength={REASON_MAX_LENGTH}
                placeholder={t('refund.reason_placeholder')}
                disabled={saving}
                rows={3}
              />
              <p className="text-right text-xs text-gray-500">{reason.length}/{REASON_MAX_LENGTH}</p>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="refund-pin" className="flex items-center gap-2 text-sm font-medium text-gray-800">
                <ShieldCheck className="h-4 w-4 text-primary" />
                {t('refund.manager_pin')}
              </label>
              <Input
                id="refund-pin"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={6}
                value={pin}
                onChange={(event) => setPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder={t('refund.pin_placeholder')}
                disabled={saving || noManagers}
              />
              <p className="text-xs text-gray-500">
                {noManagers ? t('refund.no_managers') : t('refund.pin_note')}
              </p>
            </div>

            <DialogFooter className="flex-col gap-2 sm:flex-row">
              <Button type="button" variant="outline" className="w-full cursor-pointer sm:w-auto" onClick={() => onOpenChange(false)} disabled={saving}>
                {t('common.cancel')}
              </Button>
              <Button type="button" className="w-full cursor-pointer gap-2 sm:w-auto" onClick={handleSubmit} disabled={!canSubmit}>
                <RotateCcw className="h-4 w-4" />
                {saving ? t('refund.saving') : t('refund.confirm')}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
