import * as React from 'react';
import { cn } from '../lib/cn';
import trevoMark from '../trevo-logo.svg';

export const TREVO_MARK_URL = trevoMark;

export interface TrevoLogoProps {
  /** Product name shown after the wordmark, e.g. "Restaurant", "POS", "Kitchen". */
  product?: string;
  /** Hide the wordmark and show only the mark (collapsed sidebars, small screens). */
  markOnly?: boolean;
  className?: string;
  size?: 'sm' | 'md' | 'lg';
}

const SIZES = {
  sm: { mark: 'h-6 w-6', word: 'text-base', product: 'text-[10px]' },
  md: { mark: 'h-8 w-8', word: 'text-lg', product: 'text-[11px]' },
  lg: { mark: 'h-11 w-11', word: 'text-2xl', product: 'text-xs' },
};

export const TrevoLogo: React.FC<TrevoLogoProps> = ({ product, markOnly, className, size = 'md' }) => {
  const s = SIZES[size];
  return (
    <span className={cn('inline-flex items-center gap-2 select-none', className)}>
      <img src={trevoMark} alt="Trevo" className={cn(s.mark, 'shrink-0')} />
      {!markOnly && (
        <span className="flex flex-col leading-none">
          <span className={cn('font-display font-bold tracking-tight text-gray-900', s.word)}>Trevo</span>
          {product && (
            <span className={cn('mt-0.5 font-semibold uppercase tracking-[0.14em] text-primary', s.product)}>
              {product}
            </span>
          )}
        </span>
      )}
    </span>
  );
};

export default TrevoLogo;
