import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { dashboardService } from './dashboard';
import type { MenuItemRecord } from '../components/menu/MenuItemViews';
import {
  foldVariants,
  isRecord,
  newVariantRow,
  type DishItem,
  type DishVariantRecord,
  type MenuDocument,
  type MenuItemRow,
  type NewItemForm,
  type NewMenuForm,
  type TrevoMenuRecord,
  type VariantRow,
} from '../components/menu/menuTypes';

const VARIANTS_API = 'trevo.trevo.api.trevo_variants';

export type CourseRecord = { name: string; icon?: string | null };

// ---------- reading

export async function loadMenusAndCourses(branch: string): Promise<{ menus: TrevoMenuRecord[]; courses: CourseRecord[] }> {
  const [menus, courses] = await Promise.all([
    dashboardService.getModuleRecords<TrevoMenuRecord>('Trevo Menu', branch),
    dashboardService.getModuleRecords<CourseRecord>('Trevo Menu Course', branch),
  ]);
  return { menus, courses: courses || [] };
}

export async function loadCourses(branch: string): Promise<CourseRecord[]> {
  return (await dashboardService.getModuleRecords<CourseRecord>('Trevo Menu Course', branch)) || [];
}

export async function loadBranchOptions(branch: string): Promise<{ name: string; title?: string }[]> {
  return (await dashboardService.getModuleRecords<{ name: string; title?: string }>('Branch', branch)) || [];
}

/** Every dish item (kitchen ingredients are items too, but never dishes). */
export async function loadDishItems(): Promise<DishItem[]> {
  const items = await dashboardService.getModuleRecords<DishItem>('Item', 'all');
  return (items || []).filter((i) => !i.custom_ingredient_type);
}

/** Dishes of one menu, or of every menu for 'all'. Variants are folded into their dish. */
export async function loadMenuItems(menuName: string, menus: TrevoMenuRecord[]): Promise<MenuItemRecord[]> {
  if (menuName === 'all') {
    const docs = await Promise.all(
      menus.map((m) =>
        call<FrappeResponse<MenuDocument>>('frappe.client.get', { doctype: 'Trevo Menu', name: m.name })
          .then((res) => res.message.items || [])
          .catch(() => []),
      ),
    );
    return foldVariants(docs.flat());
  }
  const res = await call<FrappeResponse<MenuDocument>>('frappe.client.get', { doctype: 'Trevo Menu', name: menuName });
  return foldVariants(res.message.items || []);
}

export async function loadDishVariants(menu: string, dish: string): Promise<VariantRow[]> {
  const r = await call.get<FrappeResponse<DishVariantRecord[]>>(`${VARIANTS_API}.get_dish_variants`, { menu, dish });
  return r.message.filter((v) => !v.disabled).map((v) => ({ ...newVariantRow(v.label, String(v.rate), v.food_type || ''), item: v.item }));
}

export async function saveVariants(menu: string, dish: string, rows: VariantRow[]): Promise<void> {
  await call.post(`${VARIANTS_API}.save_dish_variants`, {
    menu,
    dish,
    variants: JSON.stringify(
      rows.filter((v) => v.label.trim()).map((v) => ({ label: v.label.trim(), rate: parseFloat(v.rate) || 0, item: v.item, food_type: v.food_type })),
    ),
  });
}

// ---------- photo upload

const isFileUrl = (value: unknown): value is string => typeof value === 'string' && (value.startsWith('/') || value.startsWith('http'));

function extractFileUrl(res: unknown): string | null {
  for (const candidate of [res, isRecord(res) ? res.message : undefined]) {
    if (isFileUrl(candidate)) return candidate;
    if (!isRecord(candidate)) continue;
    for (const key of ['file_url', 'name'] as const) {
      if (isFileUrl(candidate[key])) return candidate[key] as string;
    }
  }
  return null;
}

