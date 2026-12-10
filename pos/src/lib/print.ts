import { printWithQz } from '@trevo/core';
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
 * 'bill' prints the final bill and needs a paid order; 'estimate' prints a provisional,
 * non-fiscal slip before payment. The server enforces this and records which was printed.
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

  if (print_type === 'qz') {
    if (!qz_host) {
      throw new Error('QZ host is not set');
    }
    const html = await getInvoicePrintHtml(orderId, format);
    await printWithQz(qz_host, html);
    await updatePrintStatus(orderId);
    return 'qz';
  } else if (print_type === 'network') {
    if (cashier && !multiple_cashier) {
      await networkPrint(orderId, printer as string, format);
    } else {
      await selectNetworkPrinter(orderId, name, format);
    }
    await updatePrintStatus(orderId);
    return 'network';
  } else {
    await printInHiddenFrame(buildPrintViewUrl('POS Invoice', orderId, format, true));
    await updatePrintStatus(orderId);
    return 'socket';
  }
}

export interface OfflineEstimateLine {
  name: string;
  qty: number;
  amount: number;
  note?: string;
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c] ?? c);

/**
 * Estimate slip drawn on the phone, for when there is no connection. It is never a tax bill:
 * it says so on the paper, and the real bill can only be printed after payment, online.
 */
export function printOfflineEstimate(opts: {
  title: string;
  where: string;
  lines: OfflineEstimateLine[];
  total: number;
  money: (n: number) => string;
  /** QZ Tray address from the POS profile. QZ runs next to the printer, so it works with no internet. */
  qzHost?: string | null;
}): Promise<void> {
  const rows = opts.lines
    .map(
      (l) =>
        `<tr><td>${l.qty} x ${esc(l.name)}${l.note ? `<br><small>${esc(l.note)}</small>` : ''}</td><td class="r">${esc(opts.money(l.amount))}</td></tr>`,
    )
    .join('');
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    @page{size:80mm auto;margin:4mm}body{font:13px/1.35 system-ui,sans-serif;width:72mm;margin:0}
    h1{font-size:15px;text-align:center;margin:0 0 2px}p{margin:2px 0;text-align:center}
    table{width:100%;border-collapse:collapse;margin:8px 0}td{padding:2px 0;vertical-align:top}.r{text-align:right;white-space:nowrap}
    .t td{border-top:1px solid #000;font-weight:700;padding-top:4px}small{color:#444}
  </style></head><body>
    <h1>${esc(opts.title)}</h1><p>${esc(opts.where)}</p><p>${esc(new Date().toLocaleString())}</p>
    <table>${rows}<tr class="t"><td>Total (taxes included)</td><td class="r">${esc(opts.money(opts.total))}</td></tr></table>
    <p><strong>ESTIMATE - NOT A TAX INVOICE</strong></p>
    <p>Printed without a connection. The tax invoice is given after payment.</p>
  </body></html>`;
  if (opts.qzHost) return printWithQz(opts.qzHost, html);
  return new Promise((resolve, reject) => {
    const frame = document.createElement('iframe');
    frame.setAttribute('aria-hidden', 'true');
    frame.style.cssText = 'position:fixed;right:0;bottom:0;width:1px;height:1px;border:0;opacity:0';
    frame.onload = () => {
      try {
        frame.contentWindow?.focus();
        frame.contentWindow?.print();
        resolve();
      } catch (e) {
        reject(e instanceof Error ? e : new Error('Could not print'));
      }
      window.setTimeout(() => frame.remove(), 60_000);
    };
    frame.srcdoc = html;
    document.body.appendChild(frame);
  });
}
