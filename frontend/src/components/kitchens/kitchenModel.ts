import type { ItemGroupRow } from './KitchenParts';

export const createEmptyItemGroupRow = (): ItemGroupRow => ({
  id: `ig-row-${Math.random().toString(36).substring(2, 9)}`,
  item_group: '',
});
