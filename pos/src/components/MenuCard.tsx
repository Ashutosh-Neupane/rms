import { FC, useState } from 'react';
import { cn } from '@ury/ui';
import { Plus } from 'lucide-react';
import { formatCurrency } from '@ury/core';

interface MenuCardProps {
  id: string;
  name: string;
  price: number;
  item_image: string | null;
  course?: string;
  item: string;
  /** Units of this dish currently in the cart. */
  qty?: number;
  /** 1 = veg, 0 = non-veg, null/undefined = unmarked. */
  isVeg?: 0 | 1 | null;
  soldOut?: boolean;
  onClick?: () => void;
  /** Touch layouts: one-tap add (a tap on the tile itself opens the customise dialog). */
  onQuickAdd?: () => void;
  disabled?: boolean;
}

const FoodMark: FC<{ veg: boolean }> = ({ veg }) => (
  <span
    title={veg ? 'Veg' : 'Non-veg'}
    className={cn(
      'flex h-4 w-4 items-center justify-center rounded-[3px] border-[1.5px] bg-white',
      veg ? 'border-green-600' : 'border-red-600'
    )}
  >
    <span className={cn('h-2 w-2 rounded-full', veg ? 'bg-green-600' : 'bg-red-600')} />
  </span>
);

const MenuCard: FC<MenuCardProps> = ({
  name,
  price,
  item_image,
  course,
  qty = 0,
  isVeg,
  soldOut,
  onClick,
  onQuickAdd,
  disabled,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const blocked = disabled || soldOut;
  const showImage = Boolean(item_image) && !imgFailed;

  return (
    <div
      role="button"
      tabIndex={blocked ? -1 : 0}
      aria-label={name}
      aria-disabled={blocked}
      onClick={blocked ? undefined : onClick}
      onKeyDown={(e) => {
        if (!blocked && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          onClick?.();
        }
      }}
      className={cn(
        'group relative flex cursor-pointer select-none flex-col overflow-hidden rounded-xl border bg-white shadow-xs transition-all duration-150 ease-out',
        'hover:border-gray-300 hover:shadow-md active:scale-[0.985] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
        qty > 0 ? 'border-primary ring-1 ring-primary/30' : 'border-gray-200',
        blocked && 'cursor-not-allowed opacity-60 hover:shadow-xs active:scale-100',
        disabled && !soldOut && 'pointer-events-none'
      )}
    >
      <div className="relative aspect-[3/2] w-full overflow-hidden bg-gray-100">
        {showImage ? (
          <img
            src={item_image ?? undefined}
            alt=""
            loading="lazy"
            onError={() => setImgFailed(true)}
            className={cn('h-full w-full object-cover transition-transform duration-300 group-hover:scale-105', soldOut && 'grayscale')}
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-primary-50 to-gray-100 text-2xl font-semibold text-primary-300">
            {name.slice(0, 2).toUpperCase()}
          </div>
        )}
        {isVeg != null && (
          <span className="absolute start-2 top-2">
            <FoodMark veg={isVeg === 1} />
          </span>
        )}
        {qty > 0 && (
          <span className="absolute end-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-primary px-1.5 text-xs font-semibold text-white shadow-sm">
            {qty}
          </span>
        )}
        {soldOut && (
          <span className="absolute inset-x-0 bottom-0 bg-gray-900/75 py-1 text-center text-xs font-semibold uppercase tracking-wide text-white">
            Sold out
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col gap-0.5 p-3">
        <h3 className="line-clamp-2 min-h-10 text-sm font-medium leading-5 text-gray-900" title={name}>
          {name}
        </h3>
        {course && (
          <p className="truncate text-caption text-gray-500" title={course}>
            {course}
          </p>
        )}
        <div className="mt-1 flex items-center justify-between">
          <span className="text-sm font-semibold tabular-nums text-gray-900">{formatCurrency(price)}</span>
          {onQuickAdd && !blocked && (
            <button
              type="button"
              aria-label={`Add ${name}`}
              onClick={(e) => {
                e.stopPropagation();
                onQuickAdd();
              }}
              className="-mb-1 -me-1 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-primary text-white shadow-sm transition-colors hover:bg-primary-700 active:bg-primary-800"
            >
              <Plus className="h-5 w-5" />
            </button>
          )}
        </div>
      </div>
    </div>
  );
};

export default MenuCard;
