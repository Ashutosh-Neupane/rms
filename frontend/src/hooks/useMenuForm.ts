import { useState } from 'react';
import { showToast } from '@trevo/ui';
import { emptyNewMenu, type DishItem, type MenuItemRow } from '../components/menu/menuTypes';
import { createMenu, resolveBulkRows, type BulkRow, type CourseRecord } from '../services/menu';

const createEmptyRow = (): MenuItemRow => ({
  id: `row-${Math.random().toString(36).slice(2, 11)}`,
  item: '',
  item_name: '',
  price: '',
});

interface Deps {
  activeBranchId: string;
  allItems: DishItem[];
  availableCourses: CourseRecord[];
  fetchAllItems: () => Promise<void>;
  fetchCourses: () => Promise<void>;
  fetchMenus: () => Promise<void>;
  setSelectedMenu: (name: string) => void;
}

/** State of the add menu form: its name, branch and the dishes with their prices. */
export function useMenuForm({ activeBranchId, allItems, availableCourses, fetchAllItems, fetchCourses, fetchMenus, setSelectedMenu }: Deps) {
  const [newMenu, setNewMenu] = useState(emptyNewMenu);
  const [newMenuRows, setNewMenuRows] = useState<MenuItemRow[]>([]);
  /** The row whose dish is being created in the dish form (go back to the menu form after). */
  const [creatingItemForRowIndex, setCreatingItemForRowIndex] = useState<number | null>(null);
  const [savingMenu, setSavingMenu] = useState<boolean>(false);

  const startAdd = () => {
    setNewMenu({ ...emptyNewMenu(), branch: activeBranchId !== 'all' ? activeBranchId : '' });
    setNewMenuRows([createEmptyRow()]);
    setCreatingItemForRowIndex(null);
  };

  const handleSaveMenu = async (e: React.FormEvent, onSaved: () => void) => {
    e.preventDefault();
    if (!newMenu.menu_name || !newMenu.branch) {
      showToast.error('Menu Name and Branch are required fields');
      return;
    }
    const validRows = newMenuRows.filter((r) => r.item);
    if (validRows.length === 0) {
      showToast.error('Please add at least one item to the menu');
      return;
    }

    setSavingMenu(true);
    try {
      await createMenu(newMenu, validRows, allItems);
      await fetchMenus();
      setSelectedMenu(newMenu.menu_name);
      showToast.success('Menu saved');
      onSaved();
    } catch (err) {
      console.error('Failed to create Trevo Menu', err);
      showToast.error('Failed to save menu');
    } finally {
      setSavingMenu(false);
    }
  };

  const handleBulkUploadParsed = async (parsedRows: BulkRow[]) => {
    showToast.info('Processing uploaded items...');
    try {
      const { rows, createdCount } = await resolveBulkRows(parsedRows, allItems, newMenuRows, availableCourses, activeBranchId);
      await Promise.all([fetchAllItems(), fetchCourses()]);
      setNewMenuRows([...newMenuRows.filter((r) => r.item), ...rows]);
      showToast.success(
        createdCount > 0
          ? `Successfully processed ${parsedRows.length} items (${createdCount} new items created).`
          : `Successfully processed ${parsedRows.length} items.`,
      );
    } catch (err) {
      console.error('Error processing bulk upload', err);
      showToast.error('Failed to process some uploaded items');
    }
  };

  return {
    newMenu, setNewMenu, newMenuRows, setNewMenuRows, createEmptyRow,
    creatingItemForRowIndex, setCreatingItemForRowIndex, savingMenu,
    startAdd, handleSaveMenu, handleBulkUploadParsed,
  };
}
