import React, { useState, useEffect, useCallback } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Plus, Layers } from 'lucide-react';
import { Button, showToast, PageHeader, EmptyState, SkeletonRows } from '@trevo/ui';
import { RoomForm, RoomList, type RoomFormValues, type TrevoRoomRecord } from '../../components/rooms/RoomParts';
import { dashboardService } from '../../services/dashboard';
import { call } from '@trevo/core';
import SideDrawer from '../../components/layout/SideDrawer';

export const RoomPage: React.FC = () => {
  const { activeBranchId, isMultiBranch } = useBranchContext();
  const [rooms, setRooms] = useState<TrevoRoomRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [editingRoom, setEditingRoom] = useState<TrevoRoomRecord | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  // Branch options
  const [branches, setBranches] = useState<{ name: string }[]>([]);

  const [newRoom, setNewRoom] = useState<RoomFormValues>({
    room_name: '',
    room_type: 'AC',
    branch: '',
    kot_printing: false,
    print_format: '',
    block_takeaway: false,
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
    setLoading(true);
    try {
      const records = await dashboardService.getModuleRecords<TrevoRoomRecord>('Trevo Room', activeBranchId);
      if (isCurrent()) {
        setRooms(records);
      }
    } catch {
      if (isCurrent()) {
        setRooms([]);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    let active = true;
    void fetchBranches(() => active);
    void fetchRooms(() => active);
    return () => {
      active = false;
    };
  }, [fetchBranches, fetchRooms]);

  const openAddDrawer = () => {
    setEditingRoom(null);
    setNewRoom({
      room_name: '',
      room_type: 'AC',
      branch: activeBranchId !== 'all' ? activeBranchId : '',
      kot_printing: false,
      print_format: '',
      block_takeaway: false,
    });
    setIsDrawerOpen(true);
  };

  const openEditDrawer = (room: TrevoRoomRecord) => {
    setEditingRoom(room);
    // Derive display name from room.name, stripping branch suffix if present
    let displayName = room.name;
    if (room.branch && displayName.endsWith(` - ${room.branch}`)) {
      displayName = displayName.substring(0, displayName.length - (` - ${room.branch}`).length);
    }
    setNewRoom({
      room_name: displayName,
      room_type: room.room_type || 'AC',
      branch: room.branch || '',
      kot_printing: room.kot_printing === 1,
      print_format: room.print_format || '',
      block_takeaway: room.block_takeaway === 1,
    });
    setIsDrawerOpen(true);
  };

  const handleSaveRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRoom && !newRoom.room_name) return;
    setSaving(true);
    try {
      if (editingRoom) {
        // Derive display name from room.name, stripping branch suffix if present
        let originalDisplayName = editingRoom.name;
        if (editingRoom.branch && originalDisplayName.endsWith(` - ${editingRoom.branch}`)) {
          originalDisplayName = originalDisplayName.substring(0, originalDisplayName.length - (` - ${editingRoom.branch}`).length);
        }

        const original = {
          room_name: originalDisplayName || '',
          room_type: editingRoom.room_type || 'AC',
          branch: editingRoom.branch || '',
          kot_printing: editingRoom.kot_printing === 1 ? 1 : 0,
          print_format: editingRoom.print_format || '',
          block_takeaway: editingRoom.block_takeaway === 1 ? 1 : 0,
        };
        const current = {
          room_name: newRoom.room_name || '',
          room_type: newRoom.room_type || 'AC',
          branch: newRoom.branch || '',
          kot_printing: newRoom.kot_printing ? 1 : 0,
          print_format: newRoom.print_format || '',
          block_takeaway: newRoom.block_takeaway ? 1 : 0,
        };
        if (JSON.stringify(original) === JSON.stringify(current)) {
          showToast.warning('No changes in document');
          setSaving(false);
          return;
        }

        let currentName = editingRoom.name;
        const newDocName = newRoom.branch ? `${newRoom.room_name} - ${newRoom.branch}` : newRoom.room_name;
        if (newDocName !== editingRoom.name) {
          await call('frappe.client.rename_doc', {
            doctype: 'Trevo Room',
            old_name: editingRoom.name,
            new_name: newDocName,
          });
          currentName = newDocName;
        }

        await call('frappe.client.set_value', {
          doctype: 'Trevo Room',
          name: currentName,
          fieldname: {
            room_type: newRoom.room_type,
            branch: newRoom.branch,
            kot_printing: newRoom.kot_printing ? 1 : 0,
            print_format: newRoom.print_format,
            block_takeaway: newRoom.block_takeaway ? 1 : 0,
          },
        });
      } else {
        await call('frappe.client.insert', {
          doc: {
            doctype: 'Trevo Room',
            name: `${newRoom.room_name} - ${newRoom.branch}`,
            room_type: newRoom.room_type,
            branch: newRoom.branch || undefined,
            kot_printing: newRoom.kot_printing ? 1 : 0,
            print_format: newRoom.print_format,
            block_takeaway: newRoom.block_takeaway ? 1 : 0,
          },
        });
      }
      showToast.success('Room saved');
      fetchRooms();
      setIsDrawerOpen(false);
    } catch (err: unknown) {
      showToast.error(err instanceof Error && err.message ? err.message : 'Failed to save room');
      console.error('Failed to save Trevo Room', err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Rooms"
        description="Dining areas that group your tables, such as Main Hall or Terrace."
        actions={
          <>
          <Button
            onClick={openAddDrawer}
            className="min-h-11 gap-1.5 max-sm:w-full"
          >
            <Plus className="w-4 h-4" />
            <span>Add room</span>
          </Button>
          </>
        }
      />

      {loading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <SkeletonRows rows={5} />
        </div>
      ) : rooms.length === 0 ? (
        <EmptyState
          icon={<Layers />}
          title="No rooms yet"
          text="Add a dining room or area to organise your tables."
          action={
            <Button onClick={openAddDrawer} className="gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Add room</span>
            </Button>
          }
        />
      ) : (
        <RoomList rooms={rooms} isMultiBranch={isMultiBranch} onEdit={openEditDrawer} />
      )}

      {/* Add/Edit SideDrawer */}
      <SideDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={editingRoom ? 'Edit Room' : 'Add Room'}
      >
        <RoomForm
          values={newRoom}
          onChange={setNewRoom}
          branches={branches}
          isMultiBranch={isMultiBranch}
          editing={!!editingRoom}
          saving={saving}
          onSubmit={handleSaveRoom}
          onCancel={() => setIsDrawerOpen(false)}
        />
      </SideDrawer>
    </div>
  );
};

export default RoomPage;