/** Uploads a public image and returns its file URL. Tries a normal upload first, then a base64 upload. */
export async function uploadImageFile(file: File): Promise<string> {
  try {
    const formData = new FormData();
    formData.append('file', file, file.name);
    formData.append('filename', file.name);
    formData.append('file_name', file.name);
    formData.append('is_private', '0');
    const baseUrl = import.meta.env?.VITE_FRAPPE_BASE_URL || '';
    const response = await fetch(`${baseUrl}/api/method/upload_file`, {
      method: 'POST',
      body: formData,
      headers: { Accept: 'application/json', 'X-Frappe-CSRF-Token': window.csrf_token || '' },
      credentials: 'include',
    });
    if (response.ok) {
      const url = extractFileUrl(await response.json());
      if (url) return url;
    }
  } catch (err) {
    console.warn('multipart FormData upload failed, falling back to call("upload_file")', err);
  }

  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = (event) => {
      const result = event.target?.result as string;
      if (result) resolve(result);
      else reject(new Error('Failed to read image data'));
    };
    reader.readAsDataURL(file);
  });
  const uploadRes = await call<FrappeResponse<unknown>>('upload_file', {
    file_name: file.name,
    filename: file.name,
    filedata: dataUrl.split(',')[1],
    is_private: 0,
  });
  const url = extractFileUrl(uploadRes);
  if (!url) throw new Error('Upload response did not contain a valid file URL');
  return url;
}

// ---------- writing

export async function createCourse(name: string, icon?: string): Promise<void> {
  await call('frappe.client.insert', { doc: { doctype: 'Trevo Menu Course', course: name, icon: icon || undefined } });
}

export async function setCourseIcon(course: string, icon: string): Promise<void> {
  await call('frappe.client.set_value', { doctype: 'Trevo Menu Course', name: course, fieldname: 'icon', value: icon });
}

/** What the dish form saves besides the menu row. */
const dishDetails = (form: NewItemForm) => ({
  custom_food_type: form.food_type || '',
  custom_prep_time: parseInt(form.prep_time, 10) || 0,
  custom_guest_description: form.description.trim(),
});

/** Changes the menu row and the Item of an existing dish. Returns false if the row is gone. */
export async function updateDish(editing: MenuItemRecord, form: NewItemForm, course: string, image: string, variantRows: VariantRow[], variantsDirty: boolean): Promise<boolean> {
  const res = await call<FrappeResponse<MenuDocument>>('frappe.client.get', { doctype: 'Trevo Menu', name: form.target_menu });
  const menuDoc = res.message;
  const menuItems = menuDoc.items || [];
  const row = menuItems.find((r) => r.name === editing.name);
  if (!row) return false;
  menuDoc.items = menuItems;
  row.item_name = form.item_name;
  row.rate = parseFloat(form.rate);
  row.course = course;
  row.image = image || undefined;
  row.special_dish = form.special_dish ? 1 : 0;
  row.disabled = form.disabled ? 1 : 0;
  await call('frappe.client.save', { doc: menuDoc });

  if (editing.item) {
    try {
      await call('frappe.client.set_value', {
        doctype: 'Item',
        name: editing.item,
        fieldname: { image, custom_course: course, standard_rate: parseFloat(form.rate), ...dishDetails(form) },
      });
    } catch (err) {
      console.error('Failed to update Item doc image', err);
    }
    if (variantsDirty) await saveVariants(form.target_menu, editing.item, variantRows);
  }
  return true;
}

/** Creates the Item of a new dish and returns its code. */
export async function createDishItem(form: NewItemForm, course: string, image: string): Promise<string> {
  const res = await call<FrappeResponse<DishItem>>('frappe.client.insert', {
    doc: {
      doctype: 'Item',
      item_code: form.item_name,
      item_name: form.item_name,
      item_group: 'All Item Groups',
      stock_uom: 'Nos',
      standard_rate: parseFloat(form.rate),
      is_sales_item: 1,
      is_stock_item: 0,
      custom_course: course,
      image: image || undefined,
      ...dishDetails(form),
    },
  });
  return res.message.name;
}

