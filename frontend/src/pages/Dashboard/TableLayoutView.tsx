import React, { useState, useRef, useMemo, useEffect, useCallback } from 'react';
import { ArrowLeft, Pencil as Edit3, Save, Users, Move, X, ZoomIn, ZoomOut, RotateCcw } from 'lucide-react';
import { cn } from '@trevo/ui';
import { formatCurrency, formatInvoiceTime } from '@trevo/core';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { Badge, Button, Input, showToast } from '@trevo/ui';
import { SearchableSelect } from '../../components/common/SearchableSelect';

export interface Table {
  name: string;
  table_name?: string;
  room?: string;
  capacity?: number;
  no_of_seats?: number;
  minimum_seating?: number;
  table_shape?: string;
  status?: string;
  layout_x?: number;
  layout_y?: number;
  occupied?: number;
  latest_invoice_time?: string;
}

interface PositionedTable extends Table {
  x: number;
  y: number;
  table_shape: string;
  no_of_seats: number;
}

interface TableShapeProps {
  table: PositionedTable;
  zoom: number;
  isEditMode: boolean;
  draggedTable: string | null;
  selectedTable: string | null;
  onPointerDown: (event: React.PointerEvent, table: PositionedTable) => void;
  onClick: (table: PositionedTable) => void;
}

const getTableDimensions = (shape?: string, capacity = 4) => {
  const size = Math.max(60, Math.min(250, 60 + capacity * 10));
  const normalizedShape = shape?.toLowerCase() || 'rectangle';

  switch (normalizedShape) {
    case 'circle':
    case 'square':
      return { width: size, height: size };
    case 'rectangle':
    default:
      return { width: size * 1.5, height: size };
  }
};

const getTableStatusColor = (occupied?: number) => {
  if (occupied === undefined) return 'bg-muted border-border text-muted-foreground';
  return occupied
    ? 'bg-amber-50 border-amber-200 text-amber-900 hover:shadow-md'
    : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:shadow-md';
};

const TableShape: React.FC<TableShapeProps> = ({
  table,
  zoom,
  isEditMode,
  draggedTable,
  selectedTable,
  onPointerDown,
  onClick,
}) => {
  const dimensions = getTableDimensions(table.table_shape, table.no_of_seats);
  const baseClasses = cn(
    'absolute z-0 flex items-center justify-center border-2 text-sm font-semibold select-none transition-[transform,box-shadow,border-color,background-color] duration-150 ease-out motion-reduce:transition-none active:scale-100',
    getTableStatusColor(table.occupied),
    isEditMode && 'cursor-grab hover:ring-2 hover:ring-primary/40 active:cursor-grabbing',
    draggedTable === table.name && 'z-20 scale-[1.02] shadow-lg',
    selectedTable === table.name && 'z-10 ring-2 ring-primary ring-offset-2'
  );
  const shapeClasses = {
    circle: 'rounded-full',
    square: 'rounded-lg',
    rectangle: 'rounded-md',
  };
  const roundedClass = shapeClasses[table.table_shape.toLowerCase() as keyof typeof shapeClasses]
    || shapeClasses.rectangle;

  return (
    <Button
      type="button"
      variant="plain"
      size="auto"
      className={cn(baseClasses, roundedClass, 'focus-visible:z-30')}
      style={{
        left: table.x,
        top: table.y,
        width: dimensions.width,
        height: dimensions.height,
        transform: `scale(${zoom})`,
        transformOrigin: 'top left',
      }}
      onPointerDown={(event) => onPointerDown(event, table)}
      onClick={() => onClick(table)}
      aria-label={`${table.table_name || table.name}, ${table.occupied === undefined ? 'status unavailable' : table.occupied ? t('tables.occupied') : t('tables.available')}, ${table.no_of_seats} seats`}
      aria-pressed={selectedTable === table.name}
    >
      <div className="text-center p-1 overflow-hidden pointer-events-none">
        <div className="font-bold truncate px-1">{table.table_name || table.name}</div>
        <div className="text-xs flex items-center justify-center gap-1 opacity-80">
          <Users className="w-3 h-3" />
          <span>{table.no_of_seats} seats</span>
        </div>
      </div>
      {isEditMode && (
        <div className="absolute -top-1 -right-1 rounded-full bg-primary p-1 text-primary-foreground shadow-sm">
          <Move className="h-3 w-3" />
        </div>
      )}
    </Button>
  );
};

