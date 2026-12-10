import React, { useState, useEffect, useCallback } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Grid, Plus, Users, Square, List, Edit2, LayoutTemplate } from 'lucide-react';
import { Card, Button, Badge, Input, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { Switch } from '../../components/ui/switch';
import { dashboardService } from '../../services/dashboard';
import { call } from '@trevo/core';
import SideDrawer from '../../components/layout/SideDrawer';
import TableLayoutView from './TableLayoutView';

interface TrevoTableRecord {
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

export const TablePage: React.FC = () => {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [tables, setTables] = useState<TrevoTableRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<'grid' | 'list' | 'layout'>('list');
  const [editingTable, setEditingTable] = useState<TrevoTableRecord | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  // Branch options from Branch doctype
  const [branches, setBranches] = useState<{ name: string }[]>([]);
  // Room options from Trevo Room doctype
  const [rooms, setRooms] = useState<{ name: string; room_name?: string }[]>([]);

  const [newTable, setNewTable] = useState({
    table_name: '',
    no_of_seats: '4',
    minimum_seating: '1',
    branch: '',
    restaurant_room: '',
    table_shape: 'Square',
    is_take_away: false,
  });

  const fetchBranches = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const res = await dashboardService.getModuleRecords<{ name: string }>('Branch', 'all');
      if (isCurrent()) setBranches(res || []);
    } catch {
      if (isCurrent()) setBranches([]);
    }
  }, []);

  const fetchRooms = useCallback(async (isCurrent: () => boolean = () => true) => {
    try {
      const res = await dashboardService.getModuleRecords<{ name: string; room_name?: string }>('Trevo Room', activeBranchId);
      if (isCurrent()) setRooms(res || []);
    } catch {
      if (isCurrent()) setRooms([]);
    }
  }, [activeBranchId]);

  const fetchTables = useCallback(async (isCurrent: () => boolean = () => true) => {
    setLoading(true);
    try {
      const records = await dashboardService.getModuleRecords<TrevoTableRecord>('Trevo Table', activeBranchId);
      if (isCurrent()) {
        setTables(records);
      }
    } catch {
      if (isCurrent()) {
        setTables([]);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    let active = true;
    void fetchBranches(() => active);
    void fetchRooms(() => active);
    void fetchTables(() => active);
    return () => {
      active = false;
    };
  }, [fetchBranches, fetchRooms, fetchTables]);

  const openAddDrawer = () => {
    setEditingTable(null);
    setNewTable({
      table_name: '',
      no_of_seats: '4',
      minimum_seating: '1',
      branch: activeBranchId !== 'all' ? activeBranchId : '',
      restaurant_room: '',
      table_shape: 'Square',
      is_take_away: false,
    });
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (table: TrevoTableRecord) => {
    setEditingTable(table);
    setNewTable({
      table_name: table.table_name || table.name || '',
      no_of_seats: table.no_of_seats?.toString() || '4',
      minimum_seating: table.minimum_seating?.toString() || '1',
      branch: table.branch || '',
      restaurant_room: table.restaurant_room || '',
      table_shape: table.table_shape || 'Square',
      is_take_away: !!table.is_take_away,
    });
    setIsDrawerOpen(true);
  };

  const handleSaveTable = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTable.table_name) return;

    if (!newTable.restaurant_room || !newTable.restaurant_room.trim()) {
      showToast.warning('Please select a room for the table');
      return;
    }

    setSaving(true);
    try {
      if (editingTable) {
        const original = {
          table_name: editingTable.table_name || editingTable.name || '',
          no_of_seats: Number.parseInt(String(editingTable.no_of_seats ?? ''), 10) || 0,
          minimum_seating: Number.parseInt(String(editingTable.minimum_seating ?? ''), 10) || 0,
          branch: editingTable.branch || '',
          restaurant_room: editingTable.restaurant_room || '',
          table_shape: editingTable.table_shape || 'Square',
          is_take_away: editingTable.is_take_away ? 1 : 0,
        };
        const current = {
          table_name: newTable.table_name || '',
          no_of_seats: Number.parseInt(String(newTable.no_of_seats ?? ''), 10) || 0,
          minimum_seating: Number.parseInt(String(newTable.minimum_seating ?? ''), 10) || 0,
          branch: newTable.branch || '',
          restaurant_room: newTable.restaurant_room || '',
          table_shape: newTable.table_shape || 'Square',
          is_take_away: newTable.is_take_away ? 1 : 0,
        };
        if (JSON.stringify(original) === JSON.stringify(current)) {
          showToast.warning('No changes in document');
          setSaving(false);
          return;
        }

        let currentName = editingTable.name;
        const branchName = newTable.branch || activeBranchId;
        const uniqueTableName = `${newTable.table_name} - ${branchName}`;
        if (uniqueTableName !== editingTable.name) {
          await call('frappe.client.rename_doc', {
            doctype: 'Trevo Table',
            old_name: editingTable.name,
            new_name: uniqueTableName,
          });
          currentName = uniqueTableName;
        }

        await call('frappe.client.set_value', {
          doctype: 'Trevo Table',
          name: currentName,
          fieldname: {
            table_name: newTable.table_name,
            no_of_seats: parseInt(newTable.no_of_seats),
            minimum_seating: parseInt(newTable.minimum_seating),
            branch: newTable.branch,
            restaurant_room: newTable.restaurant_room,
            table_shape: newTable.table_shape,
            is_take_away: newTable.is_take_away ? 1 : 0,
          },
        });
      } else {
        let restaurantName = '';
        if (newTable.branch) {
          try {
            const resList = await call<{ name: string }[] | { message?: { name: string }[] }>('frappe.client.get_list', {
              doctype: 'Trevo Restaurant',
              filters: [['branch', '=', newTable.branch]],
              fields: ['name'],
              limit: 1
            });
            const records = Array.isArray(resList) ? resList : resList.message ?? [];
            restaurantName = records[0]?.name ?? '';
          } catch (err) {
            console.error('Failed to fetch restaurant for branch', err);
          }
        }
        if (!restaurantName) {
          showToast.error('No restaurant configured for this branch — set one up first');
          return;
        }

        const branchName = newTable.branch || activeBranchId;
        const uniqueTableName = `${newTable.table_name} - ${branchName}`;

        await call('frappe.client.insert', {
          doc: {
            doctype: 'Trevo Table',
            name: uniqueTableName,
            table_name: newTable.table_name,
            restaurant: restaurantName,
            no_of_seats: parseInt(newTable.no_of_seats),
            minimum_seating: parseInt(newTable.minimum_seating),
            branch: newTable.branch || undefined,
            restaurant_room: newTable.restaurant_room,
            table_shape: newTable.table_shape,
            is_take_away: newTable.is_take_away ? 1 : 0,
          },
        });
      }
      showToast.success('Table saved');
      fetchTables();
      setIsDrawerOpen(false);
    } catch (err) {
      console.error('Failed to save Trevo Table', err);
      showToast.error(`Failed to save table: ${err instanceof Error ? err.message : 'Unknown error'}`);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Tables"
        description="The tables guests sit at. Pick a view or change the floor layout."
        actions={
          <>
          <div className="flex rounded-lg bg-gray-100 p-1" role="group" aria-label="Table view">
            {([['list', List, 'List view'], ['grid', Grid, 'Grid view']] as const).map(([mode, Icon, label]) => (
              <Button
                key={mode}
                type="button"
                variant="ghost"
                size="icon"
                aria-label={label}
                aria-pressed={viewMode === mode}
                onClick={() => setViewMode(mode)}
                className={`rounded-md ${viewMode === mode ? 'bg-white text-gray-900 shadow-sm hover:bg-white' : 'text-gray-500 hover:text-gray-900'}`}
              >
                <Icon className="w-4 h-4" />
              </Button>
            ))}
          </div>
          <div className="flex w-full items-center gap-3 md:w-auto">
            <Button
              variant="outline"
              onClick={() => setViewMode('layout')}
              className={`min-h-11 flex-1 border-gray-300 text-gray-700 font-semibold flex items-center justify-center gap-1.5 md:flex-none ${viewMode === 'layout' ? 'bg-primary/10 border-primary/30 text-primary' : ''}`}
            >
              <LayoutTemplate className="w-4 h-4" />
              <span>Floor layout</span>
            </Button>
            <Button
              onClick={openAddDrawer}
              className="min-h-11 flex-1 gap-1.5 md:flex-none"
            >
              <Plus className="w-4 h-4" />
              <span>Add table</span>
            </Button>
          </div>
          </>
        }
      />

      {loading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <SkeletonRows rows={5} />
        </div>
      ) : tables.length === 0 ? (
        <EmptyState
          icon={<Grid />}
          title="No tables yet"
          text="Add your dining tables so waiters can start taking orders."
          action={
            <Button onClick={openAddDrawer} className="gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Add table</span>
            </Button>
          }
        />
      ) : viewMode === 'layout' ? (
        <div className="bg-white border border-gray-200 rounded-lg shadow-xs overflow-hidden relative h-[calc(100dvh-16rem)] min-h-[420px] md:h-[600px]">
          <TableLayoutView
            selectedRoom="All"
            branch={activeBranchId === 'all' ? undefined : activeBranchId}
            tables={tables.map((t) => ({ ...t, room: t.restaurant_room }))}
            onBackToGrid={() => setViewMode('list')}
            onRefresh={fetchTables}
          />
        </div>
      ) : viewMode === 'grid' ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {tables.map((t) => (
            <Card key={t.name} role="button" tabIndex={0} aria-label={`Edit ${t.table_name || t.name}`} onKeyDown={(e) => { if (e.key === 'Enter') openEditDrawer(t); }} className="p-5 rounded-lg border border-gray-200 bg-white shadow-xs hover:shadow-md transition-[box-shadow,border-color] hover:border-primary/20 flex flex-col justify-between relative group cursor-pointer" onClick={() => openEditDrawer(t)}>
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
      ) : (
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
                  <Button variant="ghost" onClick={() => openEditDrawer(t)} aria-label={`Edit ${t.table_name || t.name}`} className="h-11 w-11 p-0 text-gray-500 hover:text-primary">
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
                    <Button variant="ghost" size="sm" onClick={() => openEditDrawer(t)} aria-label={`Edit ${t.table_name || t.name}`} className="text-gray-500 hover:text-primary">
                      <Edit2 className="w-4 h-4" />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit SideDrawer */}
      <SideDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={editingTable ? 'Edit Dining Table' : 'Add Dining Table'}
      >
        <form onSubmit={handleSaveTable} className="space-y-5">
          <div className="space-y-4">
            <div>
              <label htmlFor="new-table-name" className="block text-sm font-semibold text-gray-700 mb-1">Table Name</label>
              <Input
                id="new-table-name"
                value={newTable.table_name}
                onChange={(e) => setNewTable({ ...newTable, table_name: e.target.value })}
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
                  value={newTable.no_of_seats}
                  onChange={(e) => setNewTable({ ...newTable, no_of_seats: e.target.value })}
                  className="w-full"
                />
              </div>
              <div>
                <label htmlFor="new-table-min-seating" className="block text-sm font-semibold text-gray-700 mb-1">Min. Seating</label>
                <Input
                  id="new-table-min-seating"
                  type="number"
                  value={newTable.minimum_seating}
                  onChange={(e) => setNewTable({ ...newTable, minimum_seating: e.target.value })}
                  className="w-full"
                />
              </div>
            </div>

            {/* Branch — Select from Branch doctype */}
            {isMultiBranch && <div>
              <label htmlFor="branch" className="block text-sm font-semibold text-gray-700 mb-1">Branch</label>
              <SearchableSelect
                id="branch"
                value={newTable.branch}
                onChange={(_, value) => setNewTable({ ...newTable, branch: value })}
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
                value={newTable.restaurant_room}
                onChange={(_, value) => setNewTable({ ...newTable, restaurant_room: value })}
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
                value={newTable.table_shape}
                onChange={(_, value) => setNewTable({ ...newTable, table_shape: value })}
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
                checked={newTable.is_take_away}
                onCheckedChange={(checked) => setNewTable({ ...newTable, is_take_away: checked })}
              />
              <label htmlFor="is_take_away" className="text-sm font-medium text-gray-700 cursor-pointer">
                Is Take Away Table
              </label>
            </div>
          </div>

          <div className="pt-6 flex justify-end gap-3 border-t border-gray-100">
            <Button type="button" variant="outline" onClick={() => setIsDrawerOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" className="bg-primary hover:bg-primary/90 text-white shadow-sm" disabled={saving}>
              {editingTable ? 'Save Changes' : 'Save Table'}
            </Button>
          </div>
        </form>
      </SideDrawer>
    </div>
  );
};

export default TablePage;
