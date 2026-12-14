import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { cn } from '@trevo/ui';
import { showToast } from '@trevo/ui';
import { LayoutHeader, TableDetailsPanel, ZoomControls } from '../../components/tables/layout/LayoutParts';
import { TableShape } from '../../components/tables/layout/TableShape';
import { useTableOrders } from '../../components/tables/layout/useTableOrders';
import { arrangeTables, t, updateTableLayout, type PositionedTable, type Table } from '../../components/tables/layout/layoutModel';

export type { Table } from '../../components/tables/layout/layoutModel';

interface Props {
  selectedRoom: string;
  branch?: string;
  tables: Table[];
  onBackToGrid: () => void;
  onRefresh?: () => void; // Add refresh callback
}

const LayoutView: React.FC<Props> = ({ selectedRoom, branch, tables, onBackToGrid, onRefresh }) => {
  const isRTL = document.dir === 'rtl';
  const [isEditMode, setIsEditMode] = useState(false);

  // Local state for optimistic updates
  const [localLayouts, setLocalLayouts] = useState<Record<string, Partial<Table>>>({});
  const [draggedTable, setDraggedTable] = useState<string | null>(null);
  const dragOffset = useRef({ x: 0, y: 0 });
  const dragStartPosition = useRef({ x: 0, y: 0 });
  const [selectedTable, setSelectedTable] = useState<string | null>(null);
  const { tableOrders, isLoadingOrders, ordersLoaded, orderLoadError } = useTableOrders(branch);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0 });
  const [capacityInput, setCapacityInput] = useState<string>('');

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const updateCanvasWidth = () => setCanvasWidth(canvas.clientWidth);
    updateCanvasWidth();

    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', updateCanvasWidth);
      return () => window.removeEventListener('resize', updateCanvasWidth);
    }

    const observer = new ResizeObserver(updateCanvasWidth);
    observer.observe(canvas);
    return () => observer.disconnect();
  }, []);

  // Saved positions are kept; tables without one are placed in the next free spot.
  const tablesWithPosition = useMemo(
    () => arrangeTables({ tables, localLayouts, tableOrders, ordersLoaded, orderLoadError, canvasWidth }),
    [tables, localLayouts, ordersLoaded, orderLoadError, tableOrders, canvasWidth],
  );

  // Sync capacity input when selected table changes
  useEffect(() => {
    if (selectedTable) {
      const table = tablesWithPosition.find(t => t.name === selectedTable);
      setCapacityInput(table?.no_of_seats?.toString() ?? '');
    }
  }, [selectedTable, tablesWithPosition]);

  // Zoom functionality (simple scale)
  const handleZoomIn = () => setZoom(prev => Math.min(prev + 0.1, 3));
  const handleZoomOut = () => setZoom(prev => Math.max(prev - 0.1, 0.3));
  const handleResetZoom = () => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  };

  // Mouse wheel zoom (simple scale)
  const handleWheel = useCallback((e: WheelEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY > 0 ? -0.1 : 0.1;
    setZoom(prev => Math.max(0.3, Math.min(3, prev + delta)));
  }, []);

  // Use ref to attach non-passive listener for proper preventDefault
  useEffect(() => {
    const canvas = canvasRef.current;
    if (canvas) {
      canvas.addEventListener('wheel', handleWheel, { passive: false });
    }
    return () => {
      if (canvas) {
        canvas.removeEventListener('wheel', handleWheel);
      }
    };
  }, [handleWheel]);

  // Pan functionality
  const handleCanvasMouseDown = (e: React.PointerEvent) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    isPanning.current = true;
    panStart.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
  };

  const handleCanvasMouseMove = (e: React.PointerEvent) => {
    if (isPanning.current) {
      setPanOffset({
        x: e.clientX - panStart.current.x,
        y: e.clientY - panStart.current.y
      });
      return;
    }

    // Drag functionality
    if (!draggedTable || !isEditMode || !canvasRef.current) return;

    const canvasRect = canvasRef.current.getBoundingClientRect();

    // Classic drag math
    const newX = (e.clientX - canvasRect.left) / zoom - dragOffset.current.x - panOffset.x / zoom;
    const newY = (e.clientY - canvasRect.top) / zoom - dragOffset.current.y - panOffset.y / zoom;

    // Update local state for immediate feedback
    setLocalLayouts(prev => ({
      ...prev,
      [draggedTable]: {
        ...(prev[draggedTable] || {}),
        layout_x: newX,
        layout_y: newY,
      }
    }));
  };

  const persistTableUpdate = (tableName: string, changes: Partial<Table>) => {
    const table = tablesWithPosition.find(t => t.name === tableName);
    if (!table) return Promise.reject(new Error('Table not found'));

    const payload = {
      layout_x: changes.layout_x ?? table.x,
      layout_y: changes.layout_y ?? table.y,
      table_shape: changes.table_shape ?? table.table_shape,
      no_of_seats: changes.no_of_seats ?? table.no_of_seats,
      minimum_seating: table.minimum_seating
    };
    return updateTableLayout(tableName, payload);
  };

  const handleCanvasMouseUp = () => {
    const tableName = draggedTable;
    const table = tableName ? tablesWithPosition.find(t => t.name === tableName) : undefined;

    if (tableName && table && isEditMode) {
      const startPosition = dragStartPosition.current;
      persistTableUpdate(table.name, {
        layout_x: table.x,
        layout_y: table.y
      }).catch((error: unknown) => {
        console.error('Failed to save table position', error);
        setLocalLayouts((previous) => ({
          ...previous,
          [table.name]: {
            ...(previous[table.name] || {}),
            layout_x: startPosition.x,
            layout_y: startPosition.y,
          },
        }));
        showToast.error('Could not save this table position. Please try again.');
      });
    }

    isPanning.current = false;
    setDraggedTable(null);
    dragOffset.current = { x: 0, y: 0 };
  };

  const handleMouseDown = (e: React.PointerEvent, table: PositionedTable) => {
    e.stopPropagation();

    if (!isEditMode) return;

    const canvasRect = canvasRef.current?.getBoundingClientRect();
    if (!canvasRect) return;

    e.currentTarget.setPointerCapture(e.pointerId);
    dragStartPosition.current = { x: table.x, y: table.y };
    setDraggedTable(table.name);
    dragOffset.current = {
      x: (e.clientX - canvasRect.left) / zoom - table.x - panOffset.x / zoom,
      y: (e.clientY - canvasRect.top) / zoom - table.y - panOffset.y / zoom
    };
  };

  const handleCapacityChange = (capacityStr: string) => {
    if (!selectedTable) return;
    setCapacityInput(capacityStr);
  };

  const handleCapacityBlur = async () => {
    if (!selectedTable) return;
    const capacity = Number(capacityInput);
    const currentTable = tablesWithPosition.find((table) => table.name === selectedTable);
    if (!currentTable) return;

    if (!/^\d+$/.test(capacityInput) || capacity < 1 || capacity > 20) {
      setCapacityInput(String(currentTable.no_of_seats));
      setLocalLayouts((previous) => ({
        ...previous,
        [selectedTable]: { ...(previous[selectedTable] || {}), no_of_seats: currentTable.no_of_seats },
      }));
      showToast.warning('Capacity must be between 1 and 20 seats.');
      return;
    }

    if (capacity === currentTable.no_of_seats) return;

    try {
      await updateTableLayout(selectedTable, { no_of_seats: capacity });
      setLocalLayouts((previous) => ({
        ...previous,
        [selectedTable]: { ...(previous[selectedTable] || {}), no_of_seats: capacity },
      }));
    } catch (error: unknown) {
      console.error('Failed to save table capacity', error);
      setCapacityInput(String(currentTable.no_of_seats));
      setLocalLayouts((previous) => ({
        ...previous,
        [selectedTable]: { ...(previous[selectedTable] || {}), no_of_seats: currentTable.no_of_seats },
      }));
      showToast.error('Could not save the table capacity. Please try again.');
    }
  };

  const handleDropdownShapeChange = async (shape: string) => {
    if (!selectedTable) return;
    const currentTable = tablesWithPosition.find(t => t.name === selectedTable);
    if (!currentTable) return;

    setLocalLayouts(prev => ({
      ...prev,
      [selectedTable]: {
        ...(prev[selectedTable] || {}),
        table_shape: shape
      }
    }));

    try {
      await updateTableLayout(selectedTable, { table_shape: shape });
    } catch (error: unknown) {
      console.error('Failed to save table shape', error);
      setLocalLayouts((previous) => ({
        ...previous,
        [selectedTable]: { ...(previous[selectedTable] || {}), table_shape: currentTable.table_shape },
      }));
      showToast.error('Could not save the table shape. Please try again.');
    }
  };

  const selectedTableData = tablesWithPosition.find(t => t.name === selectedTable);
  const selectedTableOrder = selectedTable ? tableOrders[selectedTable] ?? null : null;
  const occupiedCount = tablesWithPosition.filter((table) => table.occupied).length;
  const selectedTableStatusKnown = Boolean(
    ordersLoaded ||
    selectedTableData?.status?.toLowerCase() === 'occupied' ||
    selectedTableData?.status?.toLowerCase() === 'available',
  );

  return (
    <div className="flex h-full min-h-0 flex-col bg-background">
      <LayoutHeader
        selectedRoom={selectedRoom}
        tableCount={tables.length}
        occupiedCount={occupiedCount}
        isEditMode={isEditMode}
        isLoadingOrders={isLoadingOrders}
        orderLoadError={orderLoadError}
        onBackToGrid={onBackToGrid}
        onToggleEdit={() => {
          if (isEditMode) onRefresh?.();
          setIsEditMode(!isEditMode);
        }}
      />

      <div className="relative min-h-0 flex-1">
        <ZoomControls zoom={zoom} onZoomIn={handleZoomIn} onZoomOut={handleZoomOut} onReset={handleResetZoom} />

        {isEditMode && (
          <div className="pointer-events-none absolute bottom-3 right-3 z-20 hidden rounded-xl border border-border bg-card/95 px-3 py-2 text-caption text-muted-foreground shadow-sm backdrop-blur sm:block">
            {t('tables.drag_tables_hint')} · {t('tables.autosave_hint')}
          </div>
        )}

        <div
          ref={canvasRef}
          className="h-full w-full touch-none select-none overflow-hidden bg-background [cursor:grab] active:[cursor:grabbing]"
          style={{
            backgroundImage: `
              linear-gradient(to right, hsl(var(--border)) 1px, transparent 1px),
              linear-gradient(to bottom, hsl(var(--border)) 1px, transparent 1px)
            `,
            backgroundSize: `${24 * zoom}px ${24 * zoom}px`,
            backgroundPosition: `${panOffset.x}px ${panOffset.y}px`
          }}
          onPointerDown={handleCanvasMouseDown}
          onPointerMove={handleCanvasMouseMove}
          onPointerUp={handleCanvasMouseUp}
          onPointerCancel={handleCanvasMouseUp}
        >
          <div
            style={{
              transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
              transformOrigin: 'top left'
            }}
          >
            {tablesWithPosition.map(table => (
              <TableShape
                key={table.name}
                table={table}
                zoom={zoom}
                isEditMode={isEditMode}
                draggedTable={draggedTable}
                selectedTable={selectedTable}
                onPointerDown={handleMouseDown}
                onClick={(selected) => setSelectedTable(selected.name)}
              />
            ))}
          </div>
        </div>

        {selectedTable && selectedTableData && (
          <TableDetailsPanel
            table={selectedTableData}
            order={selectedTableOrder}
            isEditMode={isEditMode}
            isRTL={isRTL}
            isLoadingOrders={isLoadingOrders}
            orderLoadError={orderLoadError}
            statusKnown={selectedTableStatusKnown}
            capacityInput={capacityInput}
            onCapacityChange={handleCapacityChange}
            onCapacityBlur={handleCapacityBlur}
            onShapeChange={handleDropdownShapeChange}
            onClose={() => setSelectedTable(null)}
          />
        )}
      </div>
    </div>
  );
};

export default LayoutView;
