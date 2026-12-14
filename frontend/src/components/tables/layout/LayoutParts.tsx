import React from 'react';
import { ArrowLeft, Pencil as Edit3, RotateCcw, Save, X, ZoomIn, ZoomOut } from 'lucide-react';
import { Badge, Button, Input, cn } from '@trevo/ui';
import { formatCurrency, formatInvoiceTime } from '@trevo/core';
import { SearchableSelect } from '../../common/SearchableSelect';
import { TableShape } from './TableShape';
import { t, type PositionedTable, type TableOrderSummary } from './layoutModel';

interface HeaderProps {
  selectedRoom: string;
  tableCount: number;
  occupiedCount: number;
  isEditMode: boolean;
  isLoadingOrders: boolean;
  orderLoadError: boolean;
  onBackToGrid: () => void;
  onToggleEdit: () => void;
}

/** Title, edit button and the available / occupied counts. */
export const LayoutHeader: React.FC<HeaderProps> = ({ selectedRoom, tableCount, occupiedCount, isEditMode, isLoadingOrders, orderLoadError, onBackToGrid, onToggleEdit }) => {
  const tables = { length: tableCount };
  return (
    <>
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
          onClick={onToggleEdit}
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
    </>
  );
};

export const ZoomControls: React.FC<{ zoom: number; onZoomIn: () => void; onZoomOut: () => void; onReset: () => void }> = ({ zoom, onZoomIn, onZoomOut, onReset }) => (
  <div className="absolute left-3 top-3 z-20 flex items-center gap-1 rounded-xl border border-border bg-card/95 p-1 shadow-sm backdrop-blur">
    <Button
      type="button"
      variant="outline"
      size="icon"
      onClick={onZoomIn}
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
      onClick={onZoomOut}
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
      onClick={onReset}
      className="border-0 shadow-none"
      title="Reset view"
      aria-label="Reset zoom and pan"
    >
      <RotateCcw className="h-4 w-4" />
    </Button>
  </div>
);

interface PanelProps {
  table: PositionedTable;
  order: TableOrderSummary | null;
  isEditMode: boolean;
  isRTL: boolean;
  isLoadingOrders: boolean;
  orderLoadError: boolean;
  statusKnown: boolean;
  capacityInput: string;
  onCapacityChange: (value: string) => void;
  onCapacityBlur: () => void;
  onShapeChange: (shape: string) => Promise<void> | void;
  onClose: () => void;
}

const TableStatus: React.FC<{ table: PositionedTable; isLoadingOrders: boolean; orderLoadError: boolean; statusKnown: boolean }> = ({ table, isLoadingOrders, orderLoadError, statusKnown }) => {
  let badge: React.ReactNode;
  if (!statusKnown && isLoadingOrders) badge = <Badge variant="outline">Loading</Badge>;
  else if (!statusKnown && orderLoadError) badge = <Badge variant="outline">Unavailable</Badge>;
  else badge = <Badge variant={table.occupied ? 'warning' : 'success'}>{table.occupied ? t('tables.occupied') : t('tables.available')}</Badge>;
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-body text-muted-foreground">{t('tables.status')}</span>
      {badge}
    </div>
  );
};

const SHAPE_OPTIONS = [
  { value: 'Circle', label: t('tables.circle') || 'Circle' },
  { value: 'Square', label: t('tables.square') || 'Square' },
  { value: 'Rectangle', label: t('tables.rectangle') || 'Rectangle' },
];

/** Seats, shape and position, editable. */
const TableEditFields: React.FC<Pick<PanelProps, 'table' | 'capacityInput' | 'onCapacityChange' | 'onCapacityBlur' | 'onShapeChange'>> = ({ table, capacityInput, onCapacityChange, onCapacityBlur, onShapeChange }) => (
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
        onChange={(event) => onCapacityChange(event.target.value)}
        onBlur={onCapacityBlur}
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
        value={table.table_shape || 'Rectangle'}
        onChange={(_id, value) => void onShapeChange(value)}
        options={SHAPE_OPTIONS}
        placeholder={t('tables.shape') || 'Shape'}
      />
    </div>

    <div className="border-t border-border pt-3">
      <p className="mb-2 text-caption font-medium text-muted-foreground">{t('tables.position')}</p>
      <div className="grid grid-cols-2 gap-2 text-body tabular-nums">
        <span>X: {Math.round(table.x)} px</span>
        <span>Y: {Math.round(table.y)} px</span>
      </div>
    </div>
  </>
);

