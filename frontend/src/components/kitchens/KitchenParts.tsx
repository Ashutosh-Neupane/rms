import React from 'react';
import { AdminTable } from '../common/AdminTable';
import { Edit2, Plus, Trash2 } from 'lucide-react';
import { Button, Input, Switch, showToast } from '@trevo/ui';
import { SearchableSelect } from '../common/SearchableSelect';
import { createEmptyItemGroupRow } from './kitchenModel';

interface ItemGroupRecord {
  item_group: string;
}

export interface ProductionUnitRecord {
  name: string;
  production?: string;
  production_unit_name?: string;
  branch?: string;
  /** 1 when the kitchen is switched off: no tickets are made for it. */
  disable?: number;
  item_groups?: ItemGroupRecord[] | string;
}

export interface ItemGroupRow {
  id: string;
  item_group: string;
}

export interface KitchenFormValues {
  production_unit_name: string;
  branch: string;
}

export const KitchenTable: React.FC<{
  units: ProductionUnitRecord[];
  isMultiBranch: boolean;
  onEdit: (unit: ProductionUnitRecord) => void;
  onToggle: (unit: ProductionUnitRecord, on: boolean) => void;
}> = ({ units, isMultiBranch, onEdit, onToggle }) => (
  <AdminTable headers={[{ label: 'Kitchen & printer' }, { label: 'Branch', hidden: !isMultiBranch }, { label: 'Item Groups' }, { label: 'Kitchen is' }, { label: 'Actions', right: true }]}>
    {units.map((unit) => {
      let itemGroupsStr = '';
      if (Array.isArray(unit.item_groups)) {
        itemGroupsStr = unit.item_groups.map((group) => group.item_group).join(', ');
      } else if (typeof unit.item_groups === 'string') {
        itemGroupsStr = unit.item_groups;
      }
      return (
        <tr key={unit.name} className="transition-colors hover:bg-gray-50/50">
          <td className="px-5 py-3.5 font-semibold text-gray-900" data-label="Kitchen & printer">{unit.production || unit.production_unit_name || unit.name}</td>
          {isMultiBranch && <td className="px-5 py-3.5" data-label="Branch">{unit.branch || 'Main'}</td>}
          <td className="px-5 py-3.5" data-label="Item Groups">{itemGroupsStr || <span className="text-gray-500">—</span>}</td>
          <td className="px-5 py-3.5" data-label="Kitchen is">
            <label className="inline-flex min-h-11 items-center gap-2">
              <Switch
                checked={!unit.disable}
                onCheckedChange={(on) => onToggle(unit, on)}
                aria-label={`Kitchen ${unit.production || unit.name} is ${unit.disable ? 'off' : 'on'}`}
              />
              <span className={unit.disable ? 'text-gray-500' : 'font-medium text-green-700'}>{unit.disable ? 'Off' : 'On'}</span>
            </label>
          </td>
          <td className="px-5 py-3.5 text-right" data-label="Actions">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => onEdit(unit)}
              className="h-11 w-11 p-0 text-gray-500 hover:text-primary md:h-9 md:w-9 [@media(pointer:coarse)]:h-11 [@media(pointer:coarse)]:w-11"
              title="Edit Kitchen & printer"
            >
              <Edit2 className="w-4 h-4" />
            </Button>
          </td>
        </tr>
      );
    })}
  </AdminTable>
);

interface KitchenFormProps {
  values: KitchenFormValues;
  onChange: (values: KitchenFormValues) => void;
  rows: ItemGroupRow[];
  onRowsChange: (rows: ItemGroupRow[]) => void;
  itemGroupOptions: { name: string; item_group_name?: string }[];
  branches: { name: string }[];
  isMultiBranch: boolean;
  editing: boolean;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const KitchenForm: React.FC<KitchenFormProps> = ({ values, onChange, rows, onRowsChange, itemGroupOptions, branches, isMultiBranch, editing, saving, onSubmit, onCancel }) => (
  <form onSubmit={onSubmit} className="space-y-5 text-sm">
    <div>
      <label htmlFor="production-unit-name" className="block font-semibold text-gray-700 mb-1.5">
        Kitchen name <span className="text-red-500">*</span>
      </label>
      <Input
        id="production-unit-name"
        value={values.production_unit_name}
        onChange={(e) => onChange({ ...values, production_unit_name: e.target.value })}
        required
        placeholder="e.g. Main Kitchen, Bar"
      />
    </div>

    {isMultiBranch && <div>
      <label htmlFor="branch" className="block font-semibold text-gray-700 mb-1.5">
        Branch <span className="text-red-500">*</span>
      </label>
      <SearchableSelect
        id="branch"
        value={values.branch}
        onChange={(_, val) => onChange({ ...values, branch: val })}
        options={branches.map(b => ({ value: b.name, label: b.name }))}
        placeholder="Select branch…"
      />
    </div>}

    {/* Item Groups Section */}
    <div className="space-y-3 pt-2" role="group" aria-labelledby="item-groups-label">
      <div className="flex items-center justify-between">
        <p id="item-groups-label" className="block font-semibold text-gray-700 text-sm">
          Item Groups <span className="text-red-500">*</span>
        </p>
      </div>

      <div className="space-y-3">
        {rows.map((row, index) => {
          const filteredOptions = itemGroupOptions
            .filter(ig => {
              const igName = ig.name;
              return (
                row.item_group === igName ||
                !rows.some((r, rIdx) => rIdx !== index && r.item_group === igName)
              );
            })
            .map(ig => ({
              value: ig.name,
              label: ig.item_group_name || ig.name,
            }));

          return (
            <div key={row.id} className="flex items-center gap-3 relative" style={{ zIndex: 50 - index }}>
              <div className="flex-1">
                <SearchableSelect
                  id={`item-group-${index}`}
                  value={row.item_group}
                  options={filteredOptions}
                  placeholder="Select item group…"
                  onChange={(_, value) => {
                    const isDup = rows.some((r, rIdx) => r.item_group === value && rIdx !== index);
                    if (isDup) {
                      showToast.error('This Item Group is already selected');
                      return;
                    }
                    const updatedRows = [...rows];
                    updatedRows[index] = { ...updatedRows[index], item_group: value };
                    onRowsChange(updatedRows);
                  }}
                />
              </div>

              {rows.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => {
                    onRowsChange(rows.filter((_, idx) => idx !== index));
                  }}
                  className="h-11 w-11 shrink-0 p-0 text-red-600 hover:bg-red-50 hover:text-red-700"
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
        onClick={() => {
          onRowsChange([...rows, createEmptyItemGroupRow()]);
        }}
        className="w-full py-2 border-dashed border-primary text-primary hover:bg-primary/5 flex items-center justify-center gap-1.5 text-xs font-semibold mt-2"
      >
        <Plus className="w-4 h-4" />
        <span>Add Item Group</span>
      </Button>
    </div>

    <div className="pt-6 flex justify-end gap-3 border-t mt-6 border-gray-100">
      <Button
        type="button"
        variant="outline"
        onClick={onCancel}
        disabled={saving}
        className="font-semibold"
      >
        Cancel
      </Button>
      <Button
        type="submit"
        disabled={saving}
        className="bg-primary hover:bg-primary/90 text-white font-semibold shadow-xs disabled:opacity-50 disabled:cursor-not-allowed"
      >
        <span>{editing ? 'Save Changes' : 'Save Unit'}</span>
      </Button>
    </div>
  </form>
);
