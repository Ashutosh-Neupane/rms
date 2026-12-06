import { useState, useRef, useEffect } from 'react';
import { t } from '../i18n';
import CategoryChips from '../components/CategoryChips';
import OrderPanel from '../components/OrderPanel';
import ProductDialog from '../components/ProductDialog';
import MenuList from '../components/MenuList';
import { usePOSStore, type MenuItem } from '../store/pos-store';
import { useIsDesktop } from '../lib/useMediaQuery';
import { Spinner } from '@ury/ui';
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
  const clickTimerRef = useRef<NodeJS.Timeout | null>(null);
  const clickCountRef = useRef(0);

  useEffect(() => {
    return () => {
      if (clickTimerRef.current) {
        clearTimeout(clickTimerRef.current);
      }
    };
  }, []);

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

    clickCountRef.current += 1;
    
    if (clickTimerRef.current) {
      clearTimeout(clickTimerRef.current);
    }

    clickTimerRef.current = setTimeout(() => {
      if (clickCountRef.current === 1) {
        // Single click - add to cart
        addToOrder({ ...item, quantity: 1 });
      } else if (clickCountRef.current >= 2) {
        // Double click - open dialog
        setSelectedItem(item);
        setIsDialogOpen(true);
      }
      clickCountRef.current = 0;
    }, 250); // 250ms threshold for double click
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
          <button 
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 bg-primary-600 text-white rounded-md hover:bg-primary-700"
          >
            Retry
          </button>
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
