import { ClipboardCheck, ShoppingCart } from 'lucide-react';
import { Button } from '@trevo/ui';

/** Count and Add purchase, shown once there is something bought to count. */
export const StockHeaderActions: React.FC<{ dayEnd: boolean; onCount: () => void; onBuy: () => void }> = ({ dayEnd, onCount, onBuy }) => (
  <>
    <Button variant="outline" className="gap-1.5" onClick={onCount}><ClipboardCheck className="h-4 w-4" /> {dayEnd ? 'Day-end count' : 'Count'}</Button>
    <Button className="gap-1.5" onClick={onBuy}><ShoppingCart className="h-4 w-4" /> Add purchase</Button>
  </>
);
