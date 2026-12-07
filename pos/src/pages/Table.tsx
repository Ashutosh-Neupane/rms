import { Fragment, useCallback, useEffect, useMemo, useRef, useState, type MouseEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { AlertTriangle, Layout, Square } from 'lucide-react';
import { SegmentedControl, cn } from '@ury/ui';
import { useKotAlerts } from '../lib/kot-alerts';
import { usePOSStore } from '../store/pos-store';
import { useRootStore } from '../store/root-store';
import {
  getRooms,
  getTables,
  getTableCount,
  getVacantTablesForBranch,
  mergeTablesBatch,
  unmergeTables,
  checkTableReservation,
  createTableReservation,
  updateTableReservation,
  updateTableReservationStatus,
  getActiveReservations,
  getBranchReservationSettings,
  type Room,
  type Table,
  type TableReservation,
  type BranchReservationSettings,
} from '../lib/table-api';
import { getMergeGroupMembers, formatMergedTableLabelFromGroup, getTableRenderGroups, sortTablesByMergeGroups, formatReservationTime, isReservationLockWindowActive } from '../lib/table-utils';
import { Spinner } from '@ury/ui';
import { DINE_IN } from '../data/order-types';
import { captainTransfer, getTableOrder, tableTransfer } from '../lib/order-api';
import { printOrder } from '../lib/print';
import { resolvePrintFormat } from '../lib/invoice-api';
import { call, canCaptainTransfer, isUserRestrictedFromTableOrders } from '@ury/core';
import { showToast } from '@ury/ui';
import { t } from '../i18n';
import LayoutView from '../components/LayoutView';
import TableMergeDialog from '../components/TableMergeDialog';
import TableUnmergeDialog from '../components/TableUnmergeDialog';
import TableTransferDialog from '../components/TableTransferDialog';
import CaptainTransferDialog from '../components/CaptainTransferDialog';
import TableCard, { STATUS_STYLES, minutesSince, type TableOrderSummary, type TableStatus } from '../components/TableCard';
import MergeLinkConnector from '../components/MergeLinkConnector';
import TableReservationDialog, { type ReservationFormData } from '../components/TableReservationDialog';
import TableReservationEditDialog, { type EditReservationFormData } from '../components/TableReservationEditDialog';
import TableReservationCancelDialog from '../components/TableReservationCancelDialog';

const TableView = () => {
  const navigate = useNavigate();
  // /tables?highlight=T1,T2 (from "Needs attention"): jump to and ring those tables.
  const [searchParams] = useSearchParams();
  const highlightParam = searchParams.get('highlight') || '';
  const highlighted = useMemo(() => new Set(highlightParam.split(',').filter(Boolean)), [highlightParam]);
  const { posProfile, setSelectedTable, setSelectedOrderType } = usePOSStore();
  const user = useRootStore((state) => state.user);
  const showCaptainTransfer = canCaptainTransfer(user, posProfile);
  const isRestricted = isUserRestrictedFromTableOrders(user, posProfile);

  const branch = posProfile?.branch ?? null;
  const [rooms, setRooms] = useState<Room[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<string | null>(null);
  const [tables, setTables] = useState<Table[]>([]);
  const [allBranchTables, setAllBranchTables] = useState<Table[]>([]);
  const [tablesCache, setTablesCache] = useState<Record<string, Table[]>>({});
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [loadingTables, setLoadingTables] = useState(false);
  const [roomCounts, setRoomCounts] = useState<Record<string, number>>({});

  const [branchSettings, setBranchSettings] = useState<BranchReservationSettings | null>(null);
  const [activeReservationsList, setActiveReservationsList] = useState<TableReservation[]>([]);

  const [error, setError] = useState<string | null>(null);
  const [printingTable, setPrintingTable] = useState<string | null>(null);
  const [orderSummaries, setOrderSummaries] = useState<Record<string, TableOrderSummary>>({});
  const [now, setNow] = useState(() => Date.now());
  const [statusFilter, setStatusFilter] = useState<'all' | TableStatus>('all');
  const { readyTables } = useKotAlerts();
  const [mergeSourceTable, setMergeSourceTable] = useState<Table | null>(null);
  const [unmergeSourceTable, setUnmergeSourceTable] = useState<Table | null>(null);
  const [transferSourceTable, setTransferSourceTable] = useState<Table | null>(null);
  const [transferInvoiceName, setTransferInvoiceName] = useState<string | null>(null);
  const [transferDestinationTables, setTransferDestinationTables] = useState<Table[]>([]);
  const [transferDestinationsLoading, setTransferDestinationsLoading] = useState(false);
  const [captainTransferContext, setCaptainTransferContext] = useState<{
    table: Table;
    invoiceName: string;
    currentCaptain: string;
  } | null>(null);

  // Reservation dialogs state
  const [reservationTable, setReservationTable] = useState<Table | null>(null);
  const [editReservation, setEditReservation] = useState<TableReservation | null>(null);
  const [cancelReservationTable, setCancelReservationTable] = useState<string | null>(null);
  const [cancelReservationInfo, setCancelReservationInfo] = useState<TableReservation | null>(null);
  const [cancelReservationLoading, setCancelReservationLoading] = useState(false);

  const [isLayoutView, setIsLayoutView] = useState(false);

  const persistRoomCounts = useCallback((counts: Record<string, number>) => {
    if (!branch) return;
    sessionStorage.setItem(`ury_room_counts_${branch}`, JSON.stringify(counts));
  }, [branch]);

  // Load branch reservation settings safely
  useEffect(() => {
    setBranchSettings(null);
    if (!branch) return;
    let isMounted = true;
    getBranchReservationSettings(branch)
      .then((settings) => {
        if (isMounted) setBranchSettings(settings);
      })
      .catch((err) => {
        console.error('Failed to load branch reservation settings', err);
        if (isMounted) setBranchSettings(null);
      });
    return () => {
      isMounted = false;
    };
  }, [branch]);

  // Fetch rooms
  useEffect(() => {
    async function fetchRooms() {
      if (!branch) return;
      setLoadingRooms(true);
      setError(null);

      try {
        const sessionKey = `ury_rooms_${branch}`;
        const cachedRooms = sessionStorage.getItem(sessionKey);

        if (cachedRooms) {
          const parsedRooms = JSON.parse(cachedRooms) as Room[];
          setRooms(parsedRooms);
          setSelectedRoom((prev) => prev ?? (parsedRooms[0]?.name ?? null));
        } else {
          const fetchedRooms = await getRooms(branch);
          setRooms(fetchedRooms);
          setSelectedRoom((prev) => prev ?? (fetchedRooms[0]?.name ?? null));
          sessionStorage.setItem(sessionKey, JSON.stringify(fetchedRooms));
        }
      } catch (e) {
        console.error(e);
        setError('Failed to load rooms');
      } finally {
        setLoadingRooms(false);
      }
    }

    fetchRooms();
  }, [branch]);

  // Fetch room table counts
  useEffect(() => {
    if (!branch || rooms.length === 0) return;
    const cacheKey = `ury_room_counts_${branch}`;
    const cachedCounts = sessionStorage.getItem(cacheKey);
    let shouldFetch = true;

    if (cachedCounts) {
      try {
        const parsedCounts = JSON.parse(cachedCounts) as Record<string, number>;
        setRoomCounts(parsedCounts);
        const hasAllRooms = rooms.every((room) => typeof parsedCounts[room.name] === 'number');
        if (hasAllRooms) {
          shouldFetch = false;
        }
      } catch {
        sessionStorage.removeItem(cacheKey);
      }
    }

    if (!shouldFetch) return;

    async function fetchRoomCounts() {
      try {
        const counts = await Promise.all(
          rooms.map((room) => getTableCount(room.name, room.branch))
        );
        const nextCounts = rooms.reduce((acc, room, index) => {
          acc[room.name] = counts[index];
          return acc;
        }, {} as Record<string, number>);
        setRoomCounts(nextCounts);
        persistRoomCounts(nextCounts);
      } catch (error) {
        console.error('Failed to load room counts', error);
      }
    }

    fetchRoomCounts();
  }, [branch, rooms, persistRoomCounts]);

  const loadTables = useCallback(
    async (roomName: string, options?: { useCache?: boolean }) => {
      if (!roomName) return;
      setError(null);

      const shouldUseCache = options?.useCache !== false;
      if (shouldUseCache && tablesCache[roomName]) {
        setTables(sortTablesByMergeGroups(tablesCache[roomName]));
        setLoadingTables(false);
        if (branch) {
          getActiveReservations(branch)
            .then((res) => setActiveReservationsList(res || []))
            .catch(() => setActiveReservationsList([]));
        }
        return;
      }

      setLoadingTables(true);
      try {
        const fetchedTables = await getTables(roomName);
        const sortedTables = sortTablesByMergeGroups(fetchedTables);
        setTables(sortedTables);
        setTablesCache((prev) => ({ ...prev, [roomName]: sortedTables }));

        if (branch) {
          getActiveReservations(branch)
            .then((res) => setActiveReservationsList(res || []))
            .catch(() => setActiveReservationsList([]));
        }
      } catch (e) {
        console.error('Failed to load tables:', e);
        setError('Failed to load tables');
        setTables([]);
      } finally {
        setLoadingTables(false);
      }
    },
    [branch, tablesCache]
  );

  useEffect(() => {
    if (!selectedRoom) return;
    loadTables(selectedRoom);
  }, [selectedRoom, loadTables]);

  // Keep the floor live: tick the running clocks, refresh tables and open-order totals.
  const selectedRoomRef = useRef(selectedRoom);
  useEffect(() => {
    selectedRoomRef.current = selectedRoom;
  }, [selectedRoom]);
  const refreshSummaries = useCallback(() => {
    if (!branch) return;
    call
      .get('ury.ury.api.ury_dashboard.get_table_orders', { branch })
      .then((res: { message?: Record<string, TableOrderSummary> }) => setOrderSummaries(res?.message ?? {}))
      .catch(() => undefined);
  }, [branch]);
  useEffect(() => {
    refreshSummaries();
    const tick = setInterval(() => setNow(Date.now()), 30000);
    const poll = setInterval(() => {
      const room = selectedRoomRef.current;
      if (room) {
        getTables(room)
          .then((fresh) => {
            const sorted = sortTablesByMergeGroups(fresh);
            setTables(sorted);
            setTablesCache((prev) => ({ ...prev, [room]: sorted }));
          })
          .catch(() => undefined);
      }
      refreshSummaries();
    }, 20000);
    return () => {
      clearInterval(tick);
      clearInterval(poll);
    };
  }, [refreshSummaries]);

  // Fetch all branch tables for edit dialog dropdown
  useEffect(() => {
    if (!branch) return;
    getVacantTablesForBranch(branch)
      .then((tList) => setAllBranchTables(tList))
      .catch(console.error);
  }, [branch]);
  // Derived reservation maps
  const { lockActiveReservationsByTable, upcomingReservationsByTable, allReservationsByTable } = useMemo(() => {
    const lockMap = new Map<string, TableReservation>();
    const upcomingMap = new Map<string, TableReservation>();
    const allMap = new Map<string, TableReservation>();

    for (const res of activeReservationsList) {
      if (!allMap.has(res.reserved_table)) {
        allMap.set(res.reserved_table, res);
      }
      const isLockActive =
        isReservationLockWindowActive(res, branchSettings?.buffer_time) ||
        (res.is_lock_window_active && res.status === 'Confirmed');
      if (isLockActive && res.status === 'Confirmed') {
        lockMap.set(res.reserved_table, res);
      } else {
        if (!upcomingMap.has(res.reserved_table)) {
          upcomingMap.set(res.reserved_table, res);
        }
      }
    }

    return {
      lockActiveReservationsByTable: lockMap,
      upcomingReservationsByTable: upcomingMap,
      allReservationsByTable: allMap,
    };
  }, [activeReservationsList, branchSettings?.buffer_time]);

  // Periodic polling for active reservations so buffer time and status transitions reflect in real-time
  useEffect(() => {
    if (!branch) return;
    let isMounted = true;

    const intervalId = setInterval(async () => {
      if (!isMounted) return;
      try {
        const res = await getActiveReservations(branch);
        if (isMounted && res) {
          setActiveReservationsList(res);
        }
      } catch (_e) {
        // Polling failure ignored
      }
    }, 15000);

    return () => {
      isMounted = false;
      clearInterval(intervalId);
    };
  }, [branch]);

  // Informational notification when a table enters its reservation buffer window
  const notifiedLockReservationsRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (!activeReservationsList || activeReservationsList.length === 0) return;

    for (const res of activeReservationsList) {
      if (res.is_lock_window_active && res.status === 'Confirmed' && res.reserved_table) {
        const key = `${res.name || res.reserved_table}_${res.reserved_at}`;
        if (!notifiedLockReservationsRef.current.has(key)) {
          notifiedLockReservationsRef.current.add(key);
          const timeStr = formatReservationTime(res.reserved_at);
          showToast.warning(
            `Table ${res.reserved_table} is reserved for ${timeStr}. Please choose another table.`
          );
        }
      }
    }
  }, [activeReservationsList]);

  const isReservationEnabled = Boolean(branchSettings && Number(branchSettings.enable_reservation) === 1);

  const handleNavigateToPOS = async (tableName: string) => {
    if (!selectedRoom) return;

    // Check if user is restricted from taking table orders
    if (isUserRestrictedFromTableOrders(user, posProfile)) {
      showToast.error(t('errors.dine_in_restricted') || 'Dine In is not available for your role');
      return;
    }

    // Check if table has an ongoing active order first
    try {
      const orderResponse = await getTableOrder(tableName);
      const existingInvoice = orderResponse?.message;
      if (
        existingInvoice &&
        existingInvoice.name &&
        existingInvoice.docstatus === 0 &&
        existingInvoice.invoice_printed !== 1
      ) {
        // Ongoing order exists - allow opening/continuing without reservation lock check
        setSelectedOrderType(DINE_IN);
        setSelectedTable(tableName, selectedRoom);
        navigate('/pos');
        return;
      }
    } catch {
      // Continue to check reservation if order fetch failed
    }

    // Check if table is under active reservation lock window
    const activeLockRes = lockActiveReservationsByTable.get(tableName);
    const isActiveLockRes =
      activeLockRes &&
      (activeLockRes.is_lock_window_active ||
        isReservationLockWindowActive(activeLockRes, branchSettings?.buffer_time)) &&
      activeLockRes.status === 'Confirmed';

    if (isActiveLockRes) {
      const timeStr = formatReservationTime(activeLockRes.reserved_at);
      showToast.error(`Table ${tableName} is reserved for ${timeStr}. Please choose another table.`);
      return;
    }

    try {
      const reservation = await checkTableReservation(tableName);
      const isResLocked =
        reservation &&
        (reservation.is_lock_window_active ||
          isReservationLockWindowActive(reservation, branchSettings?.buffer_time)) &&
        reservation.status === 'Confirmed';

      if (isResLocked) {
        const timeStr = formatReservationTime(reservation.reserved_at);
        showToast.error(`Table ${tableName} is reserved for ${timeStr}. Please choose another table.`);
        return;
      }

      setSelectedOrderType(DINE_IN);
      setSelectedTable(tableName, selectedRoom);
      navigate('/pos');
    } catch {
      setSelectedOrderType(DINE_IN);
      setSelectedTable(tableName, selectedRoom);
      navigate('/pos');
    }
  };

  const handleReserveConfirm = async (data: ReservationFormData) => {
    if (!reservationTable) return;
    try {
      await createTableReservation({
        table: reservationTable.name,
        customer: data.customer,
        customer_name: data.customer_name,
        customer_phone: data.customer_phone,
        no_of_pax: data.no_of_pax,
        reserved_at: data.reservedAt,
        notes: data.notes,
        branch: branch || undefined,
      });
      showToast.success('Table reserved successfully');
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
      setReservationTable(null);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to reserve table');
      throw error;
    }
  };

  const handleEditReservationOpen = async (tableName: string) => {
    try {
      const existing = allReservationsByTable.get(tableName) || (await checkTableReservation(tableName));
      if (!existing) {
        showToast.error('No reservation found for this table');
        return;
      }
      setEditReservation(existing);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to fetch reservation details');
    }
  };

  const handleEditReservationConfirm = async (data: EditReservationFormData) => {
    try {
      await updateTableReservation({
        reservation_name: data.reservation_name,
        table: data.table,
        customer: data.customer,
        customer_name: data.customer_name,
        customer_phone: data.customer_phone,
        no_of_pax: data.no_of_pax,
        reserved_at: data.reservedAt,
        notes: data.notes,
        branch: branch || undefined,
      });
      showToast.success('Reservation updated successfully');
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
      setEditReservation(null);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to update reservation');
      throw error;
    }
  };

  const handleCancelReservation = async (tableName: string) => {
    try {
      const reservation = allReservationsByTable.get(tableName) || (await checkTableReservation(tableName));
      if (!reservation) {
        showToast.error('This table has no active reservation');
        return;
      }
      setCancelReservationTable(tableName);
      setCancelReservationInfo(reservation);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to fetch reservation details');
    }
  };

  const handleCancelReservationConfirm = async () => {
    if (!cancelReservationTable || !cancelReservationInfo) return;
    setCancelReservationLoading(true);
    try {
      await updateTableReservationStatus(cancelReservationInfo.name, 'Cancelled');
      showToast.success('Reservation cancelled successfully');
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
      setCancelReservationTable(null);
      setCancelReservationInfo(null);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to cancel reservation');
    } finally {
      setCancelReservationLoading(false);
    }
  };


  const handlePreviewTable = (table: Table, event?: MouseEvent<HTMLButtonElement>) => {
    event?.stopPropagation();
    handleNavigateToPOS(table.name);
  };

  const handlePrintTable = async (table: Table, event?: MouseEvent<HTMLButtonElement>) => {
    event?.stopPropagation();

    if (!posProfile) {
      showToast.error('POS profile not loaded yet');
      return;
    }

    setPrintingTable(table.name);
    try {
      const orderResponse = await getTableOrder(table.name);
      const invoiceId = orderResponse.message?.name;

      if (!invoiceId) {
        showToast.error('No active order found for this table');
        return;
      }

      await printOrder({
        orderId: invoiceId,
        posProfile,
        printFormat: resolvePrintFormat(
          orderResponse.message ?? {},
          posProfile.print_format
        ),
      });
      showToast.success('Printed successfully');
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to print order');
    } finally {
      setPrintingTable(null);
    }
  };

  const validateActiveTableOrder = async (tableName: string) => {
    const orderResponse = await getTableOrder(tableName);
    const invoice = orderResponse.message;

    if (!invoice?.name) {
      throw new Error(t('tables.no_active_order'));
    }
    if (invoice.invoice_printed === 1) {
      throw new Error(t('tables.order_already_billed'));
    }

    return invoice;
  };

  const handleOpenTransferTable = async (table: Table) => {
    if (getMergeGroupMembers(table, tables).length > 1) {
      showToast.error(t('tables.transfer_not_for_merged'));
      return;
    }

    if (!branch) {
      showToast.error(t('tables.transfer_failed'));
      return;
    }

    setTransferSourceTable(table);
    setTransferInvoiceName(null);
    setTransferDestinationTables([]);
    setTransferDestinationsLoading(true);

    try {
      const invoice = await validateActiveTableOrder(table.name);
      const destinations = await getVacantTablesForBranch(branch, table.name);
      setTransferDestinationTables(destinations);
      setTransferInvoiceName(invoice.name);
    } catch (error) {
      setTransferSourceTable(null);
      setTransferInvoiceName(null);
      setTransferDestinationTables([]);
      showToast.error(error instanceof Error ? error.message : t('tables.transfer_failed'));
    } finally {
      setTransferDestinationsLoading(false);
    }
  };

  const handleOpenCaptainTransfer = async (table: Table) => {
    try {
      const invoice = await validateActiveTableOrder(table.name);
      if (!invoice.waiter) {
        throw new Error(t('tables.no_active_order'));
      }
      setCaptainTransferContext({
        table,
        invoiceName: invoice.name,
        currentCaptain: invoice.waiter,
      });
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : t('tables.transfer_failed'));
    }
  };

  const handleTableTransferConfirm = async (newTable: string) => {
    if (!transferSourceTable || !transferInvoiceName) return;

    try {
      await tableTransfer(transferSourceTable.name, newTable, transferInvoiceName);
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
      showToast.success(t('tables.transfer_success'));
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : t('tables.transfer_failed'));
      throw error;
    }
  };

  const handleCaptainTransferConfirm = async (newCaptain: string) => {
    if (!captainTransferContext) return;

    const { currentCaptain, invoiceName } = captainTransferContext;

    try {
      await captainTransfer(currentCaptain, newCaptain, invoiceName);
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
      showToast.success(t('tables.captain_transfer_success'));
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : t('tables.transfer_failed'));
      throw error;
    }
  };

  const handleMergeConfirm = async (selectedTableNames: string[]) => {
    if (!mergeSourceTable) return;
    try {
      await mergeTablesBatch(mergeSourceTable.name, selectedTableNames);
      showToast.success('Tables merged successfully');
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
      setMergeSourceTable(null);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to merge tables');
    }
  };

  const handleUnmergeConfirm = async () => {
    if (!unmergeSourceTable) return;
    try {
      await unmergeTables(unmergeSourceTable.name);
      showToast.success('Tables unmerged successfully');
      if (selectedRoom) {
        await loadTables(selectedRoom, { useCache: false });
      }
      setUnmergeSourceTable(null);
    } catch (error) {
      showToast.error(error instanceof Error ? error.message : 'Failed to unmerge tables');
    }
  };

  const mergeAvailableTables = useMemo(() => {
    if (!mergeSourceTable) return [];
    const sourceCluster = new Set(getMergeGroupMembers(mergeSourceTable, tables));
    return tables.filter((table) => {
      if (table.name === mergeSourceTable.name) return false;
      if (sourceCluster.has(table.name)) return false;
      if (table.occupied === 1 && mergeSourceTable.occupied === 1) return false;
      return true;
    });
  }, [mergeSourceTable, tables]);

  // Open the room that holds the first highlighted table.
  useEffect(() => {
    const first = highlightParam.split(',').filter(Boolean)[0];
    if (!first) return;
    let live = true;
    call
      .get('frappe.client.get_value', { doctype: 'URY Table', filters: { name: first }, fieldname: 'restaurant_room' })
      .then((res: { message?: { restaurant_room?: string } }) => {
        const room = res?.message?.restaurant_room;
        if (live && room) setSelectedRoom(room);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, [highlightParam]);

  const tablesToDisplay = useMemo(() => sortTablesByMergeGroups(tables), [tables]);

  const unmergeGroupMembers = useMemo(() => {
    if (!unmergeSourceTable) return [];
    return getMergeGroupMembers(unmergeSourceTable, tablesToDisplay);
  }, [unmergeSourceTable, tablesToDisplay]);

  const tableRenderGroups = useMemo(() => getTableRenderGroups(tablesToDisplay), [tablesToDisplay]);

  const statusOf = (table: Table, isReservedLock: boolean): TableStatus => {
    if (table.occupied === 1) return orderSummaries[table.name]?.billed ? 'billed' : 'occupied';
    return isReservedLock ? 'reserved' : 'free';
  };

  const renderTableCard = (table: Table, className?: string) => {
    const mergeMembers = getMergeGroupMembers(table, tables);
    const mergeGroupLabel =
      mergeMembers.length > 1 ? formatMergedTableLabelFromGroup(mergeMembers) : undefined;
    const canTransferTable = table.occupied === 1 && mergeMembers.length <= 1;

    const isReservedLock = lockActiveReservationsByTable.has(table.name);
    const upcomingRes = upcomingReservationsByTable.get(table.name) || null;
    const activeRes = lockActiveReservationsByTable.get(table.name) || null;
    const order = orderSummaries[table.name] ?? null;
    const mins = table.occupied === 1 ? minutesSince(order?.since ?? table.latest_invoice_time, now) : null;

    return (
      <TableCard
        key={table.name}
        table={table}
        status={statusOf(table, isReservedLock)}
        order={order}
        now={now}
        ready={table.name in readyTables}
        longRunning={mins !== null && mins >= 60}
        highlighted={highlighted.has(table.name)}
        isReserved={isReservedLock}
        upcomingReservation={upcomingRes}
        activeReservation={activeRes}
        reservationEnabled={isReservationEnabled}
        mergeGroupLabel={mergeGroupLabel}
        className={className}
        onMerge={() => setMergeSourceTable(table)}
        onUnmerge={() => setUnmergeSourceTable(table)}
        onTransferTable={canTransferTable ? () => void handleOpenTransferTable(table) : undefined}
        onTransferCaptain={() => void handleOpenCaptainTransfer(table)}
        showCaptainTransfer={showCaptainTransfer}
        onReserve={isReservationEnabled ? () => setReservationTable(table) : undefined}
        onNavigate={() => handleNavigateToPOS(table.name)}
        onPreview={(event) => handlePreviewTable(table, event)}
        onPrint={(event) => handlePrintTable(table, event)}
        isPrinting={printingTable === table.name}
        isRestricted={isRestricted}
      />
    );
  };

  const counts = useMemo(() => {
    const c: Record<'all' | TableStatus, number> = { all: tables.length, free: 0, occupied: 0, billed: 0, reserved: 0 };
    for (const tb of tables) {
      const st: TableStatus =
        tb.occupied === 1 ? (orderSummaries[tb.name]?.billed ? 'billed' : 'occupied') : lockActiveReservationsByTable.has(tb.name) ? 'reserved' : 'free';
      c[st] += 1;
    }
    return c;
  }, [tables, orderSummaries, lockActiveReservationsByTable]);

  const matchesFilter = (tb: Table): boolean => {
    if (statusFilter === 'all') return true;
    const st: TableStatus =
      tb.occupied === 1 ? (orderSummaries[tb.name]?.billed ? 'billed' : 'occupied') : lockActiveReservationsByTable.has(tb.name) ? 'reserved' : 'free';
    return statusFilter === 'occupied' ? st === 'occupied' : st === statusFilter;
  };
  const visibleGroups = tableRenderGroups.filter((g) => g.some(matchesFilter));

  const hasRooms = rooms.length > 0;
  const showGridSkeleton = loadingTables || !selectedRoom;

  const handleRoomChange = (roomName: string) => {
    if (roomName === selectedRoom) {
      loadTables(roomName, { useCache: false });
      return;
    }

    setSelectedRoom(roomName);

    if (tablesCache[roomName]) {
      setTables(sortTablesByMergeGroups(tablesCache[roomName]));
      setLoadingTables(false);
    } else {
      setLoadingTables(true);
      setTables([]);
    }
  };

  const handleLayoutView = () => {
    if (selectedRoom) {
      loadTables(selectedRoom, { useCache: false });
    }
    setIsLayoutView(true);
  };

  if (isLayoutView && selectedRoom) {
    return (
      <LayoutView
        selectedRoom={selectedRoom}
        tables={tablesToDisplay}
        onBackToGrid={() => setIsLayoutView(false)}
        onRefresh={() => loadTables(selectedRoom, { useCache: false })}
      />
    );
  }

  return (
    <div className="flex flex-col h-full">
      {/* Header: room tabs (only when several), status filter, legend */}
      <div className="border-b border-gray-200 bg-white px-4 py-3">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          {loadingRooms && <Spinner message="Loading rooms..." />}
          {!loadingRooms && !hasRooms && (
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <AlertTriangle className="h-4 w-4" />
              No rooms found for this branch
            </div>
          )}
          {rooms.length > 1 && (
            <div className="-mx-1 flex max-w-full gap-1.5 overflow-x-auto px-1" role="tablist" aria-label="Rooms">
              {rooms.map((room) => (
                <button
                  key={room.name}
                  type="button"
                  role="tab"
                  aria-selected={selectedRoom === room.name}
                  onClick={() => handleRoomChange(room.name)}
                  className={cn(
                    'flex h-11 shrink-0 cursor-pointer items-center gap-2 rounded-full border px-4 md:h-9 [@media(pointer:coarse)]:h-11 text-sm font-medium transition-colors duration-150',
                    selectedRoom === room.name
                      ? 'border-primary bg-primary text-white'
                      : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50',
                  )}
                >
                  {room.name}
                  {typeof roomCounts[room.name] === 'number' && (
                    <span className={cn('rounded-full px-1.5 text-xs', selectedRoom === room.name ? 'bg-white/20' : 'bg-gray-100')}>
                      {roomCounts[room.name]}
                    </span>
                  )}
                </button>
              ))}
            </div>
          )}
          <div className="ms-auto flex items-center gap-2">
            <SegmentedControl
              size="sm"
              aria-label="Filter tables by status"
              value={statusFilter}
              onValueChange={setStatusFilter}
              options={[
                { value: 'all', label: `All ${counts.all}` },
                { value: 'free', label: `Free ${counts.free}` },
                { value: 'occupied', label: `Occupied ${counts.occupied}` },
                { value: 'billed', label: `Billing ${counts.billed}` },
              ]}
            />
            <button
              type="button"
              onClick={handleLayoutView}
              className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border border-gray-200 bg-white px-3 md:h-9 [@media(pointer:coarse)]:h-11 text-sm font-medium text-gray-700 transition-colors duration-150 hover:bg-gray-50"
            >
              <Layout className="h-4 w-4" />
              <span className="hidden sm:inline">{t('tables.layout_view')}</span>
            </button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-caption text-gray-500">
          {(['free', 'occupied', 'billed'] as TableStatus[]).map((k) => (
            <span key={k} className="flex items-center gap-1.5">
              <span className={cn('h-2 w-2 rounded-full', STATUS_STYLES[k].dot)} />
              {STATUS_STYLES[k].label}
            </span>
          ))}
          {isReservationEnabled && (
            <span className="flex items-center gap-1.5">
              <span className={cn('h-2 w-2 rounded-full', STATUS_STYLES.reserved.dot)} />
              Reserved
            </span>
          )}
          <span className="flex items-center gap-1.5">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-500" />
            Food ready
          </span>
        </div>
      </div>

      {/* Main Grid View */}
      <div className="flex-1 overflow-auto bg-zinc-50 p-4 sm:p-6">
        <div className="w-full">
          {error && !loadingTables ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-red-500">
              <AlertTriangle className="w-10 h-10" />
              <p>{error}</p>
            </div>
          ) : showGridSkeleton ? (
            <Spinner message={t('common.loading_tables')} />
          ) : tablesToDisplay.length === 0 ? (
            <div className="h-full flex flex-col items-center justify-center gap-3 text-gray-500">
              <Square className="w-10 h-10" />
              <p>{t('tables.no_tables_found')}</p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 pb-24 sm:gap-4 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 2xl:grid-cols-6">
              {visibleGroups.length === 0 && (
                <p className="col-span-full py-16 text-center text-sm text-gray-500">No tables match this filter.</p>
              )}
              {visibleGroups.map((group) =>
                group.length === 1 ? (
                  renderTableCard(group[0])
                ) : (
                  <div
                    key={group.map((t) => t.name).join('-')}
                    className="col-span-full flex flex-wrap items-stretch gap-y-2 rounded-xl border border-blue-200/70 bg-blue-50/40 p-2"
                  >
                    {group.map((table, index) => (
                      <Fragment key={table.name}>
                        {renderTableCard(
                          table,
                          'min-w-[9.5rem] flex-1 basis-[calc(50%-1.5rem)] sm:basis-[calc(33.333%-1.5rem)] md:min-w-[10rem] md:max-w-[14rem]'
                        )}
                        {index < group.length - 1 && (
                          <MergeLinkConnector
                            leftTable={table.name}
                            rightTable={group[index + 1].name}
                          />
                        )}
                      </Fragment>
                    ))}
                  </div>
                )
              )}
            </div>
          )}
        </div>
      </div>

      {/* Dialogs */}
      <TableMergeDialog
        open={mergeSourceTable !== null}
        onOpenChange={(open) => {
          if (!open) setMergeSourceTable(null);
        }}
        sourceTable={mergeSourceTable}
        availableTables={mergeAvailableTables}
        onConfirm={handleMergeConfirm}
      />

      <TableUnmergeDialog
        open={unmergeSourceTable !== null}
        onOpenChange={(open) => {
          if (!open) setUnmergeSourceTable(null);
        }}
        sourceTable={unmergeSourceTable}
        groupMembers={unmergeGroupMembers}
        onConfirm={handleUnmergeConfirm}
      />

      <TableTransferDialog
        open={transferSourceTable !== null}
        onOpenChange={(open) => {
          if (!open) {
            setTransferSourceTable(null);
            setTransferInvoiceName(null);
            setTransferDestinationTables([]);
          }
        }}
        sourceTable={transferSourceTable}
        destinationTables={transferDestinationTables}
        loading={transferDestinationsLoading}
        onConfirm={handleTableTransferConfirm}
      />

      <CaptainTransferDialog
        open={captainTransferContext !== null}
        onOpenChange={(open) => {
          if (!open) setCaptainTransferContext(null);
        }}
        currentCaptain={captainTransferContext?.currentCaptain ?? ''}
        onConfirm={handleCaptainTransferConfirm}
      />

      <TableReservationDialog
        open={reservationTable !== null}
        table={reservationTable}
        onOpenChange={(open) => {
          if (!open) setReservationTable(null);
        }}
        onConfirm={handleReserveConfirm}
      />

    </div>
  );
};

export default TableView;
