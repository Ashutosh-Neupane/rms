import React from 'react';
import { Move, Users } from 'lucide-react';
import { Button, cn } from '@trevo/ui';
import { getTableDimensions, t, type PositionedTable } from './layoutModel';

interface TableShapeProps {
  table: PositionedTable;
  zoom: number;
  isEditMode: boolean;
  draggedTable: string | null;
  selectedTable: string | null;
  onPointerDown: (event: React.PointerEvent, table: PositionedTable) => void;
  onClick: (table: PositionedTable) => void;
}

const getTableStatusColor = (occupied?: number) => {
  if (occupied === undefined) return 'bg-muted border-border text-muted-foreground';
  return occupied
    ? 'bg-amber-50 border-amber-200 text-amber-900 hover:shadow-md'
    : 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:shadow-md';
};

export const TableShape: React.FC<TableShapeProps> = ({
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

