import React, { useState, useEffect, useCallback } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { showToast, PageHeader } from '@trevo/ui';
import { TableForm, type TableFormValues, type TrevoTableRecord } from '../../components/tables/TableParts';
import { TableViewControls, type TableViewMode } from '../../components/tables/TableViewControls';
import { TableBody } from '../../components/tables/TableBody';
import { dashboardService } from '../../services/dashboard';
import { tableService } from '../../services/tables';
import SideDrawer from '../../components/layout/SideDrawer';

export const TablePage: React.FC = () => {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [tables, setTables] = useState<TrevoTableRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [viewMode, setViewMode] = useState<TableViewMode>('list');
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
      const result = await tableService.save(editingTable, newTable, activeBranchId);
      if (result === 'unchanged') {
        showToast.warning('No changes in document');
        return;
      }
      if (result === 'no-restaurant') {
        showToast.error('No restaurant configured for this branch — set one up first');
        return;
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
        actions={<TableViewControls viewMode={viewMode} onViewMode={setViewMode} onAdd={openAddDrawer} />}
      />

      <TableBody
        loading={loading}
        tables={tables}
        viewMode={viewMode}
        isMultiBranch={isMultiBranch}
        activeBranchId={activeBranchId}
        onAdd={openAddDrawer}
        onEdit={openEditDrawer}
        onBackToList={() => setViewMode('list')}
        onRefresh={fetchTables}
      />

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
