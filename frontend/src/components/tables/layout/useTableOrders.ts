import { useEffect, useState } from 'react';
import { showToast } from '@trevo/ui';
import { getTableOrders, type TableOrderSummary } from './layoutModel';

/** Which tables have an open order right now. */
export function useTableOrders(branch?: string) {
  const [tableOrders, setTableOrders] = useState<Record<string, TableOrderSummary>>({});
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [orderLoadError, setOrderLoadError] = useState(false);

  useEffect(() => {
    let active = true;
    setIsLoadingOrders(true);
    setOrdersLoaded(false);
    setOrderLoadError(false);

    getTableOrders(branch)
      .then((orders) => {
        if (!active) return;
        setTableOrders(orders);
        setOrdersLoaded(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error('Failed to load open table orders', error);
        setTableOrders({});
        setOrderLoadError(true);
        showToast.error('Could not load table status. Please refresh and try again.');
      })
      .finally(() => {
        if (active) setIsLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [branch]);

  return { tableOrders, isLoadingOrders, ordersLoaded, orderLoadError };
}
