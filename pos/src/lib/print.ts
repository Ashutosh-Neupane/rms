import { printWithQz } from '@ury/core';
import {
  getInvoicePrintHtml,
  networkPrint,
  selectNetworkPrinter,
  updatePrintStatus
} from './invoice-api';
import { PosProfileCombined } from './pos-profile-api';

export const DEFAULT_BILL_PRINT_FORMAT = 'Trevo Receipt';
export const DEFAULT_ESTIMATE_PRINT_FORMAT = 'Trevo Estimate';

/**
 * 'bill' prints the final bill; 'estimate' prints a provisional, non-fiscal slip.
 *
 * TODO(billing switch): once billing moves to Sales Invoice (docs/TREVO_APP_ARCHITECTURE.md,
 * "Blocking gap"), 'bill' must create and submit a Sales Invoice (IRD number, CBMS) and print
 * that, while 'estimate' keeps printing the POS Invoice without creating one. Both print the
 * POS Invoice today.
 */
export type PrintKind = 'bill' | 'estimate';

interface PrintOrderParams {
  orderId: string;
  posProfile: PosProfileCombined;
  /** Overrides the bill format (e.g. the merged-bill format). Ignored for estimates. */
  printFormat?: string | null;
  kind?: PrintKind;
}

export function resolveBillFormat(
  posProfile: Pick<PosProfileCombined, 'print_format'>,
  override?: string | null
): string {
  return override || posProfile.print_format || DEFAULT_BILL_PRINT_FORMAT;
}

export function resolveEstimateFormat(
  posProfile: { custom_estimate_print_format?: string | null }
): string {
  return posProfile.custom_estimate_print_format || DEFAULT_ESTIMATE_PRINT_FORMAT;
}

export function buildPrintViewUrl(doctype: string, name: string, format: string, autoPrint: boolean): string {
  const params: Array<[string, string]> = [
    ['doctype', doctype],
    ['name', name],
    ['format', format],
    ['no_letterhead', '1'],
    ['letterhead', 'No Letterhead'],
    ['settings', '{}'],
    ['_lang', 'en'],
  ];
  if (autoPrint) params.push(['trigger_print', '1']);
  return `/printview?${params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`;
}

/** Prints a /printview page from a hidden same-origin iframe, so the cashier stays in the app. */
function printInHiddenFrame(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0;pointer-events:none';
    const cleanup = () => window.setTimeout(() => frame.remove(), 60_000);
    frame.onload = () => {
      cleanup();
      resolve();
    };
    frame.onerror = () => {
      frame.remove();
      reject(new Error('Could not load the print preview'));
    };
    frame.src = url;
    document.body.appendChild(frame);
  });
}

export async function printOrder({
  orderId,
  posProfile,
  printFormat,
  kind = 'bill',
}: PrintOrderParams): Promise<'qz' | 'network' | 'socket'> {
  const { print_type, qz_host, printer, name, cashier, multiple_cashier } = posProfile;
  const format = kind === 'estimate' ? resolveEstimateFormat(posProfile) : resolveBillFormat(posProfile, printFormat);
  // An estimate is not the final bill: it must not mark the order as printed or free the table.
  const markPrinted = kind === 'bill';

  if (print_type === 'qz') {
    if (!qz_host) {
      throw new Error('QZ host is not set');
    }
    const html = await getInvoicePrintHtml(orderId, format);
    await printWithQz(qz_host, html);
    if (markPrinted) await updatePrintStatus(orderId);
    return 'qz';
  } else if (print_type === 'network') {
    if (cashier && !multiple_cashier) {
      await networkPrint(orderId, printer as string, format);
    } else {
      await selectNetworkPrinter(orderId, name, format);
    }
    if (markPrinted) await updatePrintStatus(orderId);
    return 'network';
  } else {
    await printInHiddenFrame(buildPrintViewUrl('POS Invoice', orderId, format, true));
    if (markPrinted) await updatePrintStatus(orderId);
    return 'socket';
  }
}
