import React, { useState, useEffect } from 'react';
import { CheckCircle2, Printer, X, Percent, Coins, QrCode, Gift, NotebookPen, Ticket } from 'lucide-react';
import { usePOSStore } from '../store/pos-store';
import { formatCurrency, call, parseFrappeError } from '@trevo/core';
import { Button, Input, Dialog, DialogContent, Switch, showToast } from '@trevo/ui';
import { DEFAULT_PAYMENT_MODE } from '../data/order-types';
import { t } from '../i18n';
import { printOrder } from '../lib/print';
import { useConnectionState } from '../lib/useConnectionState';
import FonepayQRDialog from './FonepayQRDialog';
import { getFonepayConfig } from '../lib/fonepayConfig';
import { getCashModes } from '../lib/payment-api';
import { getGuestPoints, type GuestPoints } from '../lib/guest-points';


interface PaymentDialogProps {
  onClose: () => void;
  grandTotal: number;
  invoice: string;
  customer: string;
  posProfile: string;
  table: string | null;
  tableLabel?: string | null;
  cashier: string;
  owner: string;
  fetchOrders: () => Promise<void>;
  clearSelectedOrder: () => void;
  discountPercentage?: number;
  discountAmount?: number;
  /** Overrides the bill format, e.g. for merged bills. */
  printFormat?: string | null;
}

