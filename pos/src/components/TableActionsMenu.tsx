import { ArrowRightLeft, Calendar, Link2, MoreVertical, Unlink, UserRound } from 'lucide-react';
import {
  Button,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@ury/ui';
import { t } from '../i18n';
import { isMergedTable } from '../lib/table-utils';
import type { Table } from '../lib/table-api';

interface TableActionsMenuProps {
  table: Table;
  reservationEnabled?: boolean;
  onMerge?: () => void;
  onUnmerge?: () => void;
  onTransferTable?: () => void;
  onTransferCaptain?: () => void;
  showCaptainTransfer?: boolean;
  onReserve?: () => void;
}

/** Overflow menu on a table tile: merge, move, hand over, reserve. */
const TableActionsMenu = ({
  table,
  reservationEnabled = true,
  onMerge,
  onUnmerge,
  onTransferTable,
  onTransferCaptain,
  showCaptainTransfer = false,
  onReserve,
}: TableActionsMenuProps) => {
  const isAvailable = table.occupied === 0;
  const canUnmerge = isMergedTable(table) && isAvailable;
  const canReserve = reservationEnabled && !!onReserve && isAvailable;
  const canMove = !!onTransferTable;
  const canHandOver = showCaptainTransfer && !!onTransferCaptain;

  if (!onMerge && !canReserve && !canMove && !canHandOver && !canUnmerge) return null;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="-me-1.5 h-11 w-11 shrink-0 cursor-pointer text-gray-500 hover:text-gray-900 md:me-0 md:h-8 md:w-8"
          aria-label={t('tables.table_actions')}
          onClick={(e) => e.stopPropagation()}
        >
          <MoreVertical className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-52" onClick={(e) => e.stopPropagation()}>
        {canReserve && (
          <DropdownMenuItem onSelect={() => onReserve?.()}>
            <Calendar /> Reserve table
          </DropdownMenuItem>
        )}
        {onMerge && (
          <DropdownMenuItem onSelect={() => onMerge()}>
            <Link2 /> {t('tables.merge_tables')}
          </DropdownMenuItem>
        )}
        {canMove && (
          <DropdownMenuItem onSelect={() => onTransferTable?.()}>
            <ArrowRightLeft /> {t('tables.transfer_table')}
          </DropdownMenuItem>
        )}
        {canHandOver && (
          <DropdownMenuItem onSelect={() => onTransferCaptain?.()}>
            <UserRound /> {t('tables.transfer_captain')}
          </DropdownMenuItem>
        )}
        {canUnmerge && (
          <>
            <DropdownMenuSeparator />
            <DropdownMenuItem destructive onSelect={() => onUnmerge?.()}>
              <Unlink /> {t('tables.unmerge_tables')}
            </DropdownMenuItem>
          </>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
};

export default TableActionsMenu;
