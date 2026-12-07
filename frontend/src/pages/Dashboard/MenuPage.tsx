import { getCurrencySymbol } from '@ury/core';
import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { useBranchContext } from '../../context/BranchContext';
import { Utensils, Search, Plus, LayoutGrid, List, Edit2, Check, X, Trash2, Layers } from 'lucide-react';
import { cn, Card, Button, Badge, Input, Spinner, showToast, CourseIcon, ItemThumb } from '@ury/ui';
import { CourseIconPicker } from '../../components/menu/CourseIconPicker';
import { formatCurrency, call, parseFrappeError } from '@ury/core';
import { dashboardService } from '../../services/dashboard';
import SideDrawer from '../../components/layout/SideDrawer';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { MenuBulkUpload } from '../../components/common/MenuBulkUpload';

interface URYMenuRecord {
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

const VARIANTS_API = 'ury.ury.api.trevo_variants';

/** Variant rows (Chicken Momo) are edited inside their dish, so the list shows only the dish with a count. */
function foldVariants(rows: MenuItemRecord[]): MenuItemRecord[] {
  const counts: Record<string, number> = {};
  for (const r of rows) if (r.custom_variant_of && !r.disabled) counts[r.custom_variant_of] = (counts[r.custom_variant_of] || 0) + 1;
  return rows.filter((r) => !r.custom_variant_of).map((r) => ({ ...r, variant_count: counts[r.item] || 0 }));
}

const newVariantRow = (label = '', rate = '', food_type = ''): VariantRow => ({ key: Math.random().toString(36).slice(2), label, rate, food_type });

/** Item fields the dish form reads (custom_* fields come from ury.ury.api.trevo_menu). */
interface DishItem {
  name: string;
  item_name: string;
  standard_rate?: number;
  custom_course?: string;
  image?: string;
  custom_food_type?: string;
  custom_prep_time?: number;
  custom_guest_description?: string;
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
  const [menus, setMenus] = useState<URYMenuRecord[]>([]);
  const [selectedMenu, setSelectedMenu] = useState<string>('');
  const [availableCourses, setAvailableCourses] = useState<{ name: string; icon?: string | null }[]>([]);
  /** The Add course form was opened from the Courses list (go back there after). */
  const [courseFromList, setCourseFromList] = useState(false);
  /** Course whose icon grid is open in the Courses drawer. */
  const [iconCourse, setIconCourse] = useState<string | null>(null);

  const [items, setItems] = useState<MenuItemRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);

  const [search, setSearch] = useState<string>('');
  const [categoryFilter, setCategoryFilter] = useState<string>('all');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('list');

  const [drawerMode, setDrawerMode] = useState<DrawerMode>('none');
  const [editingItem, setEditingItem] = useState<MenuItemRecord | null>(null);

  // Saving state for three handlers
  const [savingItem, setSavingItem] = useState<boolean>(false);
  const [savingMenu, setSavingMenu] = useState<boolean>(false);
  const [savingCourse, setSavingCourse] = useState<boolean>(false);
  const [previewImageUrl, setPreviewImageUrl] = useState<string | null>(null);
  const [variantRows, setVariantRows] = useState<VariantRow[]>([]);
  const [variantsDirty, setVariantsDirty] = useState(false);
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
  const [returnToAddItemFromCourse, setReturnToAddItemFromCourse] = useState(false);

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

  const fetchMenus = async () => {
    try {
      const [records, coursesRes] = await Promise.all([
        dashboardService.getModuleRecords<URYMenuRecord>('URY Menu', activeBranchId),
        dashboardService.getModuleRecords<{ name: string }>('URY Menu Course', activeBranchId),
      ]);
      setMenus(records);
      setAvailableCourses(coursesRes || []);
      if (records.length > 0) {
        setSelectedMenu(records[0].name);
      } else {
        setItems([]);
        setLoading(false);
      }
    } catch {
      setMenus([]);
      setItems([]);
      setLoading(false);
    }
  };

