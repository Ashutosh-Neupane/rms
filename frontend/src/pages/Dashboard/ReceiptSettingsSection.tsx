import React, { useEffect, useMemo, useState } from 'react';
import { Receipt } from 'lucide-react';
import { SegmentedControl } from '@trevo/ui';
import { call } from '@trevo/core';
import { SearchableSelect } from '../../components/common/SearchableSelect';

export type ReceiptField = 'print_format' | 'custom_estimate_print_format' | 'custom_kot_print_format';

export interface ReceiptValues {
  print_format: string;
  custom_estimate_print_format: string;
  custom_kot_print_format: string;
}

interface ReceiptSettingsSectionProps {
  values: ReceiptValues;
  onChange: (field: ReceiptField, value: string) => void;
  disabled: boolean;
}

interface NameRow {
  name: string;
}

const FIELDS: Array<{
  field: ReceiptField;
  label: string;
  hint: string;
  doctype: 'POS Invoice' | 'Trevo KOT';
  preview: PreviewKind;
}> = [
  { field: 'print_format', label: 'Bill format', hint: 'Printed for the final bill (80 mm thermal).', doctype: 'POS Invoice', preview: 'bill' },
  { field: 'custom_estimate_print_format', label: 'Estimate format', hint: 'Provisional slip, not a tax invoice.', doctype: 'POS Invoice', preview: 'estimate' },
  { field: 'custom_kot_print_format', label: 'KOT format', hint: 'Default kitchen ticket; a printer can override it.', doctype: 'Trevo KOT', preview: 'kot' },
];

type PreviewKind = 'bill' | 'estimate' | 'kot';

const PREVIEW_OPTIONS: Array<{ value: PreviewKind; label: string }> = [
  { value: 'bill', label: 'Bill' },
  { value: 'estimate', label: 'Estimate' },
  { value: 'kot', label: 'KOT' },
];

function unwrapList<T>(res: { message?: T[] } | T[] | undefined): T[] {
  if (!res) return [];
  return Array.isArray(res) ? res : res.message ?? [];
}

async function listNames(doctype: string, filters: Array<[string, string, string | number]>, orderBy?: string, limit = 100): Promise<string[]> {
  const res = await call<{ message?: NameRow[] } | NameRow[]>('frappe.client.get_list', {
    doctype,
    filters,
    fields: ['name'],
    order_by: orderBy,
    limit_page_length: limit,
  });
  return unwrapList(res).map((r) => r.name);
}

function printViewUrl(doctype: string, name: string, format: string): string {
  const params: Array<[string, string]> = [
    ['doctype', doctype],
    ['name', name],
    ['format', format],
    ['no_letterhead', '1'],
    ['letterhead', 'No Letterhead'],
    ['settings', '{}'],
    ['_lang', 'en'],
  ];
  return `/printview?${params.map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join('&')}`;
}

/** POS Profile "Receipt" section: pick bill / estimate / KOT print formats and preview them on the latest document. */
export const ReceiptSettingsSection: React.FC<ReceiptSettingsSectionProps> = ({ values, onChange, disabled }) => {
  const [invoiceFormats, setInvoiceFormats] = useState<string[]>([]);
  const [kotFormats, setKotFormats] = useState<string[]>([]);
  const [latestInvoice, setLatestInvoice] = useState<string | null>(null);
  const [latestKot, setLatestKot] = useState<string | null>(null);
  const [preview, setPreview] = useState<PreviewKind>('bill');

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const [invFormats, kFormats, invoices, kots] = await Promise.all([
          listNames('Print Format', [['doc_type', '=', 'POS Invoice'], ['disabled', '=', 0]], 'name asc'),
          listNames('Print Format', [['doc_type', '=', 'Trevo KOT'], ['disabled', '=', 0]], 'name asc'),
          listNames('POS Invoice', [['docstatus', '<', 2]], 'creation desc', 1),
          listNames('Trevo KOT', [['docstatus', '<', 2]], 'creation desc', 1),
        ]);
        if (!active) return;
        setInvoiceFormats(invFormats);
        setKotFormats(kFormats);
        setLatestInvoice(invoices[0] ?? null);
        setLatestKot(kots[0] ?? null);
      } catch {
        // Selects stay empty and the preview shows its empty state.
      }
    };
    void load();
    return () => {
      active = false;
    };
  }, []);

  const previewSrc = useMemo(() => {
    if (preview === 'kot') {
      const format = values.custom_kot_print_format || 'Trevo KOT';
      return latestKot ? printViewUrl('Trevo KOT', latestKot, format) : null;
    }
    const format =
      preview === 'estimate'
        ? values.custom_estimate_print_format || 'Trevo Estimate'
        : values.print_format || 'Trevo Receipt';
    return latestInvoice ? printViewUrl('POS Invoice', latestInvoice, format) : null;
  }, [preview, values, latestInvoice, latestKot]);

  const sourceName = preview === 'kot' ? latestKot : latestInvoice;

  return (
    <div>
      <h4 className="font-bold text-gray-700 text-xs uppercase tracking-wider mb-3 pb-2 border-b border-gray-100 flex items-center gap-1.5">
        <Receipt className="w-3.5 h-3.5 text-primary" aria-hidden="true" />
        Receipt
      </h4>
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_340px] gap-6 items-start">
        <div className="space-y-4">
          {FIELDS.map(({ field, label, hint, doctype }) => {
            const names = doctype === 'Trevo KOT' ? kotFormats : invoiceFormats;
            const current = values[field];
            const listed = current && !names.includes(current) ? [current, ...names] : names;
            const options = [{ value: '', label: 'Use default' }, ...listed.map((n) => ({ value: n, label: n }))];
            return (
              <div key={field}>
                <label htmlFor={`receipt_${field}`} className="block font-semibold text-gray-700 mb-1.5">
                  {label}
                </label>
                <SearchableSelect
                  id={`receipt_${field}`}
                  disabled={disabled}
                  value={current}
                  onChange={(_, val) => onChange(field, val)}
                  options={options}
                  placeholder="Use default"
                  strict
                />
                <p className="mt-1 text-xs text-gray-500">{hint}</p>
              </div>
            );
          })}
          <p className="text-xs text-gray-500">
            Formats ship with the app: Trevo Receipt, Trevo Estimate and Trevo KOT. Leave a field empty to use the default.
          </p>
        </div>

        <div className="rounded-lg border border-gray-200 bg-gray-50 p-3">
          <div className="flex items-center justify-between gap-2 mb-2">
            <SegmentedControl<PreviewKind>
              size="sm"
              aria-label="Preview"
              value={preview}
              onValueChange={setPreview}
              options={PREVIEW_OPTIONS}
            />
          </div>
          {previewSrc ? (
            <>
              <iframe
                key={previewSrc}
                title={`${preview} preview`}
                src={previewSrc}
                sandbox="allow-same-origin"
                className="w-full h-[460px] rounded-md border border-gray-200 bg-white"
              />
              <p className="mt-1.5 text-xs text-gray-500">Live preview of {sourceName}</p>
            </>
          ) : (
            <p className="py-10 text-center text-sm text-gray-500">
              No {preview === 'kot' ? 'KOT' : 'bill'} yet to preview. Take an order first.
            </p>
          )}
        </div>
      </div>
    </div>
  );
};
