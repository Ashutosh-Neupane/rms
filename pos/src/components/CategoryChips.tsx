import { Star, LayoutGrid } from 'lucide-react';
import { cn } from '@ury/ui';
import { CategoryIcon } from '../lib/category-icons';
import { usePOSStore } from '../store/pos-store';
import { t } from '../i18n';

interface CategoryChipsProps {
  disabled?: boolean;
}

/** Course tabs: a horizontally scrolling pill row with item counts, on every screen size. */
const CategoryChips = ({ disabled }: CategoryChipsProps) => {
  const { selectedCategory, setSelectedCategory, categories, quickFilter, setQuickFilter, menuItems } = usePOSStore();

  const chip = (active: boolean) =>
    cn(
      'inline-flex h-10 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 text-sm font-medium transition-colors duration-150',
      'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40 disabled:cursor-not-allowed',
      active
        ? 'border-primary bg-primary text-white shadow-sm'
        : 'border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50'
    );
  const count = (active: boolean, n: number) => (
    <span
      className={cn(
        'rounded-full px-1.5 py-0.5 text-[11px] font-semibold leading-none tabular-nums',
        active ? 'bg-white/25 text-white' : 'bg-gray-100 text-gray-500'
      )}
    >
      {n}
    </span>
  );

  const allActive = selectedCategory === '' && quickFilter === 'all';
  const specialActive = quickFilter === 'special';
  const sellable = menuItems.filter((m) => !m.variant_of);

  return (
    <nav
      aria-label={t('pos_sidebar.categories')}
      className={cn(
        'flex shrink-0 gap-2 overflow-x-auto border-b border-gray-200 bg-white px-3 py-2.5 [scrollbar-width:none] sm:px-4',
        disabled && 'pointer-events-none opacity-50'
      )}
    >
      <button
        type="button"
        className={chip(allActive)}
        aria-pressed={allActive}
        disabled={disabled}
        onClick={() => {
          setSelectedCategory('');
          setQuickFilter('all');
        }}
      >
        <LayoutGrid className="h-4 w-4" />
        {t('pos_sidebar.all_items')}
        {count(allActive, sellable.length)}
      </button>
      <button
        type="button"
        className={chip(specialActive)}
        aria-pressed={specialActive}
        disabled={disabled}
        onClick={() => setQuickFilter(specialActive ? 'all' : 'special')}
      >
        <Star className="h-4 w-4" />
        {t('menu.special_items')}
      </button>
      {categories.map((category) => {
        const active = selectedCategory === category.name;
        const n = sellable.filter((m) => m.course === category.name).length;
        return (
          <button
            key={category.name}
            type="button"
            className={chip(active)}
            aria-pressed={active}
            disabled={disabled}
            onClick={() => setSelectedCategory(active ? '' : category.name)}
          >
            <CategoryIcon
              name={category.icon}
              courseName={category.name}
              className={cn('h-4 w-4', active ? 'text-white' : 'text-gray-500')}
            />
            {category.label}
            {count(active, n)}
          </button>
        );
      })}
    </nav>
  );
};

export default CategoryChips;