  const fetchMenuItems = async (menuName: string) => {
    if (!menuName) return;
    setLoading(true);
    try {
      if (menuName === 'all') {
        const allMenuDocs = await Promise.all(
          menus.map((m) =>
            call<any>('frappe.client.get', {
              doctype: 'URY Menu',
              name: m.name,
            })
              .then((res) => (res.message || res)?.items || [])
              .catch(() => [])
          )
        );
        setItems(foldVariants(allMenuDocs.flat()));
      } else {
        const res = await call<any>('frappe.client.get', {
          doctype: 'URY Menu',
          name: menuName,
        });
        const menuDoc = res.message || res;
        setItems(foldVariants(menuDoc.items || []));
      }
    } catch {
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const fetchCourses = async () => {
    try {
      const coursesRes = await dashboardService.getModuleRecords<{ name: string; icon?: string | null }>('URY Menu Course', activeBranchId);
      setAvailableCourses(coursesRes || []);
    } catch {
      // silently ignore
    }
  };

  const fetchBranches = async () => {
    try {
      const branches = await dashboardService.getModuleRecords<{ name: string; title?: string }>('Branch', activeBranchId);
      setBranchOptions(branches || []);
    } catch {
      setBranchOptions([]);
    }
  };

  const fetchAllItems = async () => {
    try {
      const items = await dashboardService.getModuleRecords<DishItem>('Item', 'all');
      setAllItems(items || []);
    } catch {
      setAllItems([]);
    }
  };

  useEffect(() => {
    fetchMenus();
    fetchBranches();
    fetchAllItems();
  }, [activeBranchId]);

  useEffect(() => {
    if (selectedMenu) {
      fetchMenuItems(selectedMenu);
    }
  }, [selectedMenu, menus.length]);

  const openAddItemDrawer = () => {
    setEditingItem(null);
    setVariantRows([]);
    setVariantsDirty(false);
    setPreviewImageUrl(null);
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
    setPreviewImageUrl(null);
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
    setVariantsDirty(false);
    const menuForItem = selectedMenu === 'all' ? menus[0]?.name : selectedMenu;
    if (menuForItem && item.item) {
      setVariantsLoading(true);
      call
        .get(`${VARIANTS_API}.get_dish_variants`, { menu: menuForItem, dish: item.item })
        .then((r: { message: { item: string; label: string; rate: number; disabled: number; food_type: string }[] }) =>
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
    if (!variantsDirty) return;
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

  const extractFileUrl = (res: any): string | null => {
    if (!res) return null;
    if (typeof res === 'string' && (res.startsWith('/') || res.startsWith('http'))) return res;
    if (typeof res.file_url === 'string' && (res.file_url.startsWith('/') || res.file_url.startsWith('http'))) return res.file_url;
    if (res.message) {
      if (typeof res.message === 'string' && (res.message.startsWith('/') || res.message.startsWith('http'))) return res.message;
      if (typeof res.message.file_url === 'string' && (res.message.file_url.startsWith('/') || res.message.file_url.startsWith('http'))) return res.message.file_url;
      if (typeof res.message.name === 'string' && (res.message.name.startsWith('/') || res.message.name.startsWith('http'))) return res.message.name;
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
          'X-Frappe-CSRF-Token': (window as any).csrf_token || '',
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
          const uploadRes = await call<any>('upload_file', {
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
        } catch (err: any) {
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
    } catch (err: any) {
      console.error('Failed to upload image', err);
      showToast.error(`Failed to upload image: ${err.message || 'Server error'}`);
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
    setReturnToAddItemFromCourse(fromAddItem);
    setDrawerMode('add-course');
  };

  const closeDrawer = () => {
    setPreviewImageUrl(null);
    if (drawerMode === 'add-course' && !returnToAddItemFromCourse && courseFromList) {
      setCourseFromList(false);
      setDrawerMode('courses');
    } else if (returnToAddItemFromCourse) {
      setReturnToAddItemFromCourse(false);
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
              doctype: 'URY Menu Course',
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
        const res = await call<any>('frappe.client.get', { doctype: 'URY Menu', name: newItem.target_menu });
        const menuDoc = res.message || res;
        const rowIndex = menuDoc.items.findIndex((row: any) => row.name === editingItem.name);
        if (rowIndex === -1) {
          showToast.error('Could not find the item to update');
          return;
        }
        menuDoc.items[rowIndex].item_name = newItem.item_name;
        menuDoc.items[rowIndex].rate = parseFloat(newItem.rate);
        menuDoc.items[rowIndex].course = resolvedCourse;
        menuDoc.items[rowIndex].image = sanitizedImage || undefined;
        menuDoc.items[rowIndex].special_dish = newItem.special_dish ? 1 : 0;
        menuDoc.items[rowIndex].disabled = newItem.disabled ? 1 : 0;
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
        const insertRes = await call<any>('frappe.client.insert', {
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
        const createdItem = insertRes.message || insertRes;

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
          const res = await call<any>('frappe.client.get', { doctype: 'URY Menu', name: newItem.target_menu });
          const menuDoc = res.message || res;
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
          rate: parseFloat(row.price as any) || 0,
          course: matchedItem?.custom_course || undefined,
        };
      });

      const createdMenuName = newMenu.menu_name;
      await call('frappe.client.insert', {
        doc: {
          doctype: 'URY Menu',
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
      console.error('Failed to create URY Menu', err);
      showToast.error('Failed to save menu');
    } finally {
      setSavingMenu(false);
    }
  };

  const handleBulkUploadParsed = async (parsedRows: { name: string; course: string; price: number }[]) => {
    showToast.info('Processing uploaded items...');
    const resolvedRows: MenuItemRow[] = [];
    let updatedAllItems = [...allItems];
    let createdCount = 0;
    
    try {
      for (const row of parsedRows) {
        if (!row.name) continue;
        
        const isDuplicateInSelection = resolvedRows.some(r => r.item_name.toLowerCase() === row.name.toLowerCase());
        if (isDuplicateInSelection) continue;

        const isDuplicateInForm = newMenuRows.some(r => r.item_name.toLowerCase() === row.name.toLowerCase());
        if (isDuplicateInForm) continue;

        let matched = updatedAllItems.find(i => i.name.toLowerCase() === row.name.toLowerCase() || i.item_name.toLowerCase() === row.name.toLowerCase());
        
        let itemCode = '';
        let itemName = '';
        
        if (matched) {
          itemCode = matched.name;
          itemName = matched.item_name || matched.name;
        } else {
          let resolvedCourse = row.course;
          if (resolvedCourse) {
            const courseExists = availableCourses.some(c => c.name.toLowerCase() === resolvedCourse.toLowerCase());
            if (!courseExists) {
              try {
                await call('frappe.client.insert', {
                  doc: {
                    doctype: 'URY Menu Course',
                    course: resolvedCourse,
                  },
                });
                await fetchCourses();
              } catch (err) {
                console.error('Failed to create course', err);
              }
            }
          }

          const insertRes = await call<any>('frappe.client.insert', {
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
          const createdItem = insertRes.message || insertRes;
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
          doctype: 'URY Menu Course',
          course: createdCourse,
          icon: newCourseIcon || undefined,
        },
      });
      await fetchCourses();
      showToast.success('Course saved');
      if (returnToAddItemFromCourse) {
        setNewItem(prev => ({ ...prev, course: createdCourse }));
        setReturnToAddItemFromCourse(false);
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
      await call('frappe.client.set_value', { doctype: 'URY Menu Course', name: course, fieldname: 'icon', value: icon });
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

  const categories = Array.from(
    new Set([
      ...availableCourses.map((c) => c.name),
      ...(items.map((i) => i.course).filter(Boolean) as string[])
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

          <div className="min-w-0 flex-1 sm:w-48 sm:flex-none">
            <SearchableSelect
              id="category-filter"
              value={categoryFilter}
              options={[
                { value: 'all', label: 'All Courses' },
                ...categories.map((c) => ({ value: c, label: c }))
              ]}
              placeholder="Select Course..."
              onChange={(_, val) => setCategoryFilter(val)}
            />
          </div>

          <div className="flex items-center bg-gray-100 p-1 rounded-lg shrink-0">
            <button
              onClick={() => setViewMode('grid')}
              aria-label="Grid view"
              className={`cursor-pointer h-10 w-10 rounded-md transition-all flex items-center justify-center md:h-8 md:w-8 ${viewMode === 'grid' ? 'bg-white shadow-sm text-primary' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <LayoutGrid className="w-4 h-4" />
            </button>
            <button
              onClick={() => setViewMode('list')}
              aria-label="List view"
              className={`cursor-pointer h-10 w-10 rounded-md transition-all flex items-center justify-center md:h-8 md:w-8 ${viewMode === 'list' ? 'bg-white shadow-sm text-primary' : 'text-gray-500 hover:text-gray-700'}`}
            >
              <List className="w-4 h-4" />
            </button>
          </div>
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
          {filteredItems.map((item, idx) => (
            <div key={item.name || idx} className="bg-white rounded-lg shadow-sm overflow-hidden transition-shadow relative h-56 flex flex-col group">
              <div
                className="h-24 w-full shrink-0"
                onClick={getItemImage(item) ? () => setPreviewImageUrl(getItemImage(item) || null) : undefined}
                title={getItemImage(item) ? 'Click to preview image' : undefined}
              >
                <ItemThumb
                  src={getItemImage(item)}
                  courseName={item.course}
                  courseIcon={availableCourses.find((c) => c.name === item.course)?.icon}
                  alt={item.item_name}
                  iconClassName="h-9 w-9"
                  imgClassName="cursor-pointer transition-opacity hover:opacity-90"
                />
              </div>
              <div className="flex-1 p-3 flex flex-col">
                <h3 className="font-medium text-gray-900 text-sm leading-5 line-clamp-2" title={item.item_name}>
                  {item.item_name}
                  {item.variant_count ? <span className="ml-1.5 rounded-full bg-primary-50 px-1.5 py-0.5 text-xs font-medium text-primary-700">{item.variant_count} variants</span> : null}
                </h3>
                <div className="h-5 mt-1">
                  <p className="text-xs text-gray-500 truncate" title={item.course || ''}>{item.course || ' '}</p>
                </div>
                <div className="mt-auto pt-2 flex items-center justify-between">
                  <span className="text-sm font-semibold text-gray-900 tabular-nums">
                    {formatCurrency(item.rate || 0)}
                  </span>
                  <button
                    onClick={(e) => { e.stopPropagation(); openEditItemDrawer(item); }}
                    className="p-1.5 text-gray-400 hover:text-primary hover:bg-primary/5 rounded-md transition-colors -mr-1.5 -mb-1.5"
                    title="Edit Item"
                  >
                    <Edit2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-xl border border-gray-100 shadow-sm overflow-hidden overflow-x-auto">
          <table className="responsive-table w-full text-left text-sm text-gray-600 sm:min-w-[600px]">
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
              {filteredItems.map((item, idx) => (
                <tr key={item.name || idx} className="transition-colors">
                  <td className="px-6 py-4 font-semibold text-gray-900">
                    <div className="flex items-center gap-3">
                      <div
                        className="h-9 w-9 shrink-0 overflow-hidden rounded-lg border border-gray-100"
                        onClick={getItemImage(item) ? () => setPreviewImageUrl(getItemImage(item) || null) : undefined}
                        title={getItemImage(item) ? 'Click to preview image' : undefined}
                      >
                        <ItemThumb
                          src={getItemImage(item)}
                          courseName={item.course}
                          courseIcon={availableCourses.find((c) => c.name === item.course)?.icon}
                          alt={item.item_name}
                          iconClassName="h-4 w-4"
                        />
                      </div>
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
              ))}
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
                    <label className="flex-1 cursor-pointer rounded-md bg-white/90 py-1 text-center text-xs font-medium text-gray-800 hover:bg-white">
                      Change
                      <input type="file" accept="image/*" className="hidden" disabled={uploadingImage} onChange={handleImageFileChange} />
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewItem(prev => ({ ...prev, image: '', image_name: '' }))}
                      className="rounded-md bg-white/90 px-2 text-xs font-medium text-gray-800 hover:bg-white"
                      aria-label="Remove photo"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ) : (
                <label
                  className={`flex h-24 cursor-pointer flex-col sm:h-auto sm:aspect-square items-center justify-center gap-2 rounded-xl border border-dashed border-gray-300 bg-gray-50 text-center text-xs text-gray-500 transition hover:border-primary hover:bg-primary-50/40 hover:text-primary-700 ${uploadingImage ? 'pointer-events-none opacity-60' : ''}`}
                >
                  {uploadingImage ? <Spinner className="h-5 w-5 text-primary" /> : <Utensils className="h-6 w-6" />}
                  <span className="font-medium">{uploadingImage ? 'Uploading…' : 'Add a photo'}</span>
                  <span className="hidden text-xs text-gray-400 sm:block">Dishes with photos sell better</span>
                  <input type="file" accept="image/*" className="hidden" disabled={uploadingImage} onChange={handleImageFileChange} />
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
                  <label className="mb-1.5 block font-medium text-gray-700">Course</label>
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
                <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Food type">
                  {(['', ...FOOD_TYPES] as string[]).map((t) => (
                    <button
                      key={t || 'none'}
                      type="button"
                      role="radio"
                      aria-checked={newItem.food_type === t}
                      onClick={() => setNewItem({ ...newItem, food_type: t })}
                      className={`flex items-center justify-center gap-1.5 rounded-lg border px-2 py-2 text-xs font-medium transition ${
                        newItem.food_type === t ? 'border-primary bg-primary-50 text-primary-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'
                      }`}
                    >
                      {t && (
                        <FoodMark type={t} />
                      )}
                      {t || 'Not set'}
                    </button>
                  ))}
                </div>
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
                    setVariantsDirty(true);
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
                      if (dirty) setVariantsDirty(true);
                    };
                    const shown = v.food_type || newItem.food_type;
                    return (
                      <div key={v.key} className="rounded-lg bg-gray-50/70 p-1.5">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-expanded={!!v.open}
                            aria-label={`Food type of ${v.label || 'variant'}: ${v.food_type || 'same as dish'}`}
                            title="Food type"
                            onClick={() => update({ open: !v.open }, false)}
                            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-lg border bg-white transition hover:border-primary ${v.open ? 'border-primary' : 'border-gray-200'}`}
                          >
                            <FoodMark type={shown} dimmed={!v.food_type} />
                          </button>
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
                              setVariantsDirty(true);
                            }}
                          >
                            <X className="h-4 w-4 text-gray-400" />
                          </Button>
                        </div>
                        {v.open && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-1.5 px-1 pb-1" role="radiogroup" aria-label={`Food type of ${v.label || 'variant'}`}>
                            {['', ...FOOD_TYPES].map((t) => (
                              <button
                                key={t || 'same'}
                                type="button"
                                role="radio"
                                aria-checked={v.food_type === t}
                                onClick={() => update({ food_type: t, open: false })}
                                className={`flex items-center gap-1.5 rounded-md border px-2 py-1 text-xs font-medium ${
                                  v.food_type === t ? 'border-primary bg-primary-50 text-primary-800' : 'border-gray-200 bg-white text-gray-600'
                                }`}
                              >
                                {t && <FoodMark type={t} />}
                                {t || `Same as dish${newItem.food_type ? ` (${newItem.food_type})` : ''}`}
                              </button>
                            ))}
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

          {/* Rarely changed */}
          <details className="group rounded-xl border border-gray-200">
            <summary className="flex cursor-pointer list-none items-center justify-between px-3 py-2.5 font-medium text-gray-700">
              More options
              <span className="text-xs text-gray-400 group-open:hidden">Menu, cooking time, guest description</span>
            </summary>
            <div className="space-y-4 border-t border-gray-100 p-3">
              {creatingItemForRowIndex === null && menus.length > 1 && (
                <div>
                  <label className="mb-1.5 block font-medium text-gray-700">Menu</label>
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
            <label className="block font-semibold text-gray-700 mb-1.5">Menu Name <span className="text-red-500">*</span></label>
            <Input
              value={newMenu.menu_name}
              onChange={(e) => setNewMenu({ ...newMenu, menu_name: e.target.value })}
              required
              className="font-medium"
            />
          </div>

          {isMultiBranch && <div>
            <label className="block font-semibold text-gray-700 mb-1.5">Branch <span className="text-red-500">*</span></label>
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
              <label className="block font-semibold text-gray-700 text-sm">
                Menu Items <span className="text-red-500">*</span>
              </label>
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
          <p className="text-gray-500">Courses group dishes on the POS and the QR menu. Tap an icon to change it.</p>
          <ul className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {availableCourses.map((c) => (
              <li key={c.name} className="p-2">
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setIconCourse(iconCourse === c.name ? null : c.name)}
                    aria-expanded={iconCourse === c.name}
                    aria-label={`Change icon of ${c.name}`}
                    className={`flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-lg border transition hover:border-primary ${iconCourse === c.name ? 'border-primary bg-primary-50 text-primary-800' : 'border-gray-200 text-gray-600'}`}
                  >
                    <CourseIcon name={c.icon} courseName={c.name} className="h-5 w-5" />
                  </button>
                  <span className="min-w-0 flex-1 truncate font-medium text-gray-800">{c.name}</span>
                  <span className="text-xs text-gray-400">{items.filter((i) => i.course === c.name).length} dishes</span>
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
          <Button type="button" onClick={() => { openAddCourseDrawer(false); setCourseFromList(true); }}>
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
            <label className="block font-semibold text-gray-700 mb-1.5">Course Name <span className="text-red-500">*</span></label>
            <Input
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

      {/* Reusable Image Preview Modal */}
      {previewImageUrl && createPortal(
        <div
          className="fixed inset-0 bg-black/80 backdrop-blur-xs z-[9999] flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setPreviewImageUrl(null)}
        >
          <div
            className="relative max-w-4xl max-h-[85vh] flex items-center justify-center"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setPreviewImageUrl(null)}
              className="absolute top-3 right-3 p-1.5 bg-black/60 hover:bg-black/80 text-white rounded-full transition-colors shadow-md z-10 cursor-pointer"
              title="Close preview"
            >
              <X className="w-5 h-5" />
            </button>
            <img
              src={previewImageUrl}
              alt="Image Preview"
              className="max-w-full max-h-[85vh] object-contain rounded-lg shadow-2xl select-none"
            />
          </div>
        </div>,
        document.body
      )}
    </div>
  );
};

export default MenuPage;

function ToggleRow({ label, hint, checked, onChange }: { label: string; hint: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2">
      <span className="min-w-0">
        <span className="block text-sm font-medium text-gray-700">{label}</span>
        <span className="block truncate text-xs text-gray-500">{hint}</span>
      </span>
      <span className="relative shrink-0">
        <input type="checkbox" className="peer sr-only" checked={checked} onChange={(e) => onChange(e.target.checked)} />
        <span className="block h-5 w-9 rounded-full bg-gray-200 transition peer-checked:bg-primary peer-focus-visible:ring-2 peer-focus-visible:ring-primary/30" />
        <span className="pointer-events-none absolute left-0.5 top-0.5 h-4 w-4 rounded-full bg-white shadow transition peer-checked:translate-x-4" />
      </span>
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
