import { getCurrencySymbol } from '@trevo/core';
import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Utensils, Search, Plus, LayoutGrid, List, Edit2, Check, X, Trash2, Layers } from 'lucide-react';
import { cn, Card, Button, Badge, Input, Spinner, showToast, CourseIcon, ItemThumb, SegmentedControl, Switch, Dialog, DialogContent, DialogTitle } from '@trevo/ui';
import { CourseIconPicker } from '../../components/menu/CourseIconPicker';
import { formatCurrency, call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { dashboardService } from '../../services/dashboard';
import SideDrawer from '../../components/layout/SideDrawer';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { DishRecipes } from '../../components/stock/DishRecipes';
import { RecipeEditor } from '../../components/stock/RecipeEditor';
import type { DishRecipe } from '../../services/stock';
import { MenuBulkUpload } from '../../components/common/MenuBulkUpload';

interface TrevoMenuRecord {
  name: string;
  menu_name: string;
}

interface MenuItemRecord {
  name?: string;
  item: string;
  item_name: string;
  course?: string;
  rate?: number;
  image?: string;
  special_dish?: number;
  disabled?: number;
  custom_variant_of?: string | null;
  /** How many variants the dish has (set by foldVariants). */
  variant_count?: number;
}

interface MenuDocument {
  name: string;
  items?: MenuItemRecord[];
}

interface VariantRow {
  key: string;
  label: string;
  rate: string;
  item?: string;
  /** '' = same as the dish. */
  food_type: string;
  /** "More" options open for this row. */
  open?: boolean;
}

interface DishVariantRecord {
  item: string;
  label: string;
  rate: number;
  disabled: number;
  food_type: string;
}

const VARIANTS_API = 'trevo.trevo.api.trevo_variants';

/** Variant rows (Chicken Momo) are edited inside their dish, so the list shows only the dish with a count. */
function foldVariants(rows: MenuItemRecord[]): MenuItemRecord[] {
  const counts: Record<string, number> = {};
  for (const r of rows) if (r.custom_variant_of && !r.disabled) counts[r.custom_variant_of] = (counts[r.custom_variant_of] || 0) + 1;
  return rows.filter((r) => !r.custom_variant_of).map((r) => ({ ...r, variant_count: counts[r.item] || 0 }));
}

const newVariantRow = (label = '', rate = '', food_type = ''): VariantRow => ({ key: Math.random().toString(36).slice(2), label, rate, food_type });

/** Item fields the dish form reads (custom_* fields come from trevo.trevo.api.trevo_menu). */
interface DishItem {
  custom_ingredient_type?: string | null;
  name: string;
  item_name: string;
  standard_rate?: number;
  custom_course?: string;
  image?: string;
  custom_food_type?: string;
  custom_prep_time?: number;
  custom_guest_description?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

const FOOD_TYPES = ['Veg', 'Non-Veg', 'Egg'] as const;

interface MenuItemRow {
  id: string;
  item: string;
  item_name: string;
  price: number | '';
}

type DrawerMode = 'none' | 'add-item' | 'edit-item' | 'add-menu' | 'add-course' | 'courses';

export const MenuPage: React.FC = () => {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [menus, setMenus] = useState<TrevoMenuRecord[]>([]);
  const [selectedMenu, setSelectedMenu] = useState<string>('');
  const [availableCourses, setAvailableCourses] = useState<{ name: string; icon?: string | null }[]>([]);
  /** The Add course form was opened from the Courses list (go back there after). */
  const courseFromList = useRef(false);
  /** Course whose icon grid is open in the Courses drawer. */
  const [iconCourse, setIconCourse] = useState<string | null>(null);

  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

  const [drawerMode, setDrawerMode] = useState<DrawerMode>('none');
  const [editingItem, setEditingItem] = useState<MenuItemRecord | null>(null);

  // Saving state for three handlers
  const [savingItem, setSavingItem] = useState<boolean>(false);
  const [savingMenu, setSavingMenu] = useState<boolean>(false);
  const [savingCourse, setSavingCourse] = useState<boolean>(false);
  const [previewImage, setPreviewImage] = useState<{ url: string; alt: string } | null>(null);
  const [recipeDish, setRecipeDish] = useState<DishRecipe | null>(null);
  const [recipeVersion, setRecipeVersion] = useState(0);
  const [variantRows, setVariantRows] = useState<VariantRow[]>([]);
  const variantsDirty = useRef(false);
  const [variantsLoading, setVariantsLoading] = useState(false);

  // Options for Branch and Price List selects
  const [branchOptions, setBranchOptions] = useState<{ name: string; title?: string }[]>([]);

  // Add/Edit item form state
  const [newItem, setNewItem] = useState({
    item_name: '',
    rate: '',
    course: '',
    image: '',
    image_name: '',
    new_course_name: '',
    is_adding_new_course: false,
    target_menu: '',
    special_dish: false,
    disabled: false,
    food_type: '',
    prep_time: '',
    description: '',
  });

  // Add new menu form state
  const [newMenu, setNewMenu] = useState({
    menu_name: '',
    branch: '',
    price_list: '',
  });

  // Add course form state
  const [newCourseName, setNewCourseName] = useState('');
  const [newCourseIcon, setNewCourseIcon] = useState('');
  const returnToAddItemFromCourse = useRef(false);

  // Add new menu item rows & global item options
  const [allItems, setAllItems] = useState<DishItem[]>([]);
  const [newMenuRows, setNewMenuRows] = useState<MenuItemRow[]>([]);
  const [creatingItemForRowIndex, setCreatingItemForRowIndex] = useState<number | null>(null);

  const createEmptyRow = (): MenuItemRow => ({
    id: `row-${Math.random().toString(36).substr(2, 9)}`,
    item: '',
    item_name: '',
    price: '',
  });

  const fetchMenus = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const [records, coursesRes] = await Promise.all([
        dashboardService.getModuleRecords<TrevoMenuRecord>('Trevo Menu', activeBranchId),
        dashboardService.getModuleRecords<{ name: string }>('Trevo Menu Course', activeBranchId),
      ]);
      if (!isCurrent()) return;
      setMenus(records);
      setAvailableCourses(coursesRes || []);
      if (records.length > 0) {
        setSelectedMenu(records[0].name);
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
      if (menuName === 'all') {
        const allMenuDocs = await Promise.all(
          menus.map((m) =>
            call<FrappeResponse<MenuDocument>>('frappe.client.get', {
              doctype: 'Trevo Menu',
              name: m.name,
            })
              .then((res) => res.message.items || [])
              .catch(() => [])
          )
        );
        if (isCurrent()) setItems(foldVariants(allMenuDocs.flat()));
      } else {
        const res = await call<FrappeResponse<MenuDocument>>('frappe.client.get', {
          doctype: 'Trevo Menu',
          name: menuName,
        });
        if (!isCurrent()) return;
        const menuDoc = res.message;
        setItems(foldVariants(menuDoc.items || []));
      }
    } catch {
      if (isCurrent()) {
        setItems([]);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [menus]);

  const fetchCourses = useCallback(async () => {
    try {
      const coursesRes = await dashboardService.getModuleRecords<{ name: string; icon?: string | null }>('Trevo Menu Course', activeBranchId);
      setAvailableCourses(coursesRes || []);
    } catch {
      // silently ignore
    }
  }, [activeBranchId]);

  const fetchBranches = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const branches = await dashboardService.getModuleRecords<{ name: string; title?: string }>('Branch', activeBranchId);
      if (isCurrent()) setBranchOptions(branches || []);
    } catch {
      if (isCurrent()) setBranchOptions([]);
    }
  }, [activeBranchId]);

  const fetchAllItems = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const items = await dashboardService.getModuleRecords<DishItem>('Item', 'all');
      // Kitchen ingredients are items too, but never dishes.
      if (isCurrent()) setAllItems((items || []).filter((i) => !i.custom_ingredient_type));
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
    if (selectedMenu) {
      void fetchMenuItems(selectedMenu, () => active);
    }
    return () => {
      active = false;
    };
  }, [fetchMenuItems, selectedMenu]);

  const openAddItemDrawer = () => {
    setEditingItem(null);
    setVariantRows([]);
    variantsDirty.current = false;
    setPreviewImage(null);
    setNewItem({
      item_name: '',
      rate: '',
      course: '',
      image: '',
      image_name: '',
      new_course_name: '',
      is_adding_new_course: false,
      target_menu: selectedMenu === 'all' ? (menus[0]?.name || '') : selectedMenu,
      special_dish: false,
      disabled: false,
      food_type: '',
      prep_time: '',
      description: '',
    });
    setDrawerMode('add-item');
  };

  const openEditItemDrawer = (item: MenuItemRecord) => {
    setEditingItem(item);
    setPreviewImage(null);
    const matchedItem = allItems.find(i => i.name === item.item);
    const initialImage = item.image || matchedItem?.image || '';
    let initialImageName = '';
    if (initialImage) {
      initialImageName = initialImage.split('/').pop()?.split('?')[0] || 'attached_image.png';
      if (initialImageName.startsWith('data:')) {
        initialImageName = 'image.png';
      }
    }

    setNewItem({
      item_name: item.item_name || '',
      rate: item.rate?.toString() || '',
      course: item.course || '',
      image: initialImage,
      image_name: initialImageName,
      new_course_name: '',
      is_adding_new_course: false,
      target_menu: selectedMenu === 'all' ? (menus[0]?.name || '') : selectedMenu,
      special_dish: !!item.special_dish,
      disabled: !!item.disabled,
      food_type: matchedItem?.custom_food_type || '',
      prep_time: matchedItem?.custom_prep_time ? String(matchedItem.custom_prep_time) : '',
      description: matchedItem?.custom_guest_description || '',
    });
    setDrawerMode('edit-item');

    setVariantRows([]);
    variantsDirty.current = false;
    const menuForItem = selectedMenu === 'all' ? menus[0]?.name : selectedMenu;
    if (menuForItem && item.item) {
      setVariantsLoading(true);
      call
        .get<FrappeResponse<DishVariantRecord[]>>(`${VARIANTS_API}.get_dish_variants`, { menu: menuForItem, dish: item.item })
        .then((r) =>
          setVariantRows(
            r.message
              .filter((v) => !v.disabled)
              .map((v) => ({ ...newVariantRow(v.label, String(v.rate), v.food_type || ''), item: v.item })),
          ),
        )
        .catch(() => setVariantRows([]))
        .finally(() => setVariantsLoading(false));
    }
  };

  const saveVariants = async (menu: string, dish: string) => {
    if (!variantsDirty.current) return;
    await call.post(`${VARIANTS_API}.save_dish_variants`, {
      menu,
      dish,
      variants: JSON.stringify(
        variantRows
          .filter((v) => v.label.trim())
          .map((v) => ({ label: v.label.trim(), rate: parseFloat(v.rate) || 0, item: v.item, food_type: v.food_type })),
      ),
    });
  };

  const getItemImage = (item: MenuItemRecord): string | undefined => {
    if (item.image) return item.image;
    const matched = allItems.find(i => i.name === item.item);
    return matched?.image || undefined;
  };

  const openImagePreview = (item: MenuItemRecord) => {
    const url = getItemImage(item);
    if (url) setPreviewImage({ url, alt: item.item_name });
  };

  const [uploadingImage, setUploadingImage] = useState<boolean>(false);

  const extractFileUrl = (res: unknown): string | null => {
    const candidates = [res, isRecord(res) ? res.message : undefined];
    for (const candidate of candidates) {
      if (typeof candidate === 'string' && (candidate.startsWith('/') || candidate.startsWith('http'))) {
        return candidate;
      }
      if (!isRecord(candidate)) continue;
      for (const key of ['file_url', 'name'] as const) {
        const value = candidate[key];
        if (typeof value === 'string' && (value.startsWith('/') || value.startsWith('http'))) {
          return value;
        }
      }
    }
    return null;
  };

  const uploadImageFile = async (file: File): Promise<string> => {
    // 1. Primary Method: Standard Frappe multipart/form-data upload using fetch
    try {
      const formData = new FormData();
      formData.append('file', file, file.name);
      formData.append('filename', file.name);
      formData.append('file_name', file.name);
      formData.append('is_private', '0');

      const baseUrl = import.meta.env?.VITE_FRAPPE_BASE_URL || '';
      const uploadEndpoint = `${baseUrl}/api/method/upload_file`;

      const response = await fetch(uploadEndpoint, {
        method: 'POST',
        body: formData,
        headers: {
          'Accept': 'application/json',
          'X-Frappe-CSRF-Token': window.csrf_token || '',
        },
        credentials: 'include',
      });

      if (response.ok) {
        const resJson = await response.json();
        const url = extractFileUrl(resJson);
        if (url) return url;
      }
    } catch (err) {
      console.warn('multipart FormData upload failed, falling back to call("upload_file")', err);
    }

    // 2. Fallback: call upload_file RPC using base64 with explicit file_name
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onerror = () => reject(new Error('Failed to read image file'));
      reader.onload = async (event) => {
        const dataUrl = event.target?.result as string;
        if (!dataUrl) {
          reject(new Error('Failed to read image data'));
          return;
        }
        try {
          const base64Data = dataUrl.split(',')[1];
          const uploadRes = await call<FrappeResponse<unknown>>('upload_file', {
            file_name: file.name,
            filename: file.name,
            filedata: base64Data,
            is_private: 0,
          });
          const url = extractFileUrl(uploadRes);
          if (url) {
            resolve(url);
          } else {
            reject(new Error('Upload response did not contain a valid file URL'));
          }
        } catch (err: unknown) {
          reject(err);
        }
      };
      reader.readAsDataURL(file);
    });
  };

  const handleImageFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 5 * 1024 * 1024) {
      showToast.error('Image size must be under 5MB');
      return;
    }

    setUploadingImage(true);
    try {
      const fileUrl = await uploadImageFile(file);
      setNewItem(prev => ({
        ...prev,
        image: fileUrl,
        image_name: file.name,
      }));
      showToast.success('Image uploaded successfully');
    } catch (err: unknown) {
      console.error('Failed to upload image', err);
      showToast.error(`Failed to upload image: ${parseFrappeError(err, 'Server error')}`);
      e.target.value = '';
    } finally {
      setUploadingImage(false);
    }
  };

  const openAddMenuDrawer = () => {
    setNewMenu({
      menu_name: '',
      branch: activeBranchId !== 'all' ? activeBranchId : '',
      price_list: '',
    });
    setNewMenuRows([createEmptyRow()]);
    setCreatingItemForRowIndex(null);
    setDrawerMode('add-menu');
  };

  const openAddCourseDrawer = (fromAddItem = false) => {
    setNewCourseName('');
    setNewCourseIcon('');
    returnToAddItemFromCourse.current = fromAddItem;
    setDrawerMode('add-course');
  };

  const closeDrawer = () => {
    setPreviewImage(null);
    if (drawerMode === 'add-course' && !returnToAddItemFromCourse.current && courseFromList.current) {
      courseFromList.current = false;
      setDrawerMode('courses');
    } else if (returnToAddItemFromCourse.current) {
      returnToAddItemFromCourse.current = false;
      setDrawerMode('add-item');
    } else if (creatingItemForRowIndex !== null) {
      setCreatingItemForRowIndex(null);
      setDrawerMode('add-menu');
    } else {
      setDrawerMode('none');
    }
  };

  const handleSaveItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newItem.item_name || !newItem.rate) return;
    if (creatingItemForRowIndex === null && !newItem.target_menu) return;

    // Ensure image is a valid URL and not raw base64 data
    const sanitizedImage = newItem.image ? newItem.image.trim() : '';
    if (sanitizedImage.startsWith('data:') || sanitizedImage.startsWith('blob:')) {
      showToast.error('Invalid image data. Please upload the image again.');
      return;
    }

    setSavingItem(true);
    let resolvedCourse = newItem.course;
    const dishFields = {
      custom_food_type: newItem.food_type || '',
      custom_prep_time: parseInt(newItem.prep_time, 10) || 0,
      custom_guest_description: newItem.description.trim(),
    };

    try {
      // If adding a new course inline, create it first
      if (newItem.is_adding_new_course && newItem.new_course_name.trim()) {
        try {
          await call('frappe.client.insert', {
            doc: {
              doctype: 'Trevo Menu Course',
              course: newItem.new_course_name.trim(),
            },
          });
          resolvedCourse = newItem.new_course_name.trim();
          await fetchCourses();
        } catch (err) {
          console.error('Failed to create course', err);
        }
      }

      if (editingItem) {
        const res = await call<FrappeResponse<MenuDocument>>('frappe.client.get', { doctype: 'Trevo Menu', name: newItem.target_menu });
        const menuDoc = res.message;
        const menuItems = menuDoc.items || [];
        const rowIndex = menuItems.findIndex((row) => row.name === editingItem.name);
        if (rowIndex === -1) {
          showToast.error('Could not find the item to update');
          return;
        }
        menuDoc.items = menuItems;
        menuItems[rowIndex].item_name = newItem.item_name;
        menuItems[rowIndex].rate = parseFloat(newItem.rate);
        menuItems[rowIndex].course = resolvedCourse;
        menuItems[rowIndex].image = sanitizedImage || undefined;
        menuItems[rowIndex].special_dish = newItem.special_dish ? 1 : 0;
        menuItems[rowIndex].disabled = newItem.disabled ? 1 : 0;
        await call('frappe.client.save', { doc: menuDoc });

        if (editingItem.item) {
          try {
            await call('frappe.client.set_value', {
              doctype: 'Item',
              name: editingItem.item,
              fieldname: {
                image: sanitizedImage,
                custom_course: resolvedCourse,
                standard_rate: parseFloat(newItem.rate),
                ...dishFields,
              },
            });
          } catch (err) {
            console.error('Failed to update Item doc image', err);
          }
          await saveVariants(newItem.target_menu, editingItem.item);
        }
      } else {
        const insertRes = await call<FrappeResponse<DishItem>>('frappe.client.insert', {
          doc: {
            doctype: 'Item',
            item_code: newItem.item_name,
            item_name: newItem.item_name,
            item_group: 'All Item Groups',
            stock_uom: 'Nos',
            standard_rate: parseFloat(newItem.rate),
            is_sales_item: 1,
            is_stock_item: 0,
            custom_course: resolvedCourse,
            image: sanitizedImage || undefined,
            ...dishFields,
          },
        });
        const createdItem = insertRes.message;

        await fetchAllItems();

        if (creatingItemForRowIndex !== null) {
          const updatedRows = [...newMenuRows];
          updatedRows[creatingItemForRowIndex] = {
            ...updatedRows[creatingItemForRowIndex],
            item: createdItem.name,
            item_name: newItem.item_name,
            price: parseFloat(newItem.rate) || 0,
          };
          setNewMenuRows(updatedRows);
          
          setCreatingItemForRowIndex(null);
          setDrawerMode('add-menu');
        } else {
          const res = await call<FrappeResponse<MenuDocument>>('frappe.client.get', { doctype: 'Trevo Menu', name: newItem.target_menu });
          const menuDoc = res.message;
          if (!menuDoc.items) menuDoc.items = [];
          menuDoc.items.push({
            item: createdItem.name,
            item_name: newItem.item_name,
            course: resolvedCourse,
            rate: parseFloat(newItem.rate),
            image: sanitizedImage || undefined,
            special_dish: newItem.special_dish ? 1 : 0,
            disabled: newItem.disabled ? 1 : 0,
          });
          await call('frappe.client.save', { doc: menuDoc });
          await saveVariants(newItem.target_menu, createdItem.name);
        }
      }

      // Refresh both allItems and menu items so list view updates immediately with new/replaced/removed image
      await Promise.all([
        fetchAllItems(),
        creatingItemForRowIndex === null ? fetchMenuItems(selectedMenu) : Promise.resolve(),
      ]);

      showToast.success('Item saved');
      if (creatingItemForRowIndex === null) {
        closeDrawer();
      }
    } catch (err) {
      console.error('Failed to save Item', err);
      showToast.error(parseFrappeError(err, 'Failed to save item'));
    } finally {
      setSavingItem(false);
    }
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMenu.menu_name || !newMenu.branch) {
      showToast.error('Menu Name and Branch are required fields');
      return;
    }

    const validRows = newMenuRows.filter(r => r.item);
    if (validRows.length === 0) {
      showToast.error('Please add at least one item to the menu');
      return;
    }

    setSavingMenu(true);
    try {
      const itemsPayload = validRows.map(row => {
        const matchedItem = allItems.find(i => i.name === row.item);
        return {
          item: row.item,
          item_name: row.item_name || (matchedItem ? matchedItem.item_name : ''),
          rate: typeof row.price === 'number' ? row.price : Number.parseFloat(row.price) || 0,
          course: matchedItem?.custom_course || undefined,
        };
      });

      const createdMenuName = newMenu.menu_name;
      await call('frappe.client.insert', {
        doc: {
          doctype: 'Trevo Menu',
          name: createdMenuName,
          menu_name: createdMenuName,
          branch: newMenu.branch,
          items: itemsPayload,
        },
      });
      await fetchMenus();
      setSelectedMenu(createdMenuName);
      showToast.success('Menu saved');
      closeDrawer();
    } catch (err) {
      console.error('Failed to create Trevo Menu', err);
      showToast.error('Failed to save menu');
    } finally {
      setSavingMenu(false);
    }
  };

  const handleBulkUploadParsed = async (parsedRows: { name: string; course: string; price: number }[]) => {
    showToast.info('Processing uploaded items...');
    const resolvedRows: MenuItemRow[] = [];
    const updatedAllItems = [...allItems];
    let createdCount = 0;
    
    try {
      for (const row of parsedRows) {
        if (!row.name) continue;
        
        const isDuplicateInSelection = resolvedRows.some(r => r.item_name.toLowerCase() === row.name.toLowerCase());
        if (isDuplicateInSelection) continue;

        const isDuplicateInForm = newMenuRows.some(r => r.item_name.toLowerCase() === row.name.toLowerCase());
        if (isDuplicateInForm) continue;

        const matched = updatedAllItems.find(i => i.name.toLowerCase() === row.name.toLowerCase() || i.item_name.toLowerCase() === row.name.toLowerCase());
        
        let itemCode = '';
        let itemName = '';
        
        if (matched) {
          itemCode = matched.name;
          itemName = matched.item_name || matched.name;
        } else {
          const resolvedCourse = row.course;
          if (resolvedCourse) {
            const courseExists = availableCourses.some(c => c.name.toLowerCase() === resolvedCourse.toLowerCase());
            if (!courseExists) {
              try {
                await call('frappe.client.insert', {
                  doc: {
                    doctype: 'Trevo Menu Course',
                    course: resolvedCourse,
                  },
                });
                await fetchCourses();
              } catch (err) {
                console.error('Failed to create course', err);
              }
            }
          }

          const insertRes = await call<FrappeResponse<DishItem>>('frappe.client.insert', {
            doc: {
              doctype: 'Item',
              item_code: row.name,
              item_name: row.name,
              item_group: 'All Item Groups',
              stock_uom: 'Nos',
              standard_rate: row.price || 0,
              is_sales_item: 1,
              is_stock_item: 0,
              custom_course: resolvedCourse || undefined,
            },
          });
          const createdItem = insertRes.message;
          itemCode = createdItem.name;
          itemName = createdItem.item_name || row.name;
          
          updatedAllItems.push({
            name: itemCode,
            item_name: itemName,
            standard_rate: row.price,
            custom_course: resolvedCourse,
          });
          createdCount++;
        }
        
        resolvedRows.push({
          id: `row-${Math.random().toString(36).substr(2, 9)}`,
          item: itemCode,
          item_name: itemName,
          price: row.price || '',
        });
      }

      await fetchAllItems();

      const cleanedInitialRows = newMenuRows.filter(r => r.item);
      setNewMenuRows([...cleanedInitialRows, ...resolvedRows]);
      
      if (createdCount > 0) {
        showToast.success(`Successfully processed ${parsedRows.length} items (${createdCount} new items created).`);
      } else {
        showToast.success(`Successfully processed ${parsedRows.length} items.`);
      }
    } catch (err) {
      console.error('Error processing bulk upload', err);
      showToast.error('Failed to process some uploaded items');
    }
  };

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newCourseName.trim()) return;
    const createdCourse = newCourseName.trim();
    setSavingCourse(true);
    try {
      await call('frappe.client.insert', {
        doc: {
          doctype: 'Trevo Menu Course',
          course: createdCourse,
          icon: newCourseIcon || undefined,
        },
      });
      await fetchCourses();
      showToast.success('Course saved');
      if (returnToAddItemFromCourse.current) {
        setNewItem(prev => ({ ...prev, course: createdCourse }));
        returnToAddItemFromCourse.current = false;
        setDrawerMode('add-item');
      } else {
        closeDrawer();
      }
    } catch (err) {
      console.error('Failed to create Course', err);
      showToast.error('Failed to save course');
    } finally {
      setSavingCourse(false);
    }
  };

  const saveCourseIcon = async (course: string, icon: string) => {
    const before = availableCourses;
    setAvailableCourses((cur) => cur.map((c) => (c.name === course ? { ...c, icon } : c)));
    try {
      await call('frappe.client.set_value', { doctype: 'Trevo Menu Course', name: course, fieldname: 'icon', value: icon });
    } catch (err) {
      setAvailableCourses(before);
      showToast.error(parseFrappeError(err, 'Could not change the icon'));
    }
  };

  const filteredItems = items.filter((item) => {
    const matchesSearch = (item.item_name || item.item || '').toLowerCase().includes(search.toLowerCase());
    const matchesGroup = categoryFilter === 'all' || item.course === categoryFilter;
    return matchesSearch && matchesGroup;
  });

  // Courses in the order dishes appear on the menu, then any course without dishes yet.
  const categories = Array.from(
    new Set([
      ...(items.map((i) => i.course).filter(Boolean) as string[]),
      ...availableCourses.map((c) => c.name),
    ])
  );

  const drawerTitle =
    drawerMode === 'add-item' ? 'Add Menu Item'
    : drawerMode === 'edit-item' ? 'Edit Menu Item'
    : drawerMode === 'add-menu' ? 'Add New Menu'
    : drawerMode === 'add-course' ? 'Add New Course'
    : drawerMode === 'courses' ? 'Courses'
    : '';

  return (
    <div className="space-y-4 max-w-[1600px] mx-auto">

      {/* Section: Menu Selector — Partition Style */}
      <div className="flex flex-col md:flex-row md:flex-wrap lg:flex-nowrap md:items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-xs">
        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          {menus.length > 1 && (
          <div className="w-full sm:w-48">
            <SearchableSelect
              id="selected-menu"
              value={selectedMenu}
              options={[
                { value: 'all', label: 'All Menu Items' },
                ...menus.map((m) => ({ value: m.name, label: m.menu_name || m.name }))
              ]}
              placeholder="Select Menu..."
              onChange={(_, val) => setSelectedMenu(val)}
            />
          </div>
          )}

          <SegmentedControl
            aria-label="View mode"
            className="shrink-0"
            itemClassName="w-11 px-0"
            value={viewMode}
            onValueChange={(v) => setViewMode(v)}
            options={[
              { value: 'grid', label: <><LayoutGrid className="h-4 w-4" /><span className="sr-only">Grid view</span></> },
              { value: 'list', label: <><List className="h-4 w-4" /><span className="sr-only">List view</span></> },
            ]}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative w-full md:w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
            <Input
              type="text"
              placeholder="Search items..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-9 bg-gray-50 border-gray-200 w-full"
            />
          </div>

          <Button
            variant="outline"
            onClick={() => setDrawerMode('courses')}
            className="flex-1 justify-center md:flex-none border-gray-300 text-gray-700 font-semibold flex items-center gap-1.5 whitespace-nowrap"
          >
            <Layers className="w-4 h-4" />
            <span>Courses</span>
          </Button>

          <Button
            variant="outline"
            onClick={openAddMenuDrawer}
            className="border-gray-300 text-gray-700 font-semibold hidden md:flex items-center gap-1.5 whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Menu</span>
          </Button>

          <Button
            onClick={openAddItemDrawer}
            disabled={menus.length === 0}
            className="flex-1 justify-center md:flex-none bg-primary hover:bg-primary/90 text-white font-semibold flex items-center gap-1.5 shadow-xs whitespace-nowrap"
          >
            <Plus className="w-4 h-4" />
            <span>Add Item</span>
          </Button>
        </div>
      </div>

      {/* Courses as chips: one tap to filter, with how many dishes each has */}
      {categories.length > 0 && (
        <div role="group" aria-label="Filter by course" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1">
          {['all', ...categories].map((c) => {
            const n = c === 'all' ? items.length : items.filter((i) => i.course === c).length;
            if (c !== 'all' && n === 0 && categoryFilter !== c) return null;
            const active = categoryFilter === c;
            return (
              <Button
                key={c}
                type="button"
                variant={active ? 'default' : 'outline'}
                size="sm"
                aria-pressed={active}
                onClick={() => setCategoryFilter(c)}
                className="h-9 shrink-0 rounded-full px-4"
              >
                {c === 'all' ? 'All' : c} <span className={active ? 'ms-1.5 opacity-80' : 'ms-1.5 text-gray-500'}>{n}</span>
              </Button>
            );
          })}
        </div>
      )}

      {/* Content Area */}
      {loading ? (
        <div className="py-24 flex items-center justify-center bg-white rounded-xl border border-gray-100 shadow-sm">
          <Spinner className="w-8 h-8 text-primary" />
        </div>
      ) : filteredItems.length === 0 ? (
        <Card className="p-16 flex flex-col items-center justify-center text-center rounded-xl border border-gray-100 shadow-sm bg-white">
          <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center mb-5">
            <Utensils className="w-8 h-8 text-primary" />
          </div>
          <h3 className="text-xl font-bold text-gray-900 mb-2">No Items Found</h3>
          <p className="text-gray-500 mb-8 max-w-sm">
            {search || categoryFilter !== 'all'
              ? "We couldn't find any items matching your filters."
              : 'Your menu is empty. Start adding delicious items for your customers!'}
          </p>
          <Button
            onClick={openAddItemDrawer}
            disabled={menus.length === 0}
            className="bg-primary hover:bg-primary/90 text-white font-semibold flex items-center gap-1.5 shadow-xs px-6"
          >
            <Plus className="w-4 h-4" />
            <span>Add Menu Item</span>
          </Button>
        </Card>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-3">
          {filteredItems.map((item) => {
            const imageUrl = getItemImage(item);
            const thumb = (
              <ItemThumb
                src={imageUrl}
                courseName={item.course}
                courseIcon={availableCourses.find((c) => c.name === item.course)?.icon}
                alt={item.item_name}
                iconClassName="h-9 w-9"
                imgClassName="transition-opacity group-hover:opacity-90"
              />
            );
            return (
              <div key={item.item} className="group relative flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xs transition-shadow hover:shadow-md">
                {imageUrl ? (
                  <Button
                    type="button"
                    variant="plain"
                    size="auto"
                    onClick={() => openImagePreview(item)}
                    aria-label={`Preview ${item.item_name} photo`}
                    className="aspect-[4/3] h-auto w-full shrink-0 overflow-hidden rounded-none p-0"
                  >
                    {thumb}
                  </Button>
                ) : (
                  <div className="aspect-[4/3] w-full shrink-0">{thumb}</div>
                )}
                <div className="flex flex-1 flex-col p-3">
                  <h3 className="line-clamp-2 text-sm font-medium leading-5 text-gray-900" title={item.item_name}>
                    {item.item_name}
                    {item.variant_count ? <span className="ml-1.5 rounded-full bg-primary-50 px-1.5 py-0.5 text-xs font-medium text-primary-700">{item.variant_count} variants</span> : null}
                  </h3>
                  <div className="mt-1 flex h-5 items-center gap-1.5">
                    <p className="truncate text-xs text-gray-500" title={item.course || ''}>{item.course || ' '}</p>
                    {item.special_dish ? <span className="shrink-0 rounded-full bg-amber-50 px-1.5 text-[11px] font-medium text-amber-800">Special</span> : null}
                    {item.disabled ? <span className="shrink-0 rounded-full bg-red-50 px-1.5 text-[11px] font-medium text-red-700">Off</span> : null}
                  </div>
                  <div className="mt-auto flex items-center justify-between pt-2">
                    <span className="tabular-nums text-sm font-semibold text-gray-900">
                      {formatCurrency(item.rate || 0)}
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      onClick={() => openEditItemDrawer(item)}
                      className="-mr-3 -mb-3 text-gray-400 hover:text-primary"
                      title="Edit Item"
                      aria-label={`Edit ${item.item_name}`}
                    >
                      <Edit2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden overflow-x-auto">
          <table className="responsive-table compact-rows w-full text-left text-sm text-gray-600 sm:min-w-[600px]">
            <thead className="bg-gray-50/80 border-b border-gray-100 text-xs uppercase text-gray-500 font-bold tracking-wider">
              <tr>
                <th className="px-6 py-4">Item Name</th>
                <th className="px-6 py-4">Course</th>
                <th className="px-6 py-4">Standard Rate</th>
                <th className="px-6 py-4 text-center">Special</th>
                <th className="px-6 py-4 text-center">Disabled</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {filteredItems.map((item) => {
                const imageUrl = getItemImage(item);
                const thumb = (
                  <ItemThumb
                    src={imageUrl}
                    courseName={item.course}
                    courseIcon={availableCourses.find((c) => c.name === item.course)?.icon}
                    alt={item.item_name}
                    iconClassName="h-4 w-4"
                  />
                );
                return (
                <tr key={item.item} className="transition-colors">
                  <td className="px-6 py-4 font-semibold text-gray-900">
                    <div className="flex items-center gap-3">
                      {imageUrl ? (
                        <Button
                          type="button"
                          variant="plain"
                          size="auto"
                          onClick={() => openImagePreview(item)}
                          aria-label={`Preview ${item.item_name} photo`}
                          className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-gray-100 p-0"
                        >
                          {thumb}
                        </Button>
                      ) : (
                        <div className="h-12 w-12 shrink-0 overflow-hidden rounded-lg border border-gray-100">{thumb}</div>
                      )}
                      {item.item_name}
                      {item.variant_count ? <span className="ml-1.5 rounded-full bg-primary-50 px-1.5 py-0.5 text-xs font-medium text-primary-700">{item.variant_count} variants</span> : null}
                    </div>
                  </td>
                  <td data-label="Course" className="px-6 py-4">
                    <Badge variant="outline" className="border-gray-200 bg-gray-50 text-gray-600 text-xs font-medium">
                      {item.course || 'None'}
                    </Badge>
                  </td>
                  <td data-label="Rate" className="px-6 py-4 font-bold text-primary">{formatCurrency(item.rate || 0)}</td>
                  <td data-label="Special" className={cn('px-6 py-4', !item.special_dish && 'max-md:!hidden')}>
                    <div className="flex justify-center">
                      {item.special_dish ? <Check className="w-4 h-4 text-green-500" /> : <X className="w-4 h-4 text-gray-300" />}
                    </div>
                  </td>
                  <td data-label="Disabled" className={cn('px-6 py-4', !item.disabled && 'max-md:!hidden')}>
                    <div className="flex justify-center">
                      {item.disabled ? <Check className="w-4 h-4 text-red-500" /> : <X className="w-4 h-4 text-gray-300" />}
                    </div>
                  </td>
                  <td data-label="Actions" className="px-6 py-4 text-right">
                    <Button variant="ghost" size="sm" onClick={() => openEditItemDrawer(item)} className="text-gray-500 hover:text-primary">
                      <Edit2 className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit Item Drawer — fields in order of use; rarely used ones under "More options". */}
      <SideDrawer
        isOpen={drawerMode === 'add-item' || drawerMode === 'edit-item'}
        onClose={closeDrawer}
        title={drawerTitle}
        size="lg"
        footer={
          <div className="flex justify-end gap-3">
            <Button type="button" variant="outline" onClick={closeDrawer} disabled={savingItem}>Cancel</Button>
            <Button type="submit" form="dish-form" disabled={savingItem}>
              {savingItem ? 'Saving…' : editingItem ? 'Save changes' : 'Create dish'}
            </Button>
          </div>
        }
      >
        <form id="dish-form" onSubmit={handleSaveItem} className="space-y-6 text-sm">
          <div className="grid gap-5 sm:grid-cols-[180px_minmax(0,1fr)]">
            {/* Photo */}
            <div>
              <span className="mb-1.5 block font-medium text-gray-700">Photo</span>
              {newItem.image ? (
                <div className="group relative h-32 overflow-hidden rounded-xl sm:h-auto sm:aspect-square border border-gray-200 bg-gray-50">
                  <img src={newItem.image} alt="" className="h-full w-full object-cover" />
                  <div className="absolute inset-x-0 bottom-0 flex gap-1 bg-gradient-to-t from-black/60 to-transparent p-2">
                    <label htmlFor="dish-image-file" className="flex-1 cursor-pointer rounded-md bg-white/90 py-1 text-center text-xs font-medium text-gray-800 hover:bg-white">
                      Change
                      <Input id="dish-image-file" type="file" accept="image/*" className="hidden" disabled={uploadingImage} onChange={handleImageFileChange} />
                    </label>
                    <Button
                      type="button"
                      variant="secondary"
                      size="icon"
                      onClick={() => setNewItem(prev => ({ ...prev, image: '', image_name: '' }))}
                      className="bg-white/90 hover:bg-white"
                      aria-label="Remove photo"
                    >
                      <X className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ) : (
                <label
                  htmlFor="dish-image-file"
                  className={`flex h-24 cursor-pointer flex-col sm:h-auto sm:aspect-square items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-center text-xs text-gray-500 transition hover:border-primary hover:bg-primary-50/40 hover:text-primary-700 ${uploadingImage ? 'pointer-events-none opacity-60' : ''}`}
                >
                  {uploadingImage ? <Spinner className="h-5 w-5 text-primary" /> : <Utensils className="h-6 w-6" />}
                  <span className="font-medium">{uploadingImage ? 'Uploading…' : 'Add a photo'}</span>
                  <span className="hidden text-xs text-gray-400 sm:block">Dishes with photos sell better</span>
                  <Input id="dish-image-file" type="file" accept="image/*" className="hidden" disabled={uploadingImage} onChange={handleImageFileChange} />
                </label>
              )}
            </div>

            {/* Everyday fields */}
            <div className="space-y-4">
              <div>
                <label htmlFor="dish-name" className="mb-1.5 block font-medium text-gray-700">
                  Dish name <span className="text-red-500">*</span>
                </label>
                <Input
                  id="dish-name"
                  value={newItem.item_name}
                  onChange={(e) => setNewItem({ ...newItem, item_name: e.target.value })}
                  required
                  autoFocus={!editingItem}
                  placeholder="e.g. Momo"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="dish-price" className="mb-1.5 block font-medium text-gray-700">
                    Price ({getCurrencySymbol()}) <span className="text-red-500">*</span>
                  </label>
                  <Input
                    id="dish-price"
                    type="number"
                    inputMode="decimal"
                    min={0}
                    value={newItem.rate}
                    onChange={(e) => setNewItem({ ...newItem, rate: e.target.value })}
                    required
                  />
                  {variantRows.length > 0 && <p className="mt-1 text-xs text-gray-400">Set to the cheapest variant on save</p>}
                </div>
                <div>
                  <label htmlFor="course" className="mb-1.5 block font-medium text-gray-700">Course</label>
                  <SearchableSelect
                    id="course"
                    value={newItem.course}
                    onChange={(_, value) => {
                      if (value === 'CREATE_NEW_COURSE') {
                        openAddCourseDrawer(true);
                      } else {
                        setNewItem({ ...newItem, course: value });
                      }
                    }}
                    options={[
                      { value: '', label: 'None' },
                      ...availableCourses.map(c => ({ value: c.name, label: c.name })),
                      { value: 'CREATE_NEW_COURSE', label: '+ Create New Course' }
                    ]}
                  />
                </div>
              </div>

              <div>
                <span className="mb-1.5 block font-medium text-gray-700">Food type</span>
                <SegmentedControl
                  aria-label="Food type"
                  className="grid w-full grid-cols-4"
                  itemClassName="gap-1.5 px-2 text-xs"
                  value={newItem.food_type || NO_FOOD_TYPE}
                  onValueChange={(v) => setNewItem({ ...newItem, food_type: v === NO_FOOD_TYPE ? '' : v })}
                  options={[NO_FOOD_TYPE, ...FOOD_TYPES].map((t) => ({
                    value: t,
                    label: <>{t !== NO_FOOD_TYPE && <FoodMark type={t} />}{t === NO_FOOD_TYPE ? 'Not set' : t}</>,
                  }))}
                />
              </div>

              <div className="grid gap-3 min-[420px]:grid-cols-2">
                <ToggleRow
                  label="On the menu"
                  hint="Off hides it everywhere"
                  checked={!newItem.disabled}
                  onChange={(v) => setNewItem({ ...newItem, disabled: !v })}
                />
                <ToggleRow
                  label="Chef's special"
                  hint="Shown first to guests"
                  checked={newItem.special_dish}
                  onChange={(v) => setNewItem({ ...newItem, special_dish: v })}
                />
              </div>
            </div>
          </div>

          {creatingItemForRowIndex === null && (
            <div className="rounded-xl border border-gray-200 p-3">
              <div className="flex items-center justify-between">
                <div>
                  <p className="text-sm font-semibold text-gray-700">Variants</p>
                  <p className="text-xs text-gray-500">
                    Kinds of this dish with their own price, e.g. Chicken, Veg, Buff. The POS asks which one.
                  </p>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setVariantRows([...variantRows, newVariantRow()]);
                    variantsDirty.current = true;
                  }}
                >
                  <Plus className="mr-1 h-3.5 w-3.5" /> Add
                </Button>
              </div>
              {variantsLoading && <p className="mt-2 text-xs text-gray-400">Loading variants…</p>}
              {variantRows.length > 0 && (
                <div className="mt-3 space-y-2">
                  {variantRows.map((v, i) => {
                    const update = (patch: Partial<VariantRow>, dirty = true) => {
                      const rows = [...variantRows];
                      rows[i] = { ...v, ...patch };
                      setVariantRows(rows);
                      if (dirty) variantsDirty.current = true;
                    };
                    const shown = v.food_type || newItem.food_type;
                    return (
                      <div key={v.key} className="rounded-lg bg-gray-50/70 p-1.5">
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="icon"
                            aria-expanded={!!v.open}
                            aria-label={`Food type of ${v.label || 'variant'}: ${v.food_type || 'same as dish'}`}
                            title="Food type"
                            onClick={() => update({ open: !v.open }, false)}
                            className={v.open ? 'border-primary' : ''}
                          >
                            <FoodMark type={shown} dimmed={!v.food_type} />
                          </Button>
                          {v.item ? (
                            <div className="min-w-0 flex-1 px-1" title={`Saved as ${v.item}`}>
                              <p className="truncate font-medium text-gray-800">{v.label}</p>
                              <p className="truncate text-xs text-gray-400">{v.item}</p>
                            </div>
                          ) : (
                            <Input
                              aria-label={`Variant ${i + 1} name`}
                              placeholder="e.g. Chicken"
                              value={v.label}
                              autoFocus={!v.label}
                              onChange={(e) => update({ label: e.target.value })}
                              className="flex-1 bg-white"
                            />
                          )}
                          <div className="relative w-28 shrink-0">
                            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">{getCurrencySymbol()}</span>
                            <Input
                              aria-label={`Variant ${i + 1} price`}
                              type="number"
                              inputMode="decimal"
                              min={0}
                              placeholder="Price"
                              value={v.rate}
                              onChange={(e) => update({ rate: e.target.value })}
                              className="bg-white pl-9"
                            />
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            aria-label={`Remove variant ${v.label || i + 1}`}
                            onClick={() => {
                              setVariantRows(variantRows.filter((_, j) => j !== i));
                              variantsDirty.current = true;
                            }}
                          >
                            <X className="h-4 w-4 text-gray-400" />
                          </Button>
                        </div>
                        {v.open && (
                          <div className="mt-1.5 px-1 pb-1">
                            <SegmentedControl
                              aria-label={`Food type of ${v.label || 'variant'}`}
                              className="flex flex-wrap"
                              size="sm"
                              itemClassName="gap-1.5"
                              value={v.food_type || NO_FOOD_TYPE}
                              onValueChange={(t) => update({ food_type: t === NO_FOOD_TYPE ? '' : t, open: false })}
                              options={[NO_FOOD_TYPE, ...FOOD_TYPES].map((t) => ({
                                value: t,
                                label: <>{t !== NO_FOOD_TYPE && <FoodMark type={t} />}{t === NO_FOOD_TYPE ? `Same as dish${newItem.food_type ? ` (${newItem.food_type})` : ''}` : t}</>,
                              }))}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                  <p className="text-xs text-gray-400">
                    Each variant is saved as its own item (e.g. "Chicken {newItem.item_name || 'Momo'}") so bills and kitchen tickets name it exactly.
                  </p>
                </div>
              )}
            </div>
          )}

          {editingItem ? (
            <DishRecipes branch={activeBranchId} dish={editingItem.item} version={recipeVersion} onEdit={setRecipeDish} />
          ) : (
            creatingItemForRowIndex === null && <p className="text-xs text-gray-500">Save the dish first, then open it again to add its recipe.</p>
          )}

          {/* Rarely changed */}
          <details className="group rounded-xl border border-gray-200">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 font-medium text-gray-700">
              More options
              <span className="text-xs text-gray-400 group-open:hidden">Menu, cooking time, guest description</span>
            </summary>
            <div className="space-y-4 border-t border-gray-100 p-3">
              {creatingItemForRowIndex === null && menus.length > 1 && (
                <div>
                  <label htmlFor="target_menu" className="mb-1.5 block font-medium text-gray-700">Menu</label>
                  <SearchableSelect
                    id="target_menu"
                    value={newItem.target_menu}
                    onChange={(_, value) => setNewItem({ ...newItem, target_menu: value })}
                    options={menus.map(m => ({ value: m.name, label: m.menu_name || m.name }))}
                  />
                </div>
              )}
              <div className="grid gap-3 sm:grid-cols-3">
                <div>
                  <label htmlFor="dish-prep-time" className="mb-1.5 block font-medium text-gray-700">Cooking time</label>
                  <div className="relative">
                    <Input
                      id="dish-prep-time"
                      type="number"
                      min={0}
                      inputMode="numeric"
                      value={newItem.prep_time}
                      onChange={(e) => setNewItem({ ...newItem, prep_time: e.target.value })}
                      className="pr-10"
                    />
                    <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-gray-400">min</span>
                  </div>
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor="dish-description" className="mb-1.5 block font-medium text-gray-700">Description for guests</label>
                  <Input
                    id="dish-description"
                    value={newItem.description}
                    maxLength={200}
                    placeholder="Shown on the QR menu"
                    onChange={(e) => setNewItem({ ...newItem, description: e.target.value })}
                  />
                </div>
              </div>
            </div>
          </details>
        </form>
      </SideDrawer>

      {/* Add New Menu Drawer */}
      <SideDrawer
        isOpen={drawerMode === 'add-menu'}
        onClose={closeDrawer}
        title="Add New Menu"
      >
        <form onSubmit={handleSaveMenu} className="space-y-5 text-sm">
          <div>
            <label htmlFor="new-menu-name" className="block font-semibold text-gray-700 mb-1.5">Menu Name <span className="text-red-500">*</span></label>
            <Input
              id="new-menu-name"
              value={newMenu.menu_name}
              onChange={(e) => setNewMenu({ ...newMenu, menu_name: e.target.value })}
              required
              className="font-medium"
            />
          </div>

          {isMultiBranch && <div>
            <label htmlFor="branch" className="block font-semibold text-gray-700 mb-1.5">Branch <span className="text-red-500">*</span></label>
            <SearchableSelect
              id="branch"
              value={newMenu.branch}
              onChange={(_, value) => setNewMenu({ ...newMenu, branch: value })}
              options={branchOptions.map(b => ({ value: b.name, label: b.title || b.name }))}
              placeholder="Select Branch..."
            />
          </div>}

          {/* Menu Items Section */}
          <div className="space-y-4 pt-2">
            <div className="flex flex-col">
              <p className="block font-semibold text-gray-700 text-sm">
                Menu Items <span className="text-red-500">*</span>
              </p>
              <span className="text-xs text-gray-500 mt-0.5">
                Add items and set custom price for this menu
              </span>
            </div>

            <div className="space-y-3">
              {/* Header Row */}
              <div className="flex gap-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                <div className="flex-[3]">Item</div>
                <div className="flex-[1.5]">Price ({getCurrencySymbol()})</div>
                {newMenuRows.length > 1 && <div className="w-9 shrink-0"></div>}
              </div>

              {newMenuRows.map((row, index) => {
                const options = [
                  ...allItems.map(i => ({ value: i.name, label: i.item_name || i.name })),
                  { value: 'CREATE_NEW_ITEM', label: '+ Create New Item' }
                ];

                return (
                  <div key={row.id} className="flex items-center gap-3 relative" style={{ zIndex: 50 - index }}>
                    <div className="flex-[3]">
                      <SearchableSelect
                        id={`row-item-${index}`}
                        value={row.item}
                        options={options}
                        placeholder="Select Item..."
                        onChange={(_, value) => {
                          if (value === 'CREATE_NEW_ITEM') {
                            setCreatingItemForRowIndex(index);
                            setNewItem({
                              item_name: '',
                              rate: '',
                              course: '',
                              image: '',
                              image_name: '',
                              new_course_name: '',
                              is_adding_new_course: false,
                              target_menu: '',
                              special_dish: false,
                              disabled: false,
                              food_type: '',
                              prep_time: '',
                              description: '',
                            });
                            setDrawerMode('add-item');
                          } else {
                            const isDup = newMenuRows.some((r, rIdx) => r.item === value && rIdx !== index);
                            if (isDup) {
                              showToast.error("This item is already added to this menu");
                              return;
                            }
                            
                            const selectedItem = allItems.find(i => i.name === value);
                            const updatedRows = [...newMenuRows];
                            updatedRows[index] = {
                              ...updatedRows[index],
                              item: value,
                              item_name: selectedItem ? selectedItem.item_name : '',
                              price: selectedItem?.standard_rate || '',
                            };
                            setNewMenuRows(updatedRows);
                          }
                        }}
                      />
                    </div>

                    <div className="flex-[1.5]">
                      <Input
                        type="number"
                        min={0}
                        value={row.price}
                        placeholder="0.00"
                        onChange={(e) => {
                          const updatedRows = [...newMenuRows];
                          updatedRows[index] = {
                            ...updatedRows[index],
                            price: e.target.value === '' ? '' : parseFloat(e.target.value) || 0,
                          };
                          setNewMenuRows(updatedRows);
                        }}
                        required
                        className="w-full text-sm bg-white"
                      />
                    </div>

                    {newMenuRows.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        onClick={() => {
                          setNewMenuRows(newMenuRows.filter((_, idx) => idx !== index));
                        }}
                        className="text-red-500 hover:text-red-700 hover:bg-red-50 p-2 h-auto shrink-0"
                        title="Delete Row"
                      >
                        <Trash2 className="w-5 h-5" />
                      </Button>
                    )}
                  </div>
                );
              })}
            </div>

            <Button
              type="button"
              variant="outline"
              onClick={() => setNewMenuRows([...newMenuRows, createEmptyRow()])}
              className="w-full py-2 border-dashed border-primary text-primary hover:bg-primary/5 flex items-center justify-center gap-1.5 text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              <span>Add Item</span>
            </Button>
          </div>

          {/* Bulk Upload Section */}
          <div className="pt-4 border-t border-gray-100">
            <MenuBulkUpload
              onItemsParsed={handleBulkUploadParsed}
              title="Bulk Upload (Optional)"
              subtitle="Import items from a CSV file"
            />
          </div>

          <div className="pt-6 flex justify-end gap-3 border-t mt-8 border-gray-100">
            <Button type="button" variant="outline" onClick={closeDrawer} className="font-semibold" disabled={savingMenu}>Cancel</Button>
            <Button type="submit" disabled={savingMenu} className="bg-primary hover:bg-primary/90 text-white font-semibold shadow-xs flex items-center gap-2">
              Create Menu
            </Button>
          </div>
        </form>
      </SideDrawer>

      {/* Courses: every course with its icon */}
      <SideDrawer isOpen={drawerMode === 'courses'} onClose={closeDrawer} title="Courses">
        <div className="space-y-3 text-sm">
          <p className="text-gray-500">Courses group dishes on the POS and the QR menu. Tap Change icon to pick a different picture.</p>
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {availableCourses.map((c) => (
              <li key={c.name} className="p-2">
                <div className="flex items-center gap-3">
                  <span
                    className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border', iconCourse === c.name ? 'border-primary bg-primary-50 text-primary-800' : 'border-gray-200 bg-gray-50 text-gray-600')}
                    aria-hidden="true"
                  >
                    <CourseIcon name={c.icon} courseName={c.name} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-gray-900">{c.name}</p>
                    <p className="text-xs text-gray-500">{items.filter((i) => i.course === c.name).length} dishes</p>
                  </div>
                  <Button
                    type="button"
                    variant={iconCourse === c.name ? 'default' : 'outline'}
                    size="sm"
                    onClick={() => setIconCourse(iconCourse === c.name ? null : c.name)}
                    aria-expanded={iconCourse === c.name}
                    aria-label={iconCourse === c.name ? `Done changing icon of ${c.name}` : `Change icon of ${c.name}`}
                    className="shrink-0"
                  >
                    {iconCourse === c.name ? 'Done' : 'Change icon'}
                  </Button>
                </div>
                {iconCourse === c.name && (
                  <div className="mt-2">
                    <CourseIconPicker value={c.icon || ''} courseName={c.name} onChange={(icon) => saveCourseIcon(c.name, icon)} />
                  </div>
                )}
              </li>
            ))}
            {availableCourses.length === 0 && <li className="p-4 text-center text-gray-500">No courses yet.</li>}
          </ul>
        </div>
        <div className="mt-6 flex justify-end">
          <Button type="button" onClick={() => { openAddCourseDrawer(false); courseFromList.current = true; }}>
            <Plus className="mr-1 h-4 w-4" /> Add course
          </Button>
        </div>
      </SideDrawer>

      {/* Add New Course Drawer */}
      <SideDrawer
        isOpen={drawerMode === 'add-course'}
        onClose={closeDrawer}
        title="Add New Course"
      >
        <form onSubmit={handleSaveCourse} className="space-y-5 text-sm">
          <div>
            <label htmlFor="new-course-name" className="block font-semibold text-gray-700 mb-1.5">Course Name <span className="text-red-500">*</span></label>
            <Input
              id="new-course-name"
              value={newCourseName}
              onChange={(e) => setNewCourseName(e.target.value)}
              required
              className="font-medium"
            />
          </div>

          <div>
            <span className="block font-semibold text-gray-700 mb-1.5">Icon</span>
            <CourseIconPicker value={newCourseIcon} onChange={setNewCourseIcon} courseName={newCourseName} />
            <p className="mt-1.5 text-xs text-gray-500">Shown on the POS and the QR menu.</p>
          </div>

          <div className="pt-6 flex justify-end gap-3 border-t mt-8 border-gray-100">
            <Button type="button" variant="outline" onClick={closeDrawer} className="font-semibold" disabled={savingCourse}>Cancel</Button>
            <Button type="submit" disabled={savingCourse} className="bg-primary hover:bg-primary/90 text-white font-semibold shadow-xs flex items-center gap-2">
              Create Course
            </Button>
          </div>
        </form>
      </SideDrawer>

      {recipeDish && (
        <RecipeEditor
          branch={activeBranchId}
          item={recipeDish.item}
          name={recipeDish.name}
          price={recipeDish.price}
          onClose={() => setRecipeDish(null)}
          onSaved={() => {
            setRecipeDish(null);
            setRecipeVersion((v) => v + 1);
          }}
        />
      )}

      <Dialog open={Boolean(previewImage)} onOpenChange={(open) => !open && setPreviewImage(null)}>
        <DialogContent
          size="4xl"
          showCloseButton={false}
          className="max-h-[85vh] overflow-visible bg-transparent p-0 shadow-none"
        >
          <DialogTitle className="sr-only">Menu item photo preview</DialogTitle>
          {previewImage && (
            <div className="relative flex max-h-[85vh] items-center justify-center">
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setPreviewImage(null)}
                className="absolute right-3 top-3 z-10 rounded-full bg-black/60 text-white shadow-md hover:bg-black/80 active:bg-black"
                aria-label="Close photo preview"
              >
                <X className="h-5 w-5" />
              </Button>
              <img
                src={previewImage.url}
                alt={previewImage.alt}
                className="max-h-[85vh] max-w-full select-none rounded-lg object-contain shadow-2xl"
              />
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default MenuPage;

const NO_FOOD_TYPE = 'none';

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-gray-700">{label}</span>
        <span className="block truncate text-xs text-gray-500">{hint}</span>
      </span>
      <Switch checked={checked} onCheckedChange={onChange} />
    </label>
  );
}

/** Veg / Non-Veg / Egg mark (square with a dot). Grey dashed when unknown; faded when inherited. */
function FoodMark({ type, dimmed }: { type?: string; dimmed?: boolean }) {
  const color = type === 'Veg' ? 'border-green-600 text-green-600' : type === 'Egg' ? 'border-amber-500 text-amber-500' : type === 'Non-Veg' ? 'border-red-600 text-red-600' : 'border-dashed border-gray-300 text-transparent';
  return (
    <span className={`inline-flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-[3px] border-2 ${color} ${dimmed ? 'opacity-50' : ''}`}>
      <span className="h-1.5 w-1.5 rounded-full bg-current" />
    </span>
  );
}
