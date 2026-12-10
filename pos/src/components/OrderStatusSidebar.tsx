import { Button, cn } from '@trevo/ui';
import { getOrderStatusTypes, OrderStatusType } from '../data/order-types';
import { usePOSStore } from '../store/pos-store';
import { t } from '../i18n';

interface OrderStatusSidebarProps {
  disabled?: boolean;
  selectedStatus: OrderStatusType;
  setSelectedStatus: (status: OrderStatusType) => void;
}

/** Status tabs, shown as a bar above the order list. */
const OrderStatusSidebar = ({ disabled, selectedStatus, setSelectedStatus }: OrderStatusSidebarProps) => {
  const { posProfile } = usePOSStore();
  const statusTypes = getOrderStatusTypes(posProfile?.view_all_status);

  return (
    <div className={cn('border-b border-gray-200 bg-white px-4 py-3', disabled && 'pointer-events-none opacity-50')}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="-mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1" role="tablist" aria-label={t('orders.status_title')}>
          {statusTypes.map((status) => {
            const active = selectedStatus === status.value;
            return (
              <Button size="sm" variant={active ? 'default' : 'outline'}
                key={status.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedStatus(status.value as OrderStatusType)}
                className="shrink-0 rounded-full px-4"
              >
                {t(`order_status_types.${status.value.toLowerCase().replace(/ /g, '_')}`)}
              </Button>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default OrderStatusSidebar;