const PaymentDialog: React.FC<PaymentDialogProps> = ({
  onClose,
  grandTotal,
  invoice,
  customer,
  posProfile,
  table,
  tableLabel,
  cashier,
  owner,
  fetchOrders,
  clearSelectedOrder,
  discountPercentage,
  discountAmount,
  printFormat
}) => {
  const { paymentModes, fetchPaymentModes, posProfile: storePosProfile } = usePOSStore();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Payment comes first; the bill can be printed once this is set.
  const [paidAmount, setPaidAmount] = useState<number | null>(null);
  const [isPrinting, setIsPrinting] = useState(false);
  
  // Calculate effective percentage if only amount is provided (for invoice-level discounts)
  const effectivePercentage = discountPercentage 
    ? discountPercentage 
    : (discountAmount && grandTotal + discountAmount > 0 
        ? (discountAmount / (grandTotal + discountAmount)) * 100 
        : 0);
        
  const [discountValue, setDiscountValue] = useState<string>(effectivePercentage > 0 ? String(effectivePercentage) : '');
  const [appliedDiscount, setAppliedDiscount] = useState<number>(discountAmount || 0); // Only tracking transaction discount!
  const [paymentInputs, setPaymentInputs] = useState<{ [mode: string]: string }>({});
  // The prefilled cash amount follows the other methods until the cashier types in it.
  const [cashEdited, setCashEdited] = useState(false);
  const [cashModes, setCashModes] = useState<string[]>([]);
  // Guest points (ERPNext Loyalty Program): what the guest has and how many the cashier uses here.
  const [guestPoints, setGuestPoints] = useState<GuestPoints | null>(null);
  const [pointsInput, setPointsInput] = useState('');
  // A code the guest gives (ERPNext Coupon Code): once applied the bill's totals come from the server.
  const [coupon, setCoupon] = useState<{ code: string; title: string | null; grand_total: number; discount_amount: number; saved: number | null } | null>(null);
  const [codeInput, setCodeInput] = useState('');
  const [codeBusy, setCodeBusy] = useState(false);
  const [codeError, setCodeError] = useState<string | null>(null);
  // Pay later (guest account): the rest stays owed by this named guest.
  const [payLater, setPayLater] = useState(false);
  const [owedLater, setOwedLater] = useState(0);

  // Fonepay: money entered against its mode is collected by a dynamic QR first.
  const offline = useConnectionState() === 'offline';
  const [fonepayMode, setFonepayMode] = useState<string | null>(null);
  const [fonepayPaid, setFonepayPaid] = useState(0);
  const [showFonepay, setShowFonepay] = useState(false);
  const [settleAfterFonepay, setSettleAfterFonepay] = useState(false);

  useEffect(() => {
    fetchPaymentModes();
    getFonepayConfig().then((c) => setFonepayMode(c.enabled ? c.mode_of_payment : null));
    // The server enforces the same rule, so a failed lookup only loses the early warning.
    getCashModes().then(setCashModes).catch(() => setCashModes([]));
  }, [fetchPaymentModes]);

  useEffect(() => {
    let live = true;
    getGuestPoints(customer, posProfile)
      .then((p) => live && setGuestPoints(p))
      .catch(() => live && setGuestPoints(null));
    return () => {
      live = false;
    };
  }, [customer, posProfile]);

  // A code already on this open bill (the cashier closed the screen before paying) is shown, so it can be taken off.
  useEffect(() => {
    let live = true;
    call
      .get('trevo.trevo.api.trevo_offers.get_coupon', { invoice })
      .then((raw) => {
        const m = (raw as { message?: { code: string | null; title: string | null; grand_total: number; discount_amount: number } })?.message;
        if (live && m?.code) setCoupon({ code: m.code, title: m.title, grand_total: m.grand_total, discount_amount: m.discount_amount, saved: null });
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [invoice]);

  // With a code on the bill, the server's totals win over what the order list knew.
  const billTotal = coupon ? coupon.grand_total : grandTotal;
  const billDiscount = coupon ? coupon.discount_amount : discountAmount || 0;

  const applyCode = async () => {
    const typed = codeInput.trim();
    if (!typed) return;
    setCodeBusy(true);
    setCodeError(null);
    try {
      const r = (await call.post('trevo.trevo.api.trevo_offers.apply_coupon', { invoice, code: typed })) as {
        message: { code: string; title: string | null; grand_total: number; discount_amount: number };
      };
      const m = r.message;
      setCoupon({ ...m, saved: Math.max(0, Math.round((grandTotal - m.grand_total) * 100) / 100) });
      setAppliedDiscount(m.discount_amount);
      setCodeInput('');
      void fetchOrders();
    } catch (err) {
      setCodeError(parseFrappeError(err, 'Could not use this code'));
    } finally {
      setCodeBusy(false);
    }
  };

  const removeCode = async () => {
    setCodeBusy(true);
    setCodeError(null);
    try {
      const r = (await call.post('trevo.trevo.api.trevo_offers.remove_coupon', { invoice })) as { message: { grand_total: number; discount_amount: number } };
      setCoupon(null);
      setAppliedDiscount(r.message.discount_amount);
      void fetchOrders();
    } catch (err) {
      setCodeError(parseFrappeError(err, 'Could not take the code off'));
    } finally {
      setCodeBusy(false);
    }
  };

  // baseTotal represents the amount before any invoice-level discount (like pricing rule or manual discount)
  const baseTotal = billTotal + billDiscount;

  const handleApplyDiscount = () => {
    const value = parseFloat(discountValue);
    if (isNaN(value) || value <= 0) {
      setError(t('errors.invalid_discount'));
      return;
    }
    if (value > 100) {
      setError(t('errors.discount_exceeds_max'));
      return;
    }
    const calculatedDiscount = (baseTotal * value) / 100;
    setAppliedDiscount(calculatedDiscount);
    setError(null);
  };

  // Order summary logic
  const subtotal = baseTotal;
  const totalDiscount = appliedDiscount;
  const discountedTotal = Math.max(0, subtotal - totalDiscount);
  // If discount is applied, round up; else, round normally
  const finalTotal = appliedDiscount > 0 ? Math.ceil(discountedTotal) : Math.round(discountedTotal);

  // Points pay part of the bill; never more than the guest has or the bill is worth.
  const pointValue = guestPoints?.point_value ?? 0;
  const maxPoints = guestPoints && pointValue > 0 ? Math.min(guestPoints.points, Math.floor(finalTotal / pointValue)) : 0;
  const pointsUsed = Math.min(Math.max(0, Math.floor(Number(pointsInput) || 0)), maxPoints);
  const pointsAmount = Math.round(pointsUsed * pointValue * 100) / 100;
  const amountDue = Math.max(0, Math.round((finalTotal - pointsAmount) * 100) / 100);

  // Calculate split payment total
  const payments = paymentModes
    .map((mode) => {
      const amount = parseFloat(paymentInputs[mode] || '');
      return amount > 0 ? { mode_of_payment: mode, amount } : null;
    })
    .filter((payment): payment is { mode_of_payment: string; amount: number } => payment !== null);
  const paymentsTotal = payments.reduce((sum, payment) => sum + payment.amount, 0);
  const shortfall = amountDue - paymentsTotal;
  const isShort = shortfall > 0.005;

  const nonCashTotal = payments
    .filter((payment) => !cashModes.includes(payment.mode_of_payment))
    .reduce((sum, payment) => sum + payment.amount, 0);
  const isNonCashOver = cashModes.length > 0 && nonCashTotal - amountDue > 0.005;
  const canPayLater = Boolean(guestPoints?.pay_later);
  const laterAmount = payLater && isShort ? Math.round(shortfall * 100) / 100 : 0;
  const cannotPay = (!payLater && ((payments.length === 0 && amountDue > 0) || isShort)) || isNonCashOver;

  const finalAdjustment = finalTotal - discountedTotal;
  const roundedFinalAdjustment = Math.round(finalAdjustment * 100) / 100;
  const showFinalAdjustment = Math.abs(roundedFinalAdjustment) > 0.001;

  useEffect(()=>{
    const defaultPaymentModePresent=paymentModes.find((mode)=>mode===DEFAULT_PAYMENT_MODE)
    //only one payment mode should be present, then autofill the final amount, if not do not fill
    const otherPaymentModesNotEntered=Object.keys(paymentInputs).length<=1;
    if(!payLater && paymentModes && DEFAULT_PAYMENT_MODE && defaultPaymentModePresent && otherPaymentModesNotEntered){
      //check if default payment mode is present in paymentModes
      setPaymentInputs((prev)=>({ 
        ...prev,
        [DEFAULT_PAYMENT_MODE]: amountDue > 0 ? String(amountDue) : ''
      }))
    }
  },[amountDue,paymentModes,payLater])

  // Helper to calculate remaining balance
  const getRemainingBalance = (currentId: string) => {
    const totalEntered = Object.entries(paymentInputs)
      .filter(([id]) => id !== currentId)
      .reduce((sum, [, val]) => sum + (parseFloat(val) || 0), 0);
    return Math.max(0, amountDue - totalEntered);
  };

  // Handler for input focus to auto-fill remaining balance. The filled amount is
  // selected, so typing replaces it instead of adding digits to it.
  const handlePaymentInputFocus = (id: string, input: HTMLInputElement) => {
    setPaymentInputs(inputs => {
      // Only auto-fill if the field is empty or zero
      if (!inputs[id] || parseFloat(inputs[id]) === 0) {
        const remaining = getRemainingBalance(id);
        return { ...inputs, [id]: remaining > 0 ? String(remaining) : '' };
      }
      return inputs;
    });
    window.setTimeout(() => input.select(), 0);
  };

  const handlePaymentInputChange = (id: string, value: string) => {
    if (id === DEFAULT_PAYMENT_MODE) setCashEdited(true);
    setPaymentInputs(inputs => {
      const next = { ...inputs, [id]: value };
      if (id !== DEFAULT_PAYMENT_MODE && !cashEdited && paymentModes.includes(DEFAULT_PAYMENT_MODE)) {
        const others = Object.entries(next)
          .filter(([mode]) => mode !== DEFAULT_PAYMENT_MODE)
          .reduce((sum, [, amount]) => sum + (parseFloat(amount) || 0), 0);
        const rest = Math.round(Math.max(0, amountDue - others) * 100) / 100;
        next[DEFAULT_PAYMENT_MODE] = rest > 0 ? String(rest) : '';
      }
      return next;
    });
  };

  const fonepayAmount = fonepayMode ? parseFloat(paymentInputs[fonepayMode] || '') || 0 : 0;
  const needsFonepayQR = fonepayAmount > 0 && fonepayPaid + 0.005 < fonepayAmount;

  const handlePayment = async () => {
    if (needsFonepayQR) {
      setShowFonepay(true);
      return;
    }
    setIsProcessing(true);
    setError(null);
    try {
      await call.post('trevo.trevo.doctype.trevo_order.trevo_order.make_invoice', {
        // The server expects a percentage, not the discount amount.
        additionalDiscount: appliedDiscount > 0 && baseTotal > 0 ? (appliedDiscount / baseTotal) * 100 : null,
        cashier,
        customer,
        invoice,
        owner,
        // ERPNext needs one payment row even when points pay the whole bill.
        payments: payments.length ? payments : [{ mode_of_payment: paymentModes.includes(DEFAULT_PAYMENT_MODE) ? DEFAULT_PAYMENT_MODE : paymentModes[0], amount: 0 }],
        pos_profile: posProfile,
        table,
        redeem_points: pointsUsed || null,
        pay_later: laterAmount > 0 ? 1 : null,
      });
      setOwedLater(laterAmount);
      setPaidAmount(paymentsTotal);
    } catch (err) {
      console.error('Payment failed:', err);
      // parseFrappeError extracts human-readable message from _server_messages (e.g. stock validation error)
      setError(parseFrappeError(err, t('errors.payment_failed')));
    } finally {
      setIsProcessing(false);
    }
  };

  const finish = () => {
    onClose();
    clearSelectedOrder();
    void fetchOrders();
  };

  const handlePrintBill = async () => {
    if (!storePosProfile) return;
    setIsPrinting(true);
    try {
      await printOrder({ orderId: invoice, posProfile: storePosProfile, printFormat, kind: 'bill' });
      finish();
    } catch (err) {
      showToast.error(t('errors.print_failed', { reason: parseFrappeError(err, 'Print failed') }));
    } finally {
      setIsPrinting(false);
    }
  };

  // Once Fonepay has confirmed the money, settle the bill without another tap.
  useEffect(() => {
    if (settleAfterFonepay && !needsFonepayQR) {
      setSettleAfterFonepay(false);
      handlePayment();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settleAfterFonepay, needsFonepayQR]);

  if (paidAmount !== null) {
    const change = owedLater > 0 ? 0 : paidAmount - amountDue;
    return (
      <Dialog open={true} onOpenChange={finish}>
        <DialogContent className="w-full max-w-md bg-white p-6 text-center" showCloseButton={false}>
          <CheckCircle2 className="mx-auto h-14 w-14 text-primary" aria-hidden="true" />
          <h2 className="text-title mt-3 text-gray-900">{t('payment.success', { amount: formatCurrency(paidAmount) })}</h2>
          {owedLater > 0 && (
            <p className="mt-1 text-lg font-semibold text-amber-700">
              {formatCurrency(owedLater)} is on {customer}'s account
            </p>
          )}
          {change > 0.005 && (
            <p className="mt-1 text-lg font-semibold text-amber-700">
              {t('payment.change_due', { amount: formatCurrency(change) })}
            </p>
          )}
          <div className="mt-6 flex gap-3">
            <Button type="button" variant="outline" size="lg" className="flex-1" onClick={finish} disabled={isPrinting}>
              {t('payment.done')}
            </Button>
            <Button type="button" size="lg" className="flex-1 gap-2" onClick={handlePrintBill} disabled={isPrinting} autoFocus>
              <Printer className="h-5 w-5" />
              {t('order.print_bill')}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    );
  }

  return (
    <Dialog open={true} onOpenChange={() => !isProcessing && onClose()}>
      <DialogContent variant="xlarge" className="bg-white w-full max-w-4xl max-h-dialog-max-h flex flex-col md:flex-row p-0" showCloseButton={false}>
        {/* Left Column - Discount and Payment Mode */}
        <div className="md:w-1/2 p-6 border-b md:border-b-0 md:border-r border-gray-200 overflow-y-auto">
          <div className="flex justify-between items-center mb-6">
            <h2 className="text-2xl font-bold text-gray-900">{t('payment.title')}</h2>
            <Button
              onClick={onClose}
              variant="ghost"
              size="icon"
              className="p-2"
            >
              <X className="w-5 h-5" />
            </Button>
          </div>

          {/* Discount Section (conditional) */}
          {storePosProfile?.enable_discount === 1 && (
            <div className="space-y-4 mb-6">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Percent className="w-5 h-5" />
                {t('payment.apply_discount')}
              </h3>
              <div className="flex gap-2">
                <Input
                  type="number"
                  value={discountValue}
                  onChange={(e) => setDiscountValue(e.target.value)}
                  placeholder={t('payment.discount_placeholder')}
                  className="flex-1"
                />
                <Button
                  onClick={handleApplyDiscount}
                  variant="default"
                >
                  {t('common.apply')}
                </Button>
              </div>
            </div>
          )}

          {/* Code from the guest */}
          <div className="space-y-2 mb-6 rounded-lg border border-gray-200 p-4">
            <h3 className="text-lg font-semibold flex items-center gap-2">
              <Ticket className="w-5 h-5" />
              Guest code
            </h3>
            {coupon ? (
              <div className="flex items-center justify-between gap-3 text-sm">
                <p className="text-gray-800">
                  <span className="rounded bg-green-100 px-1.5 py-0.5 font-mono font-semibold text-green-800">{coupon.code}</span>
                  {coupon.title ? ` ${coupon.title}` : ''} applied
                  {coupon.saved ? `, saves ${formatCurrency(coupon.saved)}` : ''}
                </p>
                <Button type="button" variant="outline" size="sm" onClick={() => void removeCode()} disabled={codeBusy || isProcessing}>
                  Take off
                </Button>
              </div>
            ) : (
              <div className="flex gap-2">
                <Input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void applyCode();
                  }}
                  aria-label="Guest code"
                  placeholder="Type the guest's code"
                  autoCapitalize="characters"
                  maxLength={20}
                  className="flex-1"
                  disabled={codeBusy || isProcessing}
                />
                <Button type="button" variant="outline" onClick={() => void applyCode()} disabled={codeBusy || isProcessing || !codeInput.trim()}>
                  {codeBusy ? 'Checking…' : 'Use code'}
                </Button>
              </div>
            )}
            {codeError && (
              <p role="alert" className="text-sm text-red-600">
                {codeError}
              </p>
            )}
          </div>

          {/* Guest points: only a named guest with points sees this */}
          {guestPoints && guestPoints.points > 0 && maxPoints > 0 && (
            <div className="space-y-2 mb-6 rounded-lg border border-primary-200 bg-primary-50 p-4">
              <h3 className="text-lg font-semibold flex items-center gap-2">
                <Gift className="w-5 h-5" />
                Guest points
              </h3>
              <p className="text-sm text-gray-700">
                {guestPoints.points} points, worth {formatCurrency(guestPoints.amount)}. Up to {maxPoints} can pay this bill.
              </p>
              <div className="flex gap-2">
                <Input
                  type="number"
                  min="0"
                  step="1"
                  inputMode="numeric"
                  value={pointsInput}
                  onChange={(e) => setPointsInput(e.target.value)}
                  aria-label="Points to use"
                  placeholder="Points to use"
                  className="flex-1"
                  disabled={isProcessing}
                />
                <Button type="button" variant="outline" onClick={() => setPointsInput(String(maxPoints))} disabled={isProcessing}>
                  Use {maxPoints}
                </Button>
              </div>
            </div>
          )}

          {/* Payment Methods Section - Split Payment */}
          <div className="space-y-4 mb-6">
            <h3 className="text-lg font-semibold">{t('payment.payment_methods')}</h3>
            <div className="grid grid-cols-1 gap-3">
              {paymentModes.map((mode) => {
                const id = mode;
                return (
                  <div key={id} className="flex items-center gap-3">
                    <span className="w-24 font-medium">{mode}</span>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      value={paymentInputs[id] || ''}
                      onChange={e => handlePaymentInputChange(id, e.target.value)}
                      onFocus={e => handlePaymentInputFocus(id, e.target)}
                      aria-label={mode}
                      inputMode="decimal"
                      placeholder={t('payment.amount_placeholder')}
                      className="flex-1"
                      disabled={isProcessing}
                    />
                  </div>
                );
              })}
            </div>
            <div className="flex justify-between mt-2 text-sm">
              <span className="font-medium">{t('payment.total_entered')}</span>
              <span className={`${isShort ? 'text-amber-700' : 'text-green-600'} font-semibold flex items-center gap-1`}>
                {formatCurrency(paymentsTotal)} / {formatCurrency(amountDue)}
                {paymentsTotal > amountDue && (
                  <span className="text-yellow-700 font-semibold">
                    <Coins className="inline w-4 h-4 ml-1 text-yellow-500" />
                    <span className="text-yellow-500 font-bold ml-1">{formatCurrency(paymentsTotal - amountDue)}</span>
                  </span>
                )}
              </span>
            </div>
            {isShort && !payLater && (
              <p role="status" className="text-amber-700 text-sm font-medium">
                {t('payment.short_by', { amount: formatCurrency(shortfall) })}
              </p>
            )}
            {canPayLater && (
              <div className="flex items-start justify-between gap-3 rounded-lg border border-gray-200 p-3">
                <div>
                  <p className="flex items-center gap-2 font-medium text-gray-900">
                    <NotebookPen className="h-4 w-4" /> Pay later
                  </p>
                  <p className="text-xs text-gray-500">
                    {payLater
                      ? laterAmount > 0
                        ? `${formatCurrency(laterAmount)} stays on ${customer}'s account. Take part now, or nothing.`
                        : 'Enter what the guest pays now; the rest stays on their account.'
                      : "The guest pays all or part later. Shown under Guest accounts."}
                  </p>
                </div>
                <Switch
                  checked={payLater}
                  onCheckedChange={(v: boolean) => {
                    setPayLater(v);
                    if (v) setPaymentInputs({});
                  }}
                  aria-label="Pay later"
                  disabled={isProcessing}
                />
              </div>
            )}
            {isNonCashOver && (
              <p role="alert" className="text-sm font-medium text-red-700">
                {t('payment.non_cash_over')}
              </p>
            )}
            {paymentsTotal > amountDue && !isNonCashOver && (
              <p className="text-yellow-700 text-sm font-medium">
                {t('payment.change_due', { amount: formatCurrency(paymentsTotal - amountDue) })}
              </p>
            )}
          </div>
        </div>

        {/* Right Column - Order Summary and Pay Button */}
        <div className="md:w-1/2 p-6 overflow-y-auto">
          {/* Error Message */}
          {error && (
            <div className="mb-4 p-3 bg-red-50 border border-red-200 rounded-lg">
              <p className="text-red-700 text-sm">{error}</p>
            </div>
          )}

          {/* Order Summary */}
          <div className="space-y-3 mb-6">
            <h3 className="text-lg font-semibold">{t('payment.order_summary')}</h3>
            {tableLabel && (
              <div className="flex justify-between text-sm">
                <span className="text-gray-600">{t('tables.table_name')}</span>
                <span className="font-medium">{tableLabel}</span>
              </div>
            )}
            <div className="space-y-2 text-sm">
              {/* Subtotal (Grand Total) */}
              <div className="flex justify-between">
                <span className="text-gray-600">{t('payment.subtotal')}</span>
                <span>{formatCurrency(subtotal)}</span>
              </div>
              {/* Discount */}
              {appliedDiscount > 0 && (
                <div className="flex justify-between text-green-600">
                  <span>{t('payment.discount')}</span>
                  <span>-{formatCurrency(appliedDiscount)}</span>
                </div>
              )}
              {/* Adjustment (if any) */}
              {showFinalAdjustment && (
                <div className="flex justify-between text-blue-600">
                  <span>{t('payment.adjustment')}</span>
                  <span>{roundedFinalAdjustment > 0 ? '+' : ''}{formatCurrency(roundedFinalAdjustment)}</span>
                </div>
              )}
              {/* Final Total (Rounded) */}
              <div className="border-t pt-2">
                <div className="flex justify-between font-semibold text-lg">
                  <span>{t('payment.total')}</span>
                  <span>{formatCurrency(finalTotal)}</span>
                </div>
              </div>
              {pointsAmount > 0 && (
                <>
                  <div className="flex justify-between text-primary-700">
                    <span>Paid with {pointsUsed} points</span>
                    <span>-{formatCurrency(pointsAmount)}</span>
                  </div>
                  <div className="flex justify-between font-semibold">
                    <span>To pay</span>
                    <span>{formatCurrency(amountDue)}</span>
                  </div>
                </>
              )}
            </div>
          </div>

          {/* Payment Button */}
          <Button
            onClick={handlePayment}
            disabled={isProcessing || cannotPay || offline}
            variant={isProcessing || cannotPay || offline ? "secondary" : "default"}
            className="w-full"
          >
            {isProcessing ? (
              t('payment.processing')
            ) : laterAmount > 0 ? (
              `Save bill · ${formatCurrency(laterAmount)} later`
            ) : needsFonepayQR ? (
              <span className="flex items-center gap-2">
                <QrCode className="h-4 w-4" /> Show Fonepay QR · {formatCurrency(fonepayAmount)}
              </span>
            ) : (
              t('payment.pay_button', { amount: formatCurrency(paymentsTotal > 0 ? paymentsTotal : amountDue) })
            )}
          </Button>
          {offline && (
            <p role="status" className="mt-2 text-center text-sm text-amber-800">
              You're offline. Payment, Fonepay and the final bill need a connection. You can still print an estimate from the order.
            </p>
          )}
          {fonepayPaid > 0 && (
            <p className="mt-2 text-center text-xs font-medium text-primary-700">Fonepay received: {formatCurrency(fonepayPaid)}</p>
          )}
        </div>
      </DialogContent>
      {showFonepay && (
        <FonepayQRDialog
          invoice={invoice}
          amount={fonepayAmount}
          onClose={() => setShowFonepay(false)}
          onPaid={() => {
            setFonepayPaid(fonepayAmount);
            setShowFonepay(false);
            setSettleAfterFonepay(true);
          }}
        />
      )}
    </Dialog>
  );
};

export default PaymentDialog; 