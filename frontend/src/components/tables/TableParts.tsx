import React from 'react';
import { Edit2, Square, Users } from 'lucide-react';
import { Badge, Button, Card, Input } from '@trevo/ui';
import { SearchableSelect } from '../common/SearchableSelect';
import { Switch } from '../ui/switch';

export interface TrevoTableRecord {
  name: string;
  table_name?: string;
  no_of_seats?: number;
  minimum_seating?: number;
  restaurant?: string;
  restaurant_room?: string;
  branch?: string;
  table_shape?: string;
  is_take_away?: boolean;
  status?: string;
}

export interface TableFormValues {
  table_name: string;
  no_of_seats: string;
  minimum_seating: string;
  branch: string;
  restaurant_room: string;
  table_shape: string;
  is_take_away: boolean;
}

interface ViewProps {
  tables: TrevoTableRecord[];
  isMultiBranch: boolean;
  onEdit: (table: TrevoTableRecord) => void;
}

/** Tables as cards. */
export const TableGrid: React.FC<ViewProps> = ({ tables, isMultiBranch, onEdit }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
    {tables.map((t) => (
      <Card key={t.name} role="button" tabIndex={0} aria-label={`Edit ${t.table_name || t.name}`} onKeyDown={(e) => { if (e.key === 'Enter') onEdit(t); }} className="p-5 rounded-lg border border-gray-200 bg-white shadow-xs hover:shadow-md transition-[box-shadow,border-color] hover:border-primary/20 flex flex-col justify-between relative group cursor-pointer" onClick={() => onEdit(t)}>
        <div>
          <div className="flex items-center justify-between">
            <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary text-[10px]">
              <Square className="w-3 h-3 mr-1" />
              {t.table_shape || 'Square'}
            </Badge>
            <Badge variant={t.status === 'Occupied' ? 'warning' : 'success'} size="sm">
              {t.status || 'Available'}
            </Badge>
          </div>
          <h3 className="mt-3 text-xl font-bold text-gray-900 tracking-tight">{t.table_name || t.name}</h3>
          <p className="text-xs text-gray-500 mt-1 font-medium">{t.restaurant_room || 'Main Hall'}</p>
        </div>
        <div className="mt-4 pt-3 border-t border-gray-100 flex items-center justify-between text-xs text-gray-600 font-semibold">
          <span className="flex items-center">
            <Users className="w-3.5 h-3.5 mr-1 text-primary" />
            {t.no_of_seats || 4} Seats
          </span>
          {isMultiBranch && <span className="text-gray-400">Branch: {t.branch || 'Main'}</span>}
        </div>
        <div className="absolute inset-0 bg-primary/5 opacity-0 group-hover:opacity-100 transition-opacity rounded-lg flex items-center justify-center">
          <Edit2 className="w-6 h-6 text-primary" />
        </div>
      </Card>
    ))}
    </div>
);

