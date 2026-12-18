import { useState } from 'react';
import { AlertTriangle, ChevronDown, ClipboardCheck, Info } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { Button, cn } from '@trevo/ui';
import type { StockData } from '../../services/stock';
import { useIsPhone } from '../reports/useIsPhone';

interface Props {
  stock: StockData;
  hasBought: boolean;
  onCount: () => void;
  onSample: () => void;
  /** Opens the ingredient list, where each price is typed. */
  onPrices?: () => void;
  onRetry: () => void;
}

interface NoticeProps {
  tone: 'blue' | 'amber';
  role: 'status' | 'alert';
  icon: LucideIcon;
  /** The first sentence: always shown. */
  lead: string;
  /** The rest of the message. On phones it hides behind a "Details" button; elsewhere it is shown. */
  more?: string;
  action: string;
  onAction: () => void;
}

const TONES = {
  blue: 'border-blue-200 bg-blue-50 text-blue-900',
  amber: 'border-amber-200 bg-amber-50 text-amber-900',
};

/** One banner: a short line and one button on a single row; long text folds away on phones. */
const Notice: React.FC<NoticeProps> = ({ tone, role, icon: Icon, lead, more, action, onAction }) => {
  const phone = useIsPhone();
  const [open, setOpen] = useState(false);
  const folded = phone && !!more;
  const lines = (
    <span className="flex min-w-0 flex-1 items-start gap-2.5">
      <Icon aria-hidden="true" className="mt-0.5 h-4 w-4 shrink-0" />
      <span>
        {lead}
        {!folded && more ? ` ${more}` : ''}
      </span>
    </span>
  );
  const button = (
    <Button variant="outline" size="sm" className="shrink-0" onClick={onAction}>
      {action}
    </Button>
  );
  return (
    <div role={role} className={cn('enter-fade rounded-xl border px-3 py-2 text-sm sm:px-4 sm:py-3', TONES[tone])}>
      {folded ? (
        <>
          {/* Phone: one sentence on top; "Details" and the action sit on one row under it (they wrap on very narrow screens). */}
          <div className="flex items-start">{lines}</div>
          <div className="mt-0.5 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
            <Button
              type="button"
              variant="plain"
              size="auto"
              aria-expanded={open}
              onClick={() => setOpen((v) => !v)}
              className="min-h-11 justify-start gap-1 rounded-md ps-[26px] pe-2 font-medium underline-offset-2 hover:underline"
            >
              Details
              <ChevronDown aria-hidden="true" className={cn('h-4 w-4 transition-transform duration-[180ms] ease-out motion-reduce:transition-none', open && 'rotate-180')} />
            </Button>
            {button}
          </div>
          <div className={cn('grid transition-[grid-template-rows,opacity] duration-[180ms] ease-out motion-reduce:transition-none', open ? 'grid-rows-[1fr] opacity-100' : 'invisible grid-rows-[0fr] opacity-0')}>
            <p className="overflow-hidden ps-[26px]">{more}</p>
          </div>
        </>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 [&>span]:min-w-[10rem]">
          {lines}
          {button}
        </div>
      )}
    </div>
  );
};

/** Banners above the stock tabs: day-end count due, example prices, bills that did not reduce stock. */
export const StockNotices: React.FC<Props> = ({ stock, hasBought, onCount, onSample, onPrices, onRetry }) => (
  <>
    {stock.day_end_check && !stock.counted_today && hasBought && (
      <Notice
        tone="blue"
        role="status"
        icon={ClipboardCheck}
        lead="Day-end count not done today."
        more="Count the shelf at closing and Trevo shows what went missing."
        action="Count now"
        onAction={onCount}
      />
    )}

    {stock.sample_prices && (
      <Notice
        tone="amber"
        role="status"
        icon={Info}
        lead="The ingredient prices are examples from the sample restaurant."
        more="Open an ingredient and type your real price before you trust cost and profit."
        action="Sample restaurant"
        onAction={onSample}
      />
    )}

    {!!stock.no_price?.length && (
      <Notice
        tone="amber"
        role="status"
        icon={Info}
        lead={`${stock.no_price.length} ingredient${stock.no_price.length === 1 ? ' has' : 's have'} no price, so profit is too high.`}
        more={`A dish made with them counts as costing nothing. Type a price for: ${stock.no_price.slice(0, 5).join(', ')}${stock.no_price.length > 5 ? '...' : ''}.`}
        action="Set prices"
        onAction={onPrices ?? (() => undefined)}
      />
    )}

    {!!stock.pending_bills && (
      <Notice
        tone="amber"
        role="alert"
        icon={AlertTriangle}
        lead={`${stock.pending_bills} paid bill(s) have not reduced stock yet.`}
        action="Update stock now"
        onAction={onRetry}
      />
    )}
  </>
);
