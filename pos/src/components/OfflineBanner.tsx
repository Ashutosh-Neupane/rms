import { WifiOff } from 'lucide-react';
import { useConnectionState } from '../lib/useConnectionState';

/** Thin app-wide banner while the device is offline; carts stay in memory and sends are blocked. */
const OfflineBanner = () => {
  const connection = useConnectionState();
  if (connection !== 'offline') return null;
  return (
    <div role="status" className="flex items-center justify-center gap-2 bg-amber-100 px-3 py-1.5 text-sm text-amber-900">
      <WifiOff className="h-4 w-4" />
      You're offline. Your cart is kept; sending resumes when you're back online.
    </div>
  );
};

export default OfflineBanner;
