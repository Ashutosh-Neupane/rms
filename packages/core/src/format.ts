import { storage } from './storage';

const KNOWN_SYMBOLS: Record<string, string> = { NPR: 'Rs', INR: '₹', USD: '$', EUR: '€', GBP: '£', AED: 'AED' };

/** Nepal writes Rs; the Unicode rupee sign (₨) stored on the Currency record looks odd on a bill or screen. */
const plainRupee = (symbol: string): string => (symbol === '\u20A8' ? 'Rs' : symbol);

/**
 * Currency symbol to show: the POS profile's (saved by the POS), else the site's
 * default currency from the Frappe boot, else Rs (Trevo's home market is Nepal).
 */
export function getCurrencySymbol(): string {
  const saved = storage.getItem('currencySymbol');
  if (saved) return plainRupee(saved);
  const boot = typeof window === 'undefined' ? undefined : window.frappe?.boot;
  const code = boot?.sysdefaults?.currency;
  const fromBoot = code && (KNOWN_SYMBOLS[code] || boot?.currency_symbols?.[code]);
  return plainRupee(fromBoot || 'Rs');
}

export function formatCurrency(amount: number): string {
  const symbol = getCurrencySymbol();
  const roundedAmount = flt(amount, 2);
  // Whole rupees without decimals (Rs 1,250); with paisa always two places (Rs 1,250.50, never Rs 1,250.5).
  const paisa = !Number.isInteger(roundedAmount);
  const formattedVal =
    typeof roundedAmount === 'number' && !isNaN(roundedAmount)
      ? roundedAmount.toLocaleString('en-IN', { minimumFractionDigits: paisa ? 2 : 0, maximumFractionDigits: 2 })
      : roundedAmount;
  return `${symbol} ${formattedVal}`;
}

export function flt(v: number | string | null | undefined, decimals: number = 2): number {
  if (v == null || v === '') return 0;
  const num = typeof v === 'number' ? v : parseFloat(v as string);
  if (isNaN(num)) return 0;
  if (decimals != null) {
    const mult = Math.pow(10, decimals);
    const isNegative = num < 0;
    const absNum = Math.abs(num);
    const n = +(absNum * mult).toFixed(8);
    const rounded = Math.round(n) / mult;
    return isNegative ? -rounded : rounded;
  }
  return num;
}

/**
 * Formats a number as compact currency for chart axes/labels,
 * e.g. 600000 → "Rs 6L", 12500000 → "Rs 1.25Cr", 8200 → "Rs 8.2k".
 */
export function formatCompactCurrency(amount: number): string {
  const symbol = getCurrencySymbol();
  if (typeof amount !== 'number' || isNaN(amount)) return `${symbol} ${amount}`;

  const sign = amount < 0 ? '-' : '';
  const abs = Math.abs(amount);

  const trim = (value: number) => {
    const rounded = Math.round(value * 100) / 100;
    return rounded % 1 === 0 ? rounded.toString() : rounded.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');
  };

  if (abs >= 1_00_00_000) return `${sign}${symbol}${trim(abs / 1_00_00_000)}Cr`;
  if (abs >= 1_00_000) return `${sign}${symbol}${trim(abs / 1_00_000)}L`;
  if (abs >= 1_000) return `${sign}${symbol}${trim(abs / 1_000)}k`;
  return `${sign}${symbol}${trim(abs)}`;
}

export const formatInvoiceTime = (timestamp: string | null) => {
    if (!timestamp) return 'No bill activity yet';

    const parsedDate = new Date(timestamp);
    if (!Number.isNaN(parsedDate.getTime())) {
      return parsedDate.toLocaleTimeString(undefined, { hour: 'numeric', minute: 'numeric' });
    }

    const timeOnlyMatch = timestamp.match(/^(\d{1,2}):(\d{2}):(\d{2})(?:\.(\d+))?$/);
    if (timeOnlyMatch) {
      const [, hours, minutes, seconds] = timeOnlyMatch;
      const date = new Date();
      date.setHours(Number(hours), Number(minutes), Number(seconds), 0);
      const formatted = date.toLocaleTimeString(undefined, {
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
      });
      if (/^\d{1,2}:\d{2}$/.test(formatted)) {
        return formatted;
      }
      return `${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}`;
    }

    return timestamp;
  };