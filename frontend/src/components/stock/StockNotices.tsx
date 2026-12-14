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
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">
        <span>Day-end count not done today. Count the shelf at closing and Trevo shows what went missing.</span>
        <Button variant="outline" size="sm" onClick={onCount}>Count now</Button>
      </div>
    )}

    {stock.sample_prices && (
      <div role="status" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <span>The ingredient prices are examples from the sample restaurant. Open an ingredient and type your real price before you trust cost and profit.</span>
        <Button variant="outline" size="sm" onClick={onSample}>Sample restaurant</Button>
      </div>
    )}

    {!!stock.pending_bills && (
      <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
        <span>{stock.pending_bills} paid bill(s) have not reduced stock yet.</span>
        <Button variant="outline" size="sm" onClick={onRetry}>Update stock now</Button>
      </div>
    )}
  </>
);
