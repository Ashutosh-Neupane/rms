import { useCallback, useEffect, useState } from 'react';
import type { MenuItemRecord } from '../components/menu/MenuItemViews';
import type { DishItem, TrevoMenuRecord } from '../components/menu/menuTypes';
import { loadBranchOptions, loadCourses, loadDishItems, loadMenuItems, loadMenusAndCourses, type CourseRecord } from '../services/menu';

/** The lists the Menu page shows: menus, courses, the dishes of the chosen menu, and what the forms pick from. */
export function useMenuData(activeBranchId: string) {
  const [menus, setMenus] = useState<TrevoMenuRecord[]>([]);
  const [selectedMenu, setSelectedMenu] = useState<string>('');
  const [availableCourses, setAvailableCourses] = useState<CourseRecord[]>([]);
  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [branchOptions, setBranchOptions] = useState<{ name: string; title?: string }[]>([]);
  const [allItems, setAllItems] = useState<DishItem[]>([]);

  const fetchMenus = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const loaded = await loadMenusAndCourses(activeBranchId);
      if (!isCurrent()) return;
      setMenus(loaded.menus);
      setAvailableCourses(loaded.courses);
      if (loaded.menus.length > 0) {
        setSelectedMenu(loaded.menus[0].name);
      } else {
        setItems([]);
        setLoading(false);
      }
    } catch {
      if (isCurrent()) {
        setMenus([]);
        setItems([]);
        setLoading(false);
      }
    }
  }, [activeBranchId]);

  const fetchMenuItems = useCallback(async (menuName: string, isCurrent: () => boolean = () => true) => {
    if (!menuName) return;
    setLoading(true);
    try {
      const loaded = await loadMenuItems(menuName, menus);
      if (isCurrent()) setItems(loaded);
    } catch {
      if (isCurrent()) setItems([]);
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [menus]);

  const fetchCourses = useCallback(async () => {
    try {
      setAvailableCourses(await loadCourses(activeBranchId));
    } catch {
      // silently ignore
    }
  }, [activeBranchId]);

  const fetchBranches = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const branches = await loadBranchOptions(activeBranchId);
      if (isCurrent()) setBranchOptions(branches);
    } catch {
      if (isCurrent()) setBranchOptions([]);
    }
  }, [activeBranchId]);

  const fetchAllItems = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const dishes = await loadDishItems();
      if (isCurrent()) setAllItems(dishes);
    } catch {
      if (isCurrent()) setAllItems([]);
    }
  }, []);

  useEffect(() => {
    let active = true;
    void fetchMenus(() => active);
    void fetchBranches(() => active);
    void fetchAllItems(() => active);
    return () => {
      active = false;
    };
  }, [fetchAllItems, fetchBranches, fetchMenus]);

  useEffect(() => {
    let active = true;
    if (selectedMenu) void fetchMenuItems(selectedMenu, () => active);
    return () => {
      active = false;
    };
  }, [fetchMenuItems, selectedMenu]);

  return {
    menus, selectedMenu, setSelectedMenu,
    availableCourses, setAvailableCourses,
    items, loading, branchOptions, allItems,
    fetchMenus, fetchMenuItems, fetchCourses, fetchAllItems,
  };
}
