import { AlertTriangle, ClipboardCheck, Info } from 'lucide-react';
import { Button } from '@trevo/ui';
import type { StockData } from '../../services/stock';

interface Props {
  stock: StockData;
  hasBought: boolean;
  onCount: () => void;
  onSample: () => void;
  onRetry: () => void;
}

/** Banners above the stock tabs: day-end count due, example prices, bills that did not reduce stock. */
export const StockNotices: React.FC<Props> = ({ stock, hasBought, onCount, onSample, onRetry }) => (
  <>
    {stock.day_end_check && !stock.counted_today && hasBought && (
      <div role="status" className="enter-fade flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <span className="flex min-w-0 flex-1 basis-64 items-start gap-2.5"><ClipboardCheck aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><span>Day-end count not done today. Count the shelf at closing and Trevo shows what went missing.</span></span>
        <Button variant="outline" size="sm" onClick={onCount}>Count now</Button>
      </div>
    )}

    {stock.sample_prices && (
      <div role="status" className="enter-fade flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <span className="flex min-w-0 flex-1 basis-64 items-start gap-2.5"><Info aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><span>The ingredient prices are examples from the sample restaurant. Open an ingredient and type your real price before you trust cost and profit.</span></span>
        <Button variant="outline" size="sm" onClick={onSample}>Sample restaurant</Button>
      </div>
    )}

    {!!stock.pending_bills && (
      <div role="alert" className="enter-fade flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <span className="flex min-w-0 flex-1 basis-64 items-start gap-2.5"><AlertTriangle aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" /><span>{stock.pending_bills} paid bill(s) have not reduced stock yet.</span></span>
        <Button variant="outline" size="sm" onClick={onRetry}>Update stock now</Button>
      </div>
    )}
  </>
);
