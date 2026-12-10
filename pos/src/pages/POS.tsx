import { useState } from 'react';
import { t } from '../i18n';
import CategoryChips from '../components/CategoryChips';
import OrderPanel from '../components/OrderPanel';
import ProductDialog from '../components/ProductDialog';
import MenuList from '../components/MenuList';
import { usePOSStore, type MenuItem } from '../store/pos-store';
import { useIsDesktop } from '../lib/useMediaQuery';
import { Button, Spinner } from '@trevo/ui';
import InitialLoader from '../components/InitialLoader';

export default function POS() {
  const {
    setSelectedItem,
    addToOrder,
    loading,
    error,
    isMenuInteractionDisabled,
    isInitializing,
    menuItems,
  } = usePOSStore();
  
  const isDesktop = useIsDesktop();
  const [isDialogOpen, setIsDialogOpen] = useState(false);
  const handleItemClick = (item: MenuItem) => {
    if (isMenuInteractionDisabled()) return;

    // A dish with variants opens straight away: the guest must pick one.
    if (menuItems.some((m) => m.variant_of === item.item)) {
      setSelectedItem(item);
      setIsDialogOpen(true);
      return;
    }

    // Touch layout: a tap opens the customise dialog; the tile's "+" adds in one tap.
    if (!isDesktop) {
      setSelectedItem(item);
      setIsDialogOpen(true);
      return;
    }

    // Desktop: one click adds the dish. Notes and extras are set from the cart line.
    addToOrder({ ...item, quantity: 1 });
  };

  const handleQuickAdd = (item: MenuItem) => {
    if (isMenuInteractionDisabled()) return;
    // A dish with variants needs a choice first.
    if (menuItems.some((m) => m.variant_of === item.item)) {
      setSelectedItem(item);
      setIsDialogOpen(true);
      return;
    }
    addToOrder({ ...item, quantity: 1 });
  };

  if (isInitializing) {
    return <InitialLoader />;
  }

  if (error) {
    return (
      <div className="flex items-center justify-center h-screen">
        <div className="text-center">
          <p className="text-xl font-semibold text-red-600 mb-2">Failed to load POS</p>
          <p className="text-gray-600">{error}</p>
          <Button type="button" 
            onClick={() => window.location.reload()}
            className="mt-4"
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <Spinner message={t('common.loading_menu_items')} />
      </div>
    );
  }

  return (
    <div className="flex h-full overflow-hidden max-lg:flex-col">
      <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <CategoryChips disabled={isMenuInteractionDisabled()} />
        <MenuList onItemClick={handleItemClick} onQuickAdd={isDesktop ? undefined : handleQuickAdd} />
      </div>
      <OrderPanel />
      {isDialogOpen && <ProductDialog onClose={() => setIsDialogOpen(false)} />}
    </div>
  );
}
