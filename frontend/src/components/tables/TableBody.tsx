import { Grid, Plus } from 'lucide-react';
import { Button, EmptyState, SkeletonRows } from '@trevo/ui';
import TableLayoutView from '../../pages/Dashboard/TableLayoutView';
import { TableGrid, TableList, type TrevoTableRecord } from './TableParts';
import type { TableViewMode } from './TableViewControls';

interface Props {
  loading: boolean;
  tables: TrevoTableRecord[];
  viewMode: TableViewMode;
  isMultiBranch: boolean;
  activeBranchId: string;
  onAdd: () => void;
  onEdit: (table: TrevoTableRecord) => void;
  onBackToList: () => void;
  onRefresh: () => void;
}

/** The tables themselves: loading, empty, floor layout, grid or list. */
export const TableBody: React.FC<Props> = ({ loading, tables, viewMode, isMultiBranch, activeBranchId, onAdd, onEdit, onBackToList, onRefresh }) => {
  if (loading) {
    return (
      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
        <SkeletonRows rows={5} />
      </div>
    );
  }
  if (tables.length === 0) {
    return (
      <EmptyState
        icon={<Grid />}
        title="No tables yet"
        text="Add your dining tables so waiters can start taking orders."
        action={
          <Button onClick={onAdd} className="gap-1.5">
            <Plus className="w-4 h-4" />
            <span>Add table</span>
          </Button>
        }
      />
    );
  }
  if (viewMode === 'layout') {
    return (
      <div className="bg-white border border-gray-200 rounded-lg shadow-xs overflow-hidden relative h-[calc(100dvh-16rem)] min-h-[420px] md:h-[600px]">
        <TableLayoutView
          selectedRoom="All"
          branch={activeBranchId === 'all' ? undefined : activeBranchId}
          tables={tables.map((t) => ({ ...t, room: t.restaurant_room }))}
          onBackToGrid={onBackToList}
          onRefresh={onRefresh}
        />
      </div>
    );
  }
  return viewMode === 'grid'
    ? <TableGrid tables={tables} isMultiBranch={isMultiBranch} onEdit={onEdit} />
    : <TableList tables={tables} isMultiBranch={isMultiBranch} onEdit={onEdit} />;
};
