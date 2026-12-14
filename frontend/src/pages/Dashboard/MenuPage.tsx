import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Utensils, Search, Plus, LayoutGrid, List, Layers } from 'lucide-react';
import { Card, Button, Input, Spinner, showToast, SegmentedControl } from '@trevo/ui';
import { CourseIconPicker } from '../../components/menu/CourseIconPicker';
import { CourseChips, CourseList, MenuItemGrid, MenuItemTable, type MenuItemRecord } from '../../components/menu/MenuItemViews';
import { call, parseFrappeError } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { dashboardService } from '../../services/dashboard';
import SideDrawer from '../../components/layout/SideDrawer';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { RecipeEditor } from '../../components/stock/RecipeEditor';
import type { DishRecipe } from '../../services/stock';
import { DishForm } from '../../components/menu/DishForm';
import { MenuForm } from '../../components/menu/MenuForm';
import { emptyNewItem, emptyNewMenu, foldVariants, isRecord, newVariantRow, type DishItem, type DishVariantRecord, type DrawerMode, type MenuDocument, type MenuItemRow, type TrevoMenuRecord, type VariantRow } from '../../components/menu/menuTypes';

const VARIANTS_API = 'trevo.trevo.api.trevo_variants';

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
  const [recipeDish, setRecipeDish] = useState<DishRecipe | null>(null);
  const [recipeVersion, setRecipeVersion] = useState(0);
  const [variantRows, setVariantRows] = useState<VariantRow[]>([]);
  const variantsDirty = useRef(false);
  const photoInput = useRef<HTMLInputElement>(null);
  const [variantsLoading, setVariantsLoading] = useState(false);

  // Options for Branch and Price List selects
  const [branchOptions, setBranchOptions] = useState<{ name: string; title?: string }[]>([]);

  // Add/Edit item form state
  const [newItem, setNewItem] = useState(emptyNewItem);

  // Add new menu form state
  const [newMenu, setNewMenu] = useState(emptyNewMenu);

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

      <CourseChips items={items} categories={categories} value={categoryFilter} onChange={setCategoryFilter} />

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
        <MenuItemGrid items={filteredItems} courses={availableCourses} imageOf={getItemImage} onEdit={openEditItemDrawer} />
      ) : (
        <MenuItemTable items={filteredItems} courses={availableCourses} imageOf={getItemImage} onEdit={openEditItemDrawer} />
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
        <DishForm
          branch={activeBranchId}
          newItem={newItem}
          setNewItem={setNewItem}
          editingItem={editingItem}
          menus={menus}
          availableCourses={availableCourses}
          creatingItemForRowIndex={creatingItemForRowIndex}
          photoInput={photoInput}
          uploadingImage={uploadingImage}
          onImageFileChange={handleImageFileChange}
          variantRows={variantRows}
          setVariantRows={setVariantRows}
          variantsDirty={variantsDirty}
          variantsLoading={variantsLoading}
          recipeVersion={recipeVersion}
          onEditRecipe={setRecipeDish}
          onAddCourse={() => openAddCourseDrawer(true)}
          onSubmit={handleSaveItem}
        />
      </SideDrawer>

      {/* Add New Menu Drawer */}
      <SideDrawer
        isOpen={drawerMode === 'add-menu'}
        onClose={closeDrawer}
        title="Add New Menu"
      >
        <MenuForm
          newMenu={newMenu}
          setNewMenu={setNewMenu}
          isMultiBranch={isMultiBranch}
          branchOptions={branchOptions}
          newMenuRows={newMenuRows}
          setNewMenuRows={setNewMenuRows}
          allItems={allItems}
          createEmptyRow={createEmptyRow}
          saving={savingMenu}
          onCreateDishForRow={(index) => {
            setCreatingItemForRowIndex(index);
            setNewItem(emptyNewItem());
            setDrawerMode('add-item');
          }}
          onBulkUploadParsed={handleBulkUploadParsed}
          onSubmit={handleSaveMenu}
          onCancel={closeDrawer}
        />
      </SideDrawer>

      {/* Courses: every course with its icon */}
      <SideDrawer isOpen={drawerMode === 'courses'} onClose={closeDrawer} title="Courses">
        <div className="space-y-3 text-sm">
          <p className="text-gray-500">Courses group dishes on the POS and the QR menu. Tap Change icon to pick a different picture.</p>
          <CourseList courses={availableCourses} items={items} openCourse={iconCourse} onToggle={setIconCourse} onIcon={saveCourseIcon} />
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
    </div>
  );
};

export default MenuPage;
