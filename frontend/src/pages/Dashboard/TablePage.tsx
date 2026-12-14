import React, { useState, useEffect, useCallback } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Grid, Plus, List, LayoutTemplate } from 'lucide-react';
import { Button, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { TableForm, TableGrid, TableList, type TableFormValues, type TrevoTableRecord } from '../../components/tables/TableParts';
import { dashboardService } from '../../services/dashboard';
import { call } from '@trevo/core';
import SideDrawer from '../../components/layout/SideDrawer';
import TableLayoutView from './TableLayoutView';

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

  const [newTable, setNewTable] = useState<TableFormValues>({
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
        <TableGrid tables={tables} isMultiBranch={isMultiBranch} onEdit={openEditDrawer} />
      ) : (
        <TableList tables={tables} isMultiBranch={isMultiBranch} onEdit={openEditDrawer} />
      )}

      {/* Add/Edit SideDrawer */}
      <SideDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={editingTable ? 'Edit Dining Table' : 'Add Dining Table'}
      >
        <TableForm
          values={newTable}
          onChange={setNewTable}
          branches={branches}
          rooms={rooms}
          isMultiBranch={isMultiBranch}
          editing={!!editingTable}
          saving={saving}
          onSubmit={handleSaveTable}
          onCancel={() => setIsDrawerOpen(false)}
        />
      </SideDrawer>
    </div>
  );
};

export default TablePage;
