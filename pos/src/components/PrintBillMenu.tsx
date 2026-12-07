import type { ReactNode } from 'react';
import { CreditCard, FileText, Receipt } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@ury/ui';
import type { PrintKind } from '../lib/print';
import { t } from '../i18n';

interface PrintBillMenuProps {
  /** The button that opens the menu. */
  children: ReactNode;
  onPrint: (kind: PrintKind) => void;
  disabled?: boolean;
  /** Optional extra entry that opens the order for payment. */
  onOpenPayment?: () => void;
}

/** "Print bill" / "Print estimate" choice shared by the order sheet and the order panel. */
export function PrintBillMenu({ children, onPrint, disabled = false, onOpenPayment }: PrintBillMenuProps) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild disabled={disabled}>
        {children}
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" side="top" className="min-w-44">
        <DropdownMenuItem onSelect={() => onPrint('bill')}>
          <Receipt className="h-4 w-4" />
          {t('order.print_bill')}
        </DropdownMenuItem>
        <DropdownMenuItem onSelect={() => onPrint('estimate')}>
          <FileText className="h-4 w-4" />
          {t('order.print_estimate')}
        </DropdownMenuItem>
        {onOpenPayment && (
          <DropdownMenuItem onSelect={onOpenPayment}>
            <CreditCard className="h-4 w-4" />
            {t('order.payment')}
          </DropdownMenuItem>
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
