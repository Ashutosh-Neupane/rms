import { call } from '@trevo/core';
import type { TableFormValues, TrevoTableRecord } from '../components/tables/TableParts';

const toInt = (value: unknown): number => Number.parseInt(String(value ?? ''), 10) || 0;

const fieldsOf = (values: TableFormValues) => ({
  table_name: values.table_name,
  no_of_seats: toInt(values.no_of_seats),
  minimum_seating: toInt(values.minimum_seating),
  branch: values.branch,
  restaurant_room: values.restaurant_room,
  table_shape: values.table_shape,
  is_take_away: values.is_take_away ? 1 : 0,
});

/** A table's record name is "<name> - <branch>"; the branch is not added a second time. */
const uniqueName = (values: TableFormValues, fallbackBranch: string) => {
  const suffix = ` - ${values.branch || fallbackBranch}`;
  return values.table_name.endsWith(suffix) ? values.table_name : `${values.table_name}${suffix}`;
};

export type TableSaveResult = 'saved' | 'unchanged' | 'no-restaurant';

export const tableService = {
  /** False when the form still shows exactly what is saved. */
  hasChanges(table: TrevoTableRecord, values: TableFormValues): boolean {
    const saved = {
      table_name: table.table_name || table.name || '',
      no_of_seats: toInt(table.no_of_seats),
      minimum_seating: toInt(table.minimum_seating),
      branch: table.branch || '',
      restaurant_room: table.restaurant_room || '',
      table_shape: table.table_shape || 'Square',
      is_take_away: table.is_take_away ? 1 : 0,
    };
    return JSON.stringify(saved) !== JSON.stringify(fieldsOf(values));
  },

  async update(table: TrevoTableRecord, values: TableFormValues, fallbackBranch: string): Promise<void> {
    let name = table.name;
    const wanted = uniqueName(values, fallbackBranch);
    if (wanted !== table.name) {
      await call('frappe.client.rename_doc', { doctype: 'Trevo Table', old_name: table.name, new_name: wanted });
      name = wanted;
    }
    await call('frappe.client.set_value', { doctype: 'Trevo Table', name, fieldname: fieldsOf(values) });
  },

  /** Saves the form: edits `table` when given, otherwise adds a new table to the branch's restaurant. */
  async save(table: TrevoTableRecord | null, values: TableFormValues, fallbackBranch: string): Promise<TableSaveResult> {
    if (table) {
      if (!this.hasChanges(table, values)) return 'unchanged';
      await this.update(table, values, fallbackBranch);
      return 'saved';
    }
    const restaurant = await this.restaurantOf(values.branch);
    if (!restaurant) return 'no-restaurant';
    await this.create(values, restaurant, fallbackBranch);
    return 'saved';
  },

  /** The restaurant record of a branch, or '' when none is set up. */
  async restaurantOf(branch: string): Promise<string> {
    if (!branch) return '';
    try {
      const res = await call<{ name: string }[] | { message?: { name: string }[] }>('frappe.client.get_list', {
        doctype: 'Trevo Restaurant',
        filters: [['branch', '=', branch]],
        fields: ['name'],
        limit: 1,
      });
      const records = Array.isArray(res) ? res : res.message ?? [];
      return records[0]?.name ?? '';
    } catch (err) {
      console.error('Failed to fetch restaurant for branch', err);
      return '';
    }
  },

  async create(values: TableFormValues, restaurant: string, fallbackBranch: string): Promise<void> {
    await call('frappe.client.insert', {
      doc: {
        doctype: 'Trevo Table',
        name: uniqueName(values, fallbackBranch),
        restaurant,
        ...fieldsOf(values),
        branch: values.branch || undefined,
      },
    });
  },
};
