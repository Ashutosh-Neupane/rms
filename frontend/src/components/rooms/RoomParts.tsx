import React from 'react';
import { Edit2, Layers } from 'lucide-react';
import { Badge, Button, Input } from '@trevo/ui';
import { SearchableSelect } from '../common/SearchableSelect';
import { Switch } from '../ui/switch';

export interface TrevoRoomRecord {
  name: string;
  room_name?: string;
  room_type?: string;
  branch?: string;
  kot_printing?: number;
  print_format?: string;
  block_takeaway?: number;
}

export interface RoomFormValues {
  room_name: string;
  room_type: string;
  branch: string;
  kot_printing: boolean;
  print_format: string;
  block_takeaway: boolean;
}

/** Rooms as a list on phones and a table on bigger screens. */
export const RoomList: React.FC<{ rooms: TrevoRoomRecord[]; isMultiBranch: boolean; onEdit: (room: TrevoRoomRecord) => void }> = ({ rooms, isMultiBranch, onEdit }) => (
  <div className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
    <ul className="divide-y divide-gray-100 sm:hidden">
      {rooms.map((room) => (
        <li key={room.name} className="flex items-center justify-between gap-3 px-4 py-3">
          <div className="min-w-0">
            <p className="truncate font-semibold text-gray-900">{room.name}</p>
            <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-500">
              <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary text-[10px]">
                <Layers className="w-3 h-3 mr-1" />
                {room.room_type === 'NON-AC' ? 'Non-AC' : (room.room_type || 'General')}
              </Badge>
              {isMultiBranch && <span>{room.branch || 'Main'}</span>}
            </div>
          </div>
          <Button variant="ghost" onClick={() => onEdit(room)} aria-label={`Edit ${room.name}`} className="h-11 w-11 shrink-0 p-0 text-gray-500 hover:text-primary">
            <Edit2 className="w-4 h-4" />
          </Button>
        </li>
      ))}
    </ul>
    <table className="hidden w-full text-left text-body text-gray-600 sm:table">
      <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
        <tr>
          <th className="px-6 py-4">Room Name</th>
          <th className="px-6 py-4">Room Type</th>
          {isMultiBranch && <th className="px-6 py-4">Branch</th>}
          <th className="px-6 py-4 text-right">Actions</th>
        </tr>
      </thead>
      <tbody className="divide-y divide-gray-100">
        {rooms.map((room) => (
          <tr key={room.name} className="hover:bg-primary/10 transition-colors">
            <td className="px-6 py-4 font-semibold text-gray-900" >{room.name}</td>
            <td className="px-6 py-4" >
              <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary text-[10px]">
                <Layers className="w-3 h-3 mr-1" />
                {room.room_type === 'NON-AC' ? 'Non-AC' : (room.room_type || 'General')}
              </Badge>
            </td>
            {isMultiBranch && <td className="px-6 py-4" >{room.branch || 'Main'}</td>}
            <td className="px-6 py-4 text-right" >
              <Button variant="ghost" size="sm" onClick={() => onEdit(room)} aria-label={`Edit ${room.name}`} className="text-gray-500 hover:text-primary">
                <Edit2 className="w-4 h-4" />
              </Button>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

interface RoomFormProps {
  values: RoomFormValues;
  onChange: (values: RoomFormValues) => void;
  branches: { name: string }[];
  isMultiBranch: boolean;
  editing: boolean;
  saving: boolean;
  onSubmit: (e: React.FormEvent) => void;
  onCancel: () => void;
}

export const RoomForm: React.FC<RoomFormProps> = ({ values, onChange, branches, isMultiBranch, editing, saving, onSubmit, onCancel }) => (
  <form onSubmit={onSubmit} className="space-y-4 text-sm">
    <div>
      <label htmlFor="room_name" className="block font-semibold text-gray-700 mb-1">Room Name</label>
      <Input
        id="room_name"
        value={values.room_name}
        onChange={(e) => onChange({ ...values, room_name: e.target.value })}
        required
      />
    </div>

    <div>
      <label htmlFor="room_type" className="block font-semibold text-gray-700 mb-1">Room Type</label>
      <SearchableSelect
        id="room_type"
        value={values.room_type}
        onChange={(_, value) => onChange({ ...values, room_type: value })}
        options={[
          { value: 'AC', label: 'AC' },
          { value: 'NON-AC', label: 'Non-AC' },
        ]}
      />
    </div>

    {/* Branch field (only when there is more than one branch) */}
    {isMultiBranch && <div>
      <label htmlFor="branch" className="block font-semibold text-gray-700 mb-1">Branch</label>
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

    <div className="pt-4 border-t border-gray-100">
      <h3 className="font-semibold text-gray-900 mb-3">Printer Configuration</h3>
      <div className="space-y-3">
        <div className="flex items-center space-x-2">
          <Switch
            id="kot_printing"
            checked={values.kot_printing}
            onCheckedChange={(checked) => onChange({ ...values, kot_printing: checked })}
          />
          <label htmlFor="kot_printing" className="text-gray-700 cursor-pointer">Enable KOT Printing for this room</label>
        </div>

        {values.kot_printing && (
          <div>
            <label htmlFor="room_print_format" className="block font-medium text-gray-700 mb-1">Print Format</label>
            <Input
              id="room_print_format"
              value={values.print_format}
              onChange={(e) => onChange({ ...values, print_format: e.target.value })}
            />
          </div>
        )}

        <div className="flex items-center space-x-2">
          <Switch
            id="block_takeaway"
            checked={values.block_takeaway}
            onCheckedChange={(checked) => onChange({ ...values, block_takeaway: checked })}
          />
          <label htmlFor="block_takeaway" className="text-gray-700 cursor-pointer">Block Takeaway / Delivery Printing</label>
        </div>
      </div>
    </div>

    <div className="pt-6 flex justify-end gap-2 border-t mt-4 border-gray-100">
      <Button type="button" variant="outline" onClick={onCancel} disabled={saving}>
        Cancel
      </Button>
      <Button type="submit" disabled={saving} className="bg-primary hover:bg-primary/90 text-white">
        {editing ? 'Save Changes' : 'Save Room'}
      </Button>
    </div>
  </form>
);