const TableFacts: React.FC<{ table: PositionedTable }> = ({ table }) => (
  <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-muted/40 p-3">
    <div>
      <p className="text-caption text-muted-foreground">{t('tables.capacity')}</p>
      <p className="mt-1 text-body font-semibold tabular-nums text-foreground">{table.no_of_seats} seats</p>
    </div>
    <div>
      <p className="text-caption text-muted-foreground">{t('tables.shape')}</p>
      <p className="mt-1 text-body font-semibold capitalize text-foreground">{table.table_shape}</p>
    </div>
  </div>
);

const BillLine: React.FC<{ label: string; children: React.ReactNode; valueClass?: string; divider?: boolean }> = ({ label, children, valueClass, divider }) => (
  <div className={cn('flex justify-between gap-3 text-body', divider && 'border-t border-border pt-2')}>
    <span className="text-muted-foreground">{label}</span>
    <span className={valueClass}>{children}</span>
  </div>
);

const CurrentBill: React.FC<{ order: TableOrderSummary }> = ({ order }) => (
  <div className="space-y-3 border-t border-border pt-4">
    <h4 className="text-body font-semibold text-foreground">{t('tables.current_bill')}</h4>
    <div className="space-y-2 rounded-xl border border-border bg-card p-3">
      <BillLine label={t('tables.started_at')} valueClass="text-right">{formatInvoiceTime(order.since)}</BillLine>
      <BillLine label="Guests" valueClass="tabular-nums">{order.pax}</BillLine>
      {order.waiter && <BillLine label="Waiter" valueClass="truncate text-right">{order.waiter}</BillLine>}
      <BillLine label={t('tables.total_amount')} valueClass="font-semibold tabular-nums text-foreground" divider>
        {formatCurrency(order.amount)}
      </BillLine>
    </div>
  </div>
);

/** Details of the tapped table; in edit mode its seats and shape can be changed. */
export const TableDetailsPanel: React.FC<PanelProps> = ({ table, order, isEditMode, isRTL, isLoadingOrders, orderLoadError, statusKnown, capacityInput, onCapacityChange, onCapacityBlur, onShapeChange, onClose }) => (
  <aside
    aria-label={`${table.table_name || table.name} details`}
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
        <h3 className="mt-1 truncate text-heading text-foreground">{table.table_name || table.name}</h3>
      </div>
      <Button type="button" variant="ghost" size="icon" onClick={() => onClose()} aria-label="Close table details">
        <X className="h-4 w-4" />
      </Button>
    </div>

    <div className="space-y-4">
      <TableStatus table={table} isLoadingOrders={isLoadingOrders} orderLoadError={orderLoadError} statusKnown={statusKnown} />
      {isEditMode
        ? <TableEditFields table={table} capacityInput={capacityInput} onCapacityChange={onCapacityChange} onCapacityBlur={onCapacityBlur} onShapeChange={onShapeChange} />
        : <TableFacts table={table} />}
      {orderLoadError && table.occupied && (
        <p className="text-caption text-muted-foreground" role="status">Order details could not be loaded.</p>
      )}
      {order && <CurrentBill order={order} />}
    </div>
  </aside>
);

interface CanvasProps {
  canvasRef: React.RefObject<HTMLDivElement | null>;
  zoom: number;
  panOffset: { x: number; y: number };
  tables: PositionedTable[];
  isEditMode: boolean;
  draggedTable: string | null;
  selectedTable: string | null;
  onCanvasPointerDown: (event: React.PointerEvent) => void;
  onCanvasPointerMove: (event: React.PointerEvent) => void;
  onCanvasPointerUp: () => void;
  onTablePointerDown: (event: React.PointerEvent, table: PositionedTable) => void;
  onSelectTable: (name: string) => void;
}

/** The pannable, zoomable grid with every table drawn on it. */
export const LayoutCanvas: React.FC<CanvasProps> = ({ canvasRef, zoom, panOffset, tables, isEditMode, draggedTable, selectedTable, onCanvasPointerDown, onCanvasPointerMove, onCanvasPointerUp, onTablePointerDown, onSelectTable }) => (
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
      onPointerDown={onCanvasPointerDown}
      onPointerMove={onCanvasPointerMove}
      onPointerUp={onCanvasPointerUp}
      onPointerCancel={onCanvasPointerUp}
    >
      <div
        style={{
          transform: `translate(${panOffset.x}px, ${panOffset.y}px)`,
          transformOrigin: 'top left'
        }}
      >
        {tables.map(table => (
          <TableShape
            key={table.name}
            table={table}
            zoom={zoom}
            isEditMode={isEditMode}
            draggedTable={draggedTable}
            selectedTable={selectedTable}
            onPointerDown={onTablePointerDown}
            onClick={(selected) => onSelectTable(selected.name)}
          />
        ))}
      </div>
    </div>
);
