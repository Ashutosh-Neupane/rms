import { useState } from 'react';
import { usePOSStore } from '../store/pos-store';
import { useRootStore } from '../store/root-store';
import { SegmentedControl } from '@ury/ui';
import PaxPromptSheet from './PaxPromptSheet';
import TableSelectionDialog from './TableSelectionDialog';
import { DEFAULT_ORDER_TYPE, DINE_IN, ORDER_TYPES , type OrderType} from '../data/order-types';
import { HandPlatter } from 'lucide-react';
import { isUserRestrictedFromTableOrders } from '@ury/core';
import { formatMergedTableLabel } from '../lib/table-utils';
import { t } from '../i18n';

interface OrderTypeSelectProps {
  disabled?: boolean;
}

const OrderTypeSelect = ({ disabled }: OrderTypeSelectProps) => {
  const { selectedOrderType, setSelectedOrderType, setNoOfPax, selectedTable, tableOrder, posProfile, isUpdatingOrder } = usePOSStore();
  const { user } = useRootStore();
  const [showTableDialog, setShowTableDialog] = useState(false);
  const [paxTable, setPaxTable] = useState<string | null>(null);

  // Check if user is restricted from table orders
  const isRestrictedFromTableOrders = isUserRestrictedFromTableOrders(user, posProfile);

  const handleOrderTypeSelect = (type: OrderType) => {
    // Prevent selecting "Dine In" if user is restricted
    if (type === DINE_IN && isRestrictedFromTableOrders) {
      return;
    }
    
    setSelectedOrderType(type);
    if (type === DINE_IN) {
      setShowTableDialog(true);
    }
  };

  const handleTableDialogClose = () => {
    setShowTableDialog(false);
    // Use a timeout to allow state to update before checking
    setTimeout(() => {
      const currentState = usePOSStore.getState();
      if (currentState.selectedOrderType === DINE_IN && !currentState.selectedTable) {
        setSelectedOrderType(DEFAULT_ORDER_TYPE);
      } else if (currentState.selectedOrderType === DINE_IN && currentState.selectedTable && !currentState.isUpdatingOrder) {
        // A free table was just picked for a new order: ask for the guest count.
        setPaxTable(currentState.selectedTable);
      }
    }, 100);
  };

  const tableDisplayLabel =
    selectedTable && tableOrder?.message?.restaurant_table
      ? formatMergedTableLabel(
          tableOrder.message.restaurant_table,
          tableOrder.message.custom_merged_tables
        )
      : selectedTable;

  const options = ORDER_TYPES.map(({ value, icon: Icon }) => {
    let isUpdatingDisabled = isUpdatingOrder;
    if (isUpdatingOrder && posProfile?.edit_order_type) {
      const isCurrentTypeToggleable = selectedOrderType === 'Take Away' || selectedOrderType === 'Delivery';
      const isValueToggleable = value === 'Take Away' || value === 'Delivery';
      if (isCurrentTypeToggleable && isValueToggleable) isUpdatingDisabled = false;
    }
    const isDisabled = disabled || (value === DINE_IN && isRestrictedFromTableOrders) || isUpdatingDisabled;
    return {
      value,
      disabled: isDisabled,
      icon: <Icon className="h-4 w-4" />,
      label: t(`order_types.${value.toLowerCase().replace(/ /g, '_')}`),
    };
  });

  return (
    <div className="space-y-2">
      <SegmentedControl
        aria-label="Order type"
        value={selectedOrderType}
        onValueChange={handleOrderTypeSelect}
        options={options}
        size="sm"
        className="flex w-full flex-wrap"
        itemClassName="h-8 flex-1 basis-[30%] px-2"
      />

      {selectedOrderType === DINE_IN && selectedTable && (
        <button
          type="button"
          onClick={() => setShowTableDialog(true)}
          disabled={disabled}
          className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-full border border-primary/30 bg-primary-50 px-3 text-sm font-medium text-primary-700 transition-colors hover:bg-primary-100 disabled:cursor-not-allowed disabled:opacity-50"
        >
          <HandPlatter className="h-4 w-4" /> {tableDisplayLabel}
        </button>
      )}

      <PaxPromptSheet
        table={paxTable}
        onCancel={() => setPaxTable(null)}
        onConfirm={(pax) => {
          setNoOfPax(pax);
          setPaxTable(null);
        }}
      />
      {showTableDialog && <TableSelectionDialog onClose={handleTableDialogClose} />}
    </div>
  );
};

export default OrderTypeSelect;
