import { Button, Input, cn } from '@trevo/ui';
import { formatCurrency } from '@trevo/core';
import { t } from '../i18n';
import type { ClosingPayment } from '../lib/pos-closing-api';

interface ClosingPaymentListProps {
  payments: ClosingPayment[];
  /** What the cashier typed per payment mode; missing or '' means not counted yet. */
  counted: Record<string, string>;
  disabled?: boolean;
  onChange: (modeOfPayment: string, value: string) => void;
}

function Difference({ amount }: { amount: number }) {
  if (Math.abs(amount) < 0.005) {
    return <span className="text-sm font-medium text-green-700">{t('pos_closing.matches')}</span>;
  }
  return (
    <span className={cn('text-sm font-medium', amount < 0 ? 'text-red-700' : 'text-amber-700')}>
      {t(amount < 0 ? 'pos_closing.short' : 'pos_closing.extra', { amount: formatCurrency(Math.abs(amount)) })}
    </span>
  );
}

const ClosingPaymentList = ({ payments, counted, disabled, onChange }: ClosingPaymentListProps) => (
  <ul className="divide-y divide-gray-200 rounded-lg border border-gray-200">
    {payments.map((row) => {
      const value = counted[row.mode_of_payment] ?? '';
      return (
        <li
          key={row.mode_of_payment}
          className="grid gap-3 p-4 sm:grid-cols-[minmax(0,1fr)_16rem] sm:items-center"
        >
          <div className="min-w-0">
            <p className="font-medium text-gray-900">{row.mode_of_payment}</p>
            <p className="text-sm text-gray-600">
              {t('pos_closing.expected')}{' '}
              <span className="font-medium tabular-nums text-gray-900">{formatCurrency(row.expected_amount)}</span>
            </p>
            {row.opening_amount > 0 && (
              <p className="text-sm text-gray-500">
                {t('pos_closing.includes_opening', { amount: formatCurrency(row.opening_amount) })}
              </p>
            )}
          </div>
          <div>
            <Input
              type="number"
              inputMode="decimal"
              min="0"
              step="0.01"
              value={value}
              disabled={disabled}
              onChange={(e) => onChange(row.mode_of_payment, e.target.value)}
              placeholder={t('pos_closing.counted')}
              aria-label={t('pos_closing.counted_label', { mode: row.mode_of_payment })}
              className="h-11 w-full text-right tabular-nums"
            />
            <div className="mt-1 flex min-h-9 items-center justify-end">
              {value === '' ? (
                <Button
                  variant="ghost"
                  size="sm"
                  disabled={disabled}
                  onClick={() => onChange(row.mode_of_payment, String(Math.max(0, row.expected_amount)))}
                >
                  {t('pos_closing.same')}
                </Button>
              ) : (
                <Difference amount={Number(value) - row.expected_amount} />
              )}
            </div>
          </div>
        </li>
      );
    })}
  </ul>
);

export default ClosingPaymentList;