const updateTableLayout = async (
  name: string,
  updates: Record<string, string | number | undefined>,
): Promise<void> => {
  await call('frappe.client.set_value', {
    doctype: 'Trevo Table',
    name,
    fieldname: updates
  });
};

interface TableOrderSummary {
  invoice: string;
  amount: number;
  pax: number;
  waiter: string | null;
  billed: boolean;
  since: string;
}

async function getTableOrders(branch?: string): Promise<Record<string, TableOrderSummary>> {
  const response = await call<FrappeResponse<Record<string, TableOrderSummary>>>(
    'trevo.trevo.api.trevo_dashboard.get_table_orders',
    { branch },
  );
  return response.message;
}

const t = (key: string) => {
  const parts = key.split('.');
  const last = parts[parts.length - 1];
  return last.charAt(0).toUpperCase() + last.slice(1).replace(/_/g, ' ');
};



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
  const [tableOrders, setTableOrders] = useState<Record<string, TableOrderSummary>>({});
  const [isLoadingOrders, setIsLoadingOrders] = useState(true);
  const [ordersLoaded, setOrdersLoaded] = useState(false);
  const [orderLoadError, setOrderLoadError] = useState(false);
  const canvasRef = useRef<HTMLDivElement>(null);
  const [canvasWidth, setCanvasWidth] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const isPanning = useRef(false);
  const panStart = useRef({ x: 0, y: 0 });
  const [capacityInput, setCapacityInput] = useState<string>('');

  useEffect(() => {
    let active = true;
    setIsLoadingOrders(true);
    setOrdersLoaded(false);
    setOrderLoadError(false);

    getTableOrders(branch)
      .then((orders) => {
        if (!active) return;
        setTableOrders(orders);
        setOrdersLoaded(true);
      })
      .catch((error: unknown) => {
        if (!active) return;
        console.error('Failed to load open table orders', error);
        setTableOrders({});
        setOrderLoadError(true);
        showToast.error('Could not load table status. Please refresh and try again.');
      })
      .finally(() => {
        if (active) setIsLoadingOrders(false);
      });

    return () => {
      active = false;
    };
  }, [branch]);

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

  // Merge props.tables with saved positions or dynamically auto-arrange unpositioned tables
  const tablesWithPosition = useMemo(() => {
    const availableCanvasWidth = canvasWidth || (typeof window !== 'undefined' ? Math.max(320, window.innerWidth - (window.innerWidth < 640 ? 0 : 320)) : 1200);
    const startMarginX = typeof window !== 'undefined' && window.innerWidth < 640 ? 24 : 60;
    const startMarginY = 60;
    const gapX = 40;
    const gapY = 40;
    const maxRowWidth = Math.max(260, availableCanvasWidth - startMarginX * 2);

    // Track occupied bounding boxes to guarantee 0 overlaps
    const occupiedBoxes: Array<{ x: number; y: number; width: number; height: number }> = [];

    // Pass 1: Collect explicit saved/local positions
    tables.forEach((table) => {
      const local = localLayouts[table.name] || {};
      const shape = local.table_shape ?? table.table_shape ?? 'rectangle';
      const seats = local.no_of_seats ?? table.no_of_seats ?? table.capacity ?? 4;
      const { width, height } = getTableDimensions(shape, seats);

      const hasLocalPos = local.layout_x !== undefined && local.layout_y !== undefined;
      const hasSavedPos =
        table.layout_x !== undefined &&
        table.layout_x !== null &&
        table.layout_x > 0 &&
        table.layout_y !== undefined &&
        table.layout_y !== null &&
        table.layout_y > 0;

      if (hasLocalPos) {
        occupiedBoxes.push({ x: local.layout_x!, y: local.layout_y!, width, height });
      } else if (hasSavedPos) {
        occupiedBoxes.push({ x: table.layout_x!, y: table.layout_y!, width, height });
      }
    });

    const isColliding = (candX: number, candY: number, w: number, h: number) => {
      return occupiedBoxes.some(box =>
        candX < box.x + box.width + 10 &&
        candX + w + 10 > box.x &&
        candY < box.y + box.height + 10 &&
        candY + h + 10 > box.y
      );
    };

    let currentX = startMarginX;
    let currentY = startMarginY;
    let maxRowHeight = 0;

    // Pass 2: Position tables (preserving saved, dynamically placing unpositioned)
    return tables.map((table) => {
      const local = localLayouts[table.name] || {};
      const shape = local.table_shape ?? table.table_shape ?? 'rectangle';
      const seats = local.no_of_seats ?? table.no_of_seats ?? table.capacity ?? 4;
      const { width, height } = getTableDimensions(shape, seats);

      const hasLocalPos = local.layout_x !== undefined && local.layout_y !== undefined;
      const hasSavedPos =
        table.layout_x !== undefined &&
        table.layout_x !== null &&
        table.layout_x > 0 &&
        table.layout_y !== undefined &&
        table.layout_y !== null &&
        table.layout_y > 0;

      let x: number;
      let y: number;

      if (hasLocalPos) {
        x = local.layout_x!;
        y = local.layout_y!;
      } else if (hasSavedPos) {
        x = table.layout_x!;
        y = table.layout_y!;
      } else {
        // Find next open collision-free position in the grid
        while (isColliding(currentX, currentY, width, height) || (currentX + width > maxRowWidth && currentX > startMarginX)) {
          if (currentX + width > maxRowWidth && currentX > startMarginX) {
            currentX = startMarginX;
            currentY = currentY + (maxRowHeight > 0 ? maxRowHeight : 100) + gapY;
            maxRowHeight = 0;
          } else {
            currentX += width + gapX;
          }
        }

        x = currentX;
        y = currentY;

        occupiedBoxes.push({ x, y, width, height });
        currentX += width + gapX;
        maxRowHeight = Math.max(maxRowHeight, height);
      }

      const hasOpenOrder = Boolean(tableOrders[table.name]);
      const statusSaysOccupied = table.status?.toLowerCase() === 'occupied';
      const statusSaysAvailable = table.status?.toLowerCase() === 'available';
      let occupied = table.occupied;
      if (ordersLoaded && !orderLoadError) {
        occupied = hasOpenOrder ? 1 : 0;
      } else if (hasOpenOrder || statusSaysOccupied) {
        occupied = 1;
      } else if (statusSaysAvailable) {
        occupied = 0;
      }

      return {
        ...table,
        occupied,
        latest_invoice_time: tableOrders[table.name]?.since ?? table.latest_invoice_time,
        x,
        y,
        table_shape: shape,
        no_of_seats: seats,
      };
    });
  }, [tables, localLayouts, ordersLoaded, orderLoadError, tableOrders, canvasWidth]);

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
      <header className="flex items-center justify-between gap-2 border-b bg-card px-3 py-2 sm:px-4">
        <div className="flex min-w-0 items-center gap-2">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onBackToGrid}
            aria-label="Back to tables"
          >
            <ArrowLeft className="h-4 w-4" />
          </Button>
          <div className="min-w-0">
            <h2 className="truncate text-heading text-foreground">Floor layout</h2>
            <p className="truncate text-caption text-muted-foreground">
              {selectedRoom} · {tables.length} {tables.length === 1 ? 'table' : 'tables'}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant={isEditMode ? 'default' : 'outline'}
          size="sm"
          onClick={() => {
            if (isEditMode) onRefresh?.();
            setIsEditMode(!isEditMode);
          }}
          className="shrink-0 gap-2"
        >
          {isEditMode ? <Save className="h-4 w-4" /> : <Edit3 className="h-4 w-4" />}
          <span>{isEditMode ? t('tables.finish_editing') : t('tables.edit_layout')}</span>
        </Button>
      </header>

      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b bg-card px-4 py-2 text-caption text-muted-foreground">
        {!isLoadingOrders && !orderLoadError && (
          <>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-emerald-500" aria-hidden="true" />
              {t('tables.available')}
              <span className="font-semibold tabular-nums text-foreground">{tables.length - occupiedCount}</span>
            </span>
            <span className="inline-flex items-center gap-2">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" aria-hidden="true" />
              {t('tables.occupied')}
              <span className="font-semibold tabular-nums text-foreground">{occupiedCount}</span>
            </span>
          </>
        )}
        {isLoadingOrders && <span role="status">Loading table status…</span>}
        {!isLoadingOrders && orderLoadError && <span role="status">Table status could not be loaded.</span>}
        {isEditMode && <span className="hidden sm:inline">Drag tables to arrange the floor.</span>}
      </div>

      <div className="relative min-h-0 flex-1">
        <div className="absolute left-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-border bg-card/95 p-1 shadow-sm backdrop-blur">
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleZoomIn}
            className="border-0 shadow-none"
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn className="h-4 w-4" />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleZoomOut}
            className="border-0 shadow-none"
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut className="h-4 w-4" />
          </Button>
          <span className="min-w-12 text-center text-caption font-medium tabular-nums text-muted-foreground">
            {Math.round(zoom * 100)}%
          </span>
          <Button
            type="button"
            variant="outline"
            size="icon"
            onClick={handleResetZoom}
            className="border-0 shadow-none"
            title="Reset view"
            aria-label="Reset zoom and pan"
          >
            <RotateCcw className="h-4 w-4" />
          </Button>
        </div>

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
          <aside
            aria-label={`${selectedTableData.table_name || selectedTableData.name} details`}
            className={cn(
              'absolute inset-x-0 bottom-0 z-30 max-h-[70%] overflow-y-auto rounded-t-2xl border border-border bg-card p-4 pb-[max(1rem,env(safe-area-inset-bottom))] shadow-xl animate-in fade-in-50 slide-in-from-bottom-2 duration-200 motion-reduce:animate-none md:inset-y-3 md:max-h-none md:w-80 md:rounded-xl',
              isRTL ? 'md:left-3' : 'md:right-3',
            )}
          >
            <div className="mx-auto mb-3 h-1 w-10 rounded-full bg-muted-foreground/30 md:hidden" aria-hidden="true" />
            <div className="mb-4 flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-caption font-medium text-muted-foreground">
                  {isEditMode ? t('tables.edit_settings') : t('tables.table_info')}
                </p>
                <h3 className="mt-1 truncate text-heading text-foreground">
                  {selectedTableData.table_name || selectedTableData.name}
                </h3>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                onClick={() => setSelectedTable(null)}
                aria-label="Close table details"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="space-y-4">
              <div className="flex items-center justify-between gap-3">
                <span className="text-body text-muted-foreground">{t('tables.status')}</span>
                {isLoadingOrders && !selectedTableStatusKnown ? (
                  <Badge variant="outline">Loading</Badge>
                ) : orderLoadError && !selectedTableStatusKnown ? (
                  <Badge variant="outline">Unavailable</Badge>
                ) : (
                  <Badge variant={selectedTableData.occupied ? 'warning' : 'success'}>
                    {selectedTableData.occupied ? t('tables.occupied') : t('tables.available')}
                  </Badge>
                )}
              </div>

              {isEditMode ? (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="selected-table-capacity" className="text-body font-medium text-foreground">
                      {t('tables.capacity')}
                    </label>
                    <Input
                      id="selected-table-capacity"
                      type="number"
                      min="1"
                      max="20"
                      value={capacityInput}
                      onChange={(event) => handleCapacityChange(event.target.value)}
                      onBlur={handleCapacityBlur}
                      onKeyDown={(event) => {
                        if (event.key === 'Enter') event.currentTarget.blur();
                      }}
                      className="w-full"
                      placeholder={t('tables.capacity_placeholder')}
                      aria-describedby="selected-table-capacity-hint"
                    />
                    <p id="selected-table-capacity-hint" className="text-caption text-muted-foreground">
                      {t('tables.capacity_range_hint')}
                    </p>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="table-shape" className="text-body font-medium text-foreground">
                      {t('tables.shape')}
                    </label>
                    <SearchableSelect
                      id="table-shape"
                      value={selectedTableData.table_shape || 'Rectangle'}
                      onChange={(_id, value) => void handleDropdownShapeChange(value)}
                      options={[
                        { value: 'Circle', label: t('tables.circle') || 'Circle' },
                        { value: 'Square', label: t('tables.square') || 'Square' },
                        { value: 'Rectangle', label: t('tables.rectangle') || 'Rectangle' },
                      ]}
                      placeholder={t('tables.shape') || 'Shape'}
                    />
                  </div>

                  <div className="border-t border-border pt-3">
                    <p className="mb-2 text-caption font-medium text-muted-foreground">{t('tables.position')}</p>
                    <div className="grid grid-cols-2 gap-2 text-body tabular-nums">
                      <span>X: {Math.round(selectedTableData.x)} px</span>
                      <span>Y: {Math.round(selectedTableData.y)} px</span>
                    </div>
                  </div>
                </>
              ) : (
                <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/40 p-3">
                  <div>
                    <p className="text-caption text-muted-foreground">{t('tables.capacity')}</p>
                    <p className="mt-1 text-body font-semibold tabular-nums text-foreground">
                      {selectedTableData.no_of_seats} seats
                    </p>
                  </div>
                  <div>
                    <p className="text-caption text-muted-foreground">{t('tables.shape')}</p>
                    <p className="mt-1 text-body font-semibold capitalize text-foreground">
                      {selectedTableData.table_shape}
                    </p>
                  </div>
                </div>
              )}

              {orderLoadError && selectedTableData.occupied && (
                <p className="text-caption text-muted-foreground" role="status">
                  Order details could not be loaded.
                </p>
              )}

              {selectedTableOrder && (
                <div className="space-y-3 border-t border-border pt-4">
                  <h4 className="text-body font-semibold text-foreground">{t('tables.current_bill')}</h4>
                  <div className="space-y-2 rounded-xl border border-border bg-card p-3">
                    <div className="flex justify-between gap-3 text-body">
                      <span className="text-muted-foreground">{t('tables.started_at')}</span>
                      <span className="text-right">{formatInvoiceTime(selectedTableOrder.since)}</span>
                    </div>
                    <div className="flex justify-between gap-3 text-body">
                      <span className="text-muted-foreground">Guests</span>
                      <span className="tabular-nums">{selectedTableOrder.pax}</span>
                    </div>
                    {selectedTableOrder.waiter && (
                      <div className="flex justify-between gap-3 text-body">
                        <span className="text-muted-foreground">Waiter</span>
                        <span className="truncate text-right">{selectedTableOrder.waiter}</span>
                      </div>
                    )}
                    <div className="flex justify-between gap-3 border-t border-border pt-2 text-body">
                      <span className="text-muted-foreground">{t('tables.total_amount')}</span>
                      <span className="font-semibold tabular-nums text-foreground">
                        {formatCurrency(selectedTableOrder.amount)}
                      </span>
                    </div>
                  </div>
                </div>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

export default LayoutView;
