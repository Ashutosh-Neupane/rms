import { Star, LayoutGrid } from 'lucide-react';
import { Button, cn } from '@trevo/ui';
import { CategoryIcon } from '../lib/category-icons';
import { usePOSStore } from '../store/pos-store';
import { t } from '../i18n';

interface CategoryChipsProps {
  disabled?: boolean;
}

/** Course tabs: a horizontally scrolling pill row with item counts, on every screen size. */
const CategoryChips = ({ disabled }: CategoryChipsProps) => {
  const { selectedCategory, setSelectedCategory, categories, quickFilter, setQuickFilter, menuItems } = usePOSStore();

  const chipClass = 'shrink-0 gap-2 rounded-full px-4';
  const count = (active: boolean, n: number) => (
    <span
      className={cn(
        'rounded-full px-1.5 py-0.5 text-xs font-semibold leading-none tabular-nums',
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
      <Button size="sm" variant={allActive ? 'default' : 'outline'}
        type="button"
        className={chipClass}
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
      </Button>
      <Button size="sm" variant={specialActive ? 'default' : 'outline'}
        type="button"
        className={chipClass}
        aria-pressed={specialActive}
        disabled={disabled}
        onClick={() => setQuickFilter(specialActive ? 'all' : 'special')}
      >
        <Star className="h-4 w-4" />
        {t('menu.special_items')}
      </Button>
      {categories.map((category) => {
        const active = selectedCategory === category.name;
        const n = sellable.filter((m) => m.course === category.name).length;
        return (
          <Button size="sm" variant={active ? 'default' : 'outline'}
            key={category.name}
            type="button"
            className={chipClass}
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
          </Button>
        );
      })}
    </nav>
  );
};

export default CategoryChips;
