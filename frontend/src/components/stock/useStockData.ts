import { useCallback, useEffect, useState } from 'react';
import { parseFrappeError } from '@trevo/core';
import { showToast } from '@trevo/ui';
import { stockService, type DishRecipe, type StockData } from '../../services/stock';

/** Loads the branch's stock and recipes; `retry` re-posts paid bills that did not reduce stock. */
export function useStockData(branch: string) {
  const [stock, setStock] = useState<StockData | null>(null);
  const [dishes, setDishes] = useState<DishRecipe[] | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [s, d] = await Promise.all([stockService.stock(branch), stockService.recipes(branch)]);
      setStock(s);
      setDishes(d);
      setError(null);
    } catch (err) {
      setError(parseFrappeError(err, 'Could not load stock'));
    }
  }, [branch]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = async () => {
    try {
      const { failed } = await stockService.retryBills(branch);
      if (failed) showToast.error(`${failed} bill(s) still could not update stock`);
      else showToast.success('Stock is up to date');
      void load();
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not update stock'));
    }
  };

  return { stock, dishes, error, load, retry };
}