/** Adds a new dish to a menu (and its variants). */
export async function addDishToMenu(itemCode: string, form: NewItemForm, course: string, image: string, variantRows: VariantRow[], variantsDirty: boolean): Promise<void> {
  const res = await call<FrappeResponse<MenuDocument>>('frappe.client.get', { doctype: 'Trevo Menu', name: form.target_menu });
  const menuDoc = res.message;
  if (!menuDoc.items) menuDoc.items = [];
  menuDoc.items.push({
    item: itemCode,
    item_name: form.item_name,
    course,
    rate: parseFloat(form.rate),
    image: image || undefined,
    special_dish: form.special_dish ? 1 : 0,
    disabled: form.disabled ? 1 : 0,
  });
  await call('frappe.client.save', { doc: menuDoc });
  if (variantsDirty) await saveVariants(form.target_menu, itemCode, variantRows);
}

export async function createMenu(form: NewMenuForm, rows: MenuItemRow[], allItems: DishItem[]): Promise<void> {
  const items = rows.map((row) => {
    const matched = allItems.find((i) => i.name === row.item);
    return {
      item: row.item,
      item_name: row.item_name || (matched ? matched.item_name : ''),
      rate: typeof row.price === 'number' ? row.price : Number.parseFloat(row.price) || 0,
      course: matched?.custom_course || undefined,
    };
  });
  await call('frappe.client.insert', {
    doc: { doctype: 'Trevo Menu', name: form.menu_name, menu_name: form.menu_name, branch: form.branch, items },
  });
}

export interface BulkRow {
  name: string;
  course: string;
  price: number;
}

/**
 * Turns rows of an uploaded sheet into menu rows. Dishes that do not exist yet are created, with their course.
 * Rows already in the form (or repeated in the sheet) are skipped.
 */
export async function resolveBulkRows(
  parsed: BulkRow[],
  allItems: DishItem[],
  existingRows: MenuItemRow[],
  courses: CourseRecord[],
): Promise<{ rows: MenuItemRow[]; createdCount: number }> {
  const rows: MenuItemRow[] = [];
  const known = [...allItems];
  const knownCourses = [...courses];
  let createdCount = 0;
  const lower = (text: string) => text.toLowerCase();

  for (const row of parsed) {
    if (!row.name) continue;
    if (rows.some((r) => lower(r.item_name) === lower(row.name))) continue;
    if (existingRows.some((r) => lower(r.item_name) === lower(row.name))) continue;

    const matched = known.find((i) => lower(i.name) === lower(row.name) || lower(i.item_name) === lower(row.name));
    let itemCode: string;
    let itemName: string;
    if (matched) {
      itemCode = matched.name;
      itemName = matched.item_name || matched.name;
    } else {
      if (row.course && !knownCourses.some((c) => lower(c.name) === lower(row.course))) {
        try {
          await createCourse(row.course);
          knownCourses.push({ name: row.course });
        } catch (err) {
          console.error('Failed to create course', err);
        }
      }
      const res = await call<FrappeResponse<DishItem>>('frappe.client.insert', {
        doc: {
          doctype: 'Item',
          item_code: row.name,
          item_name: row.name,
          item_group: 'All Item Groups',
          stock_uom: 'Nos',
          standard_rate: row.price || 0,
          is_sales_item: 1,
          is_stock_item: 0,
          custom_course: row.course || undefined,
        },
      });
      itemCode = res.message.name;
      itemName = res.message.item_name || row.name;
      known.push({ name: itemCode, item_name: itemName, standard_rate: row.price, custom_course: row.course });
      createdCount++;
    }
    rows.push({ id: `row-${Math.random().toString(36).slice(2, 11)}`, item: itemCode, item_name: itemName, price: row.price || '' });
  }
  return { rows, createdCount };
}
