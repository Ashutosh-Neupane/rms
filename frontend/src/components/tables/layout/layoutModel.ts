import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';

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

export interface PositionedTable extends Table {
  x: number;
  y: number;
  table_shape: string;
  no_of_seats: number;
}


export const getTableDimensions = (shape?: string, capacity = 4) => {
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


export const updateTableLayout = async (
  name: string,
  updates: Record<string, string | number | undefined>,
): Promise<void> => {
  await call('frappe.client.set_value', {
    doctype: 'Trevo Table',
    name,
    fieldname: updates
  });
};

export interface TableOrderSummary {
  invoice: string;
  amount: number;
  pax: number;
  waiter: string | null;
  billed: boolean;
  since: string;
}

export async function getTableOrders(branch?: string): Promise<Record<string, TableOrderSummary>> {
  // The server method only accepts GET.
  const response = await call.get<FrappeResponse<Record<string, TableOrderSummary>>>(
    'trevo.trevo.api.trevo_dashboard.get_table_orders',
    { branch },
  );
  return response.message;
}

export const t = (key: string) => {
  const parts = key.split('.');
  const last = parts[parts.length - 1];
  return last.charAt(0).toUpperCase() + last.slice(1).replace(/_/g, ' ');
};




export interface ArrangeInput {
  tables: Table[];
  localLayouts: Record<string, Partial<Table>>;
  tableOrders: Record<string, TableOrderSummary>;
  ordersLoaded: boolean;
  orderLoadError: boolean;
  canvasWidth: number;
}

/** Saved or dragged positions are kept; tables without one are placed in the next free spot. */
export function arrangeTables({ tables, localLayouts, tableOrders, ordersLoaded, orderLoadError, canvasWidth }: ArrangeInput): PositionedTable[] {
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
}
