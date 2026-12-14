import { useCallback, useState } from 'react';
import { nextId } from '../utils/id';
import { uniqueShortCode, generateTableNames, isAutoTableName } from '../utils/shortCode';
import type { RoomData, TableData } from './ConfigureContext';

/** The rooms and tables of the setup wizard, and everything that changes them. */
export function useRoomsAndTables(persistedRooms?: RoomData[], persistedTables?: TableData[]) {
  const [rooms, setRooms] = useState<RoomData[]>(
    persistedRooms || [{ id: nextId('room'), name: 'Main Dining', tableCount: 4, prefix: 'MD' }]
  );

  const [tables, setTables] = useState<TableData[]>(
    persistedTables ||
      generateTableNames('MD', 4).map((name) => ({
        id: nextId('table'),
        name,
        seats: 4,
        room: 'Main Dining',
        auto: true,
      }))
  );

  const addRoom = useCallback(
    (name: string, tableCount: number) => {
      const taken = new Set(rooms.map((r) => r.prefix));
      const prefix = uniqueShortCode(name, taken);
      const roomId = nextId('room');
      const count = Math.max(0, tableCount);

      setRooms((prev) => [...prev, { id: roomId, name, tableCount: count, prefix }]);

      if (count > 0) {
        const names = generateTableNames(prefix, count);
        setTables((prev) => [
          ...prev,
          ...names.map((tableName) => ({ id: nextId('table'), name: tableName, seats: 4, room: name, auto: true })),
        ]);
      }
    },
    [rooms]
  );

  const renameRoom = useCallback(
    (id: string, newName: string) => {
      const room = rooms.find((r) => r.id === id);
      if (!room || room.name === newName) return;

      const taken = new Set(rooms.filter((r) => r.id !== id).map((r) => r.prefix));
      const newPrefix = uniqueShortCode(newName, taken);
      const oldName = room.name;
      const oldPrefix = room.prefix;

      setTables((prevTables) => {
        // Renumber only tables still matching this room's auto pattern; leave
        // manually-renamed tables' names alone, but always fix the room link
        // (a stale link is a hard "reqd Link" failure server-side).
        const roomTables = prevTables.filter((t) => t.room === oldName);
        const autoTables = roomTables.filter((t) => t.auto && isAutoTableName(t.name, oldPrefix));
        const newNames = generateTableNames(newPrefix, autoTables.length);
        let autoIdx = 0;

        return prevTables.map((t) => {
          if (t.room !== oldName) return t;
          if (t.auto && isAutoTableName(t.name, oldPrefix)) {
            const renamed = { ...t, room: newName, name: newNames[autoIdx] };
            autoIdx += 1;
            return renamed;
          }
          return { ...t, room: newName };
        });
      });

      setRooms((prevRooms) =>
        prevRooms.map((r) => (r.id === id ? { ...r, name: newName, prefix: newPrefix } : r))
      );
    },
    [rooms]
  );

  const deleteRoom = useCallback(
    (id: string) => {
      const room = rooms.find((r) => r.id === id);
      if (room) {
        setTables((prevTables) => prevTables.filter((t) => t.room !== room.name));
      }
      setRooms((prevRooms) => prevRooms.filter((r) => r.id !== id));
    },
    [rooms]
  );

  const previewShrink = useCallback(
    (roomId: string, newCount: number): TableData[] => {
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return [];
      const roomTables = tables.filter((t) => t.room === room.name);
      if (newCount >= roomTables.length) return [];
      return roomTables.slice(newCount);
    },
    [rooms, tables]
  );

  const setRoomTableCount = useCallback(
    (roomId: string, newCount: number, confirmedRemovalIds?: string[]) => {
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return;
      const roomTables = tables.filter((t) => t.room === room.name);
      const count = Math.max(0, newCount);

      if (count >= roomTables.length) {
        // Growing (or unchanged): always safe, append new auto tables.
        const toAdd = count - roomTables.length;
        if (toAdd > 0) {
          const highestAutoIndex = roomTables
            .filter((t) => t.auto && isAutoTableName(t.name, room.prefix))
            .reduce((max, t) => Math.max(max, parseInt(t.name.split('-').pop() || '0', 10)), 0);
          const startIndex = Math.max(highestAutoIndex + 1, roomTables.length + 1);
          const newNames = generateTableNames(room.prefix, toAdd, startIndex);
          setTables((prev) => [
            ...prev,
            ...newNames.map((name) => ({ id: nextId('table'), name, seats: 4, room: room.name, auto: true })),
          ]);
        }
        setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, tableCount: count } : r)));
        return;
      }

      // Shrinking: only apply if the caller confirmed exactly the trailing
      // tables that would be removed (never silently drop data — plan D-Q3).
      const toRemove = roomTables.slice(count);
      const toRemoveIds = new Set(toRemove.map((t) => t.id));
      const confirmedSet = new Set(confirmedRemovalIds || []);
      const matches =
        toRemove.length > 0 && toRemove.every((t) => confirmedSet.has(t.id)) && confirmedSet.size === toRemoveIds.size;
      if (!matches) return;

      setTables((prev) => prev.filter((t) => !toRemoveIds.has(t.id)));
      setRooms((prev) => prev.map((r) => (r.id === roomId ? { ...r, tableCount: count } : r)));
    },
    [rooms, tables]
  );

  const renameTable = useCallback((id: string, name: string) => {
    setTables((prev) => prev.map((t) => (t.id === id ? { ...t, name, auto: false } : t)));
  }, []);

  const updateTableSeats = useCallback((id: string, seats: number) => {
    setTables((prev) => prev.map((t) => (t.id === id ? { ...t, seats } : t)));
  }, []);

  const setSeatsForRoom = useCallback(
    (roomId: string, seats: number) => {
      const room = rooms.find((r) => r.id === roomId);
      if (!room) return;
      setTables((prev) => prev.map((t) => (t.room === room.name ? { ...t, seats } : t)));
    },
    [rooms]
  );

  const deleteTable = useCallback((id: string) => {
    setTables((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return { rooms, tables, addRoom, renameRoom, deleteRoom, previewShrink, setRoomTableCount, renameTable, updateTableSeats, setSeatsForRoom, deleteTable };
}