/** Tables as a list on phones and a table on bigger screens. */
export const TableList: React.FC<ViewProps> = ({ tables, isMultiBranch: _multi, onEdit }) => (
  <div className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
    <ul className="divide-y divide-gray-100 sm:hidden">
      {tables.map((t) => (
        <li key={t.name} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900">{t.table_name || t.name}</p>
            <p className="truncate text-xs text-gray-500">
              {t.restaurant_room || 'Main Hall'} · {t.no_of_seats || 4} seats · {t.table_shape || 'Square'}
            </p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            <Badge variant={t.status === 'Occupied' ? 'warning' : 'success'} size="sm">
              {t.status || 'Available'}
            </Badge>
            <Button variant="ghost" onClick={() => onEdit(t)} aria-label={`Edit ${t.table_name || t.name}`} className="h-11 w-11 p-0 text-gray-500 hover:text-primary">
              <Edit2 className="w-4 h-4" />
            </Button>
          </div>
        </li>
      ))}
    </ul>
    <table className="hidden w-full text-left text-body text-gray-600 sm:table">
      <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
        <tr>
          <th className="px-6 py-4">Table Name</th>
          <th className="px-6 py-4">Room</th>
          <th className="px-6 py-4">Seats</th>
          <th className="px-6 py-4">Shape</th>
          <th className="px-6 py-4">Status</th>
          <th className="px-6 py-4 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {tables.map((t) => (
          <tr key={t.name} className="hover:bg-primary/10 transition-colors">
            <td className="px-6 py-4 font-semibold text-gray-900">{t.table_name || t.name}</td>
            <td className="px-6 py-4">{t.restaurant_room || 'Main Hall'}</td>
            <td className="px-6 py-4 font-mono">{t.no_of_seats || 4}</td>
            <td className="px-6 py-4">
              <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary text-[10px]">
                {t.table_shape || 'Square'}
              </Badge>
            </td>
            <td className="px-6 py-4">
              <Badge variant={t.status === 'Occupied' ? 'warning' : 'success'} size="sm">
                {t.status || 'Available'}
              </Badge>
            </td>
            <td className="px-6 py-4 text-right">
              <Button variant="ghost" size="sm" onClick={() => onEdit(t)} aria-label={`Edit ${t.table_name || t.name}`} className="text-gray-500 hover:text-primary">
                <Edit2 className="w-4 h-4" />
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

interface TableFormProps {
  values: TableFormValues;
  onChange: (values: TableFormValues) => void;
  branches: { name: string }[];
  rooms: { name: string; room_name?: string }[];
  isMultiBranch: boolean;
  editing: boolean;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const TableForm: React.FC<TableFormProps> = ({ values, onChange, branches, rooms, isMultiBranch, editing, saving, onSubmit, onCancel }) => (
  <form onSubmit={onSubmit} className="space-y-5">
    <div className="space-y-4">
      <div>
        <label htmlFor="new-table-name" className="block text-sm font-semibold text-gray-700 mb-1">Table Name</label>
        <Input
          id="new-table-name"
          value={values.table_name}
          onChange={(e) => onChange({ ...values, table_name: e.target.value })}
          required
          className="w-full"
        />
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label htmlFor="new-table-seats" className="block text-sm font-semibold text-gray-700 mb-1">Seats Capacity</label>
          <Input
            id="new-table-seats"
            type="number"
            value={values.no_of_seats}
            onChange={(e) => onChange({ ...values, no_of_seats: e.target.value })}
            className="w-full"
          />
        </div>
        <div>
          <label htmlFor="new-table-min-seating" className="block text-sm font-semibold text-gray-700 mb-1">Min. Seating</label>
          <Input
            id="new-table-min-seating"
            type="number"
            value={values.minimum_seating}
            onChange={(e) => onChange({ ...values, minimum_seating: e.target.value })}
            className="w-full"
          />
        </div>
      </div>

      {/* Branch — Select from Branch doctype */}
      {isMultiBranch && <div>
        <label htmlFor="branch" className="block text-sm font-semibold text-gray-700 mb-1">Branch</label>
        <SearchableSelect
          id="branch"
          value={values.branch}
          onChange={(_, value) => onChange({ ...values, branch: value })}
          options={[
            { value: '', label: 'Select Branch' },
            ...branches.map(b => ({ value: b.name, label: b.name }))
          ]}
        />
      </div>}

      {/* Room — Select from Trevo Room docs */}
      <div>
        <label htmlFor="restaurant_room" className="block text-sm font-semibold text-gray-700 mb-1">Room</label>
        <SearchableSelect
          id="restaurant_room"
          value={values.restaurant_room}
          onChange={(_, value) => onChange({ ...values, restaurant_room: value })}
          options={[
            { value: '', label: 'Select Room' },
            ...rooms.map(r => ({ value: r.name, label: r.room_name || r.name }))
          ]}
        />
      </div>

      <div>
        <label htmlFor="table_shape" className="block text-sm font-semibold text-gray-700 mb-1">Table Shape</label>
        <SearchableSelect
          id="table_shape"
          value={values.table_shape}
          onChange={(_, value) => onChange({ ...values, table_shape: value })}
          options={[
            { value: 'Square', label: 'Square' },
            { value: 'Rectangle', label: 'Rectangle' },
            { value: 'Circle', label: 'Circle' },
          ]}
        />
      </div>

      <div className="flex items-center space-x-2 pt-2">
        <Switch
          id="is_take_away"
          checked={values.is_take_away}
          onCheckedChange={(checked) => onChange({ ...values, is_take_away: checked })}
        />
        <label htmlFor="is_take_away" className="text-sm font-medium text-gray-700 cursor-pointer">
          Is Take Away Table
        </label>
      </div>
    </div>

    <div className="pt-6 flex justify-end gap-3 border-t border-gray-100">
      <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" className="bg-primary hover:bg-primary/90 text-white shadow-sm" disabled={saving}>
        {editing ? 'Save Changes' : 'Save Table'}
      </Button>
    </div>
  </form>
);
