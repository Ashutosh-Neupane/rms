import { AlertTriangle, Clock, WifiOff } from 'lucide-react';
import { Button } from '@ury/ui';
import { useConnectionState } from '../lib/useConnectionState';
import { discard, retry, useOutbox } from '../lib/outbox';

/**
 * Strip under the header: shows when the phone is offline, how many orders are
 * waiting to be sent, and any order the server refused (with a way to fix it).
 */
const OfflineBanner = () => {
  const connection = useConnectionState();
  const outbox = useOutbox();
  const waiting = outbox.filter((e) => e.status === 'waiting');
  const conflicts = outbox.filter((e) => e.status === 'conflict');

  if (connection !== 'offline' && outbox.length === 0) return null;
  return (
    <div role="status">
      {connection === 'offline' && (
        <div className="flex items-center justify-center gap-2 bg-amber-100 px-3 py-1.5 text-sm text-amber-900">
          <WifiOff className="h-4 w-4" />
          You're offline. New orders are saved on this phone and sent when you're back.
        </div>
      )}
      {waiting.length > 0 && (
        <div className="flex items-center justify-center gap-2 bg-amber-50 px-3 py-1.5 text-sm text-amber-900">
          <Clock className="h-4 w-4" />
          {waiting.length === 1 ? '1 order waiting to send' : `${waiting.length} orders waiting to send`}
          <span className="text-amber-800/80">({waiting.map((w) => w.label).join(', ')})</span>
        </div>
      )}
      {conflicts.map((c) => (
        <div key={c.id} className="flex flex-wrap items-center gap-2 bg-red-50 px-3 py-2 text-sm text-red-900">
          <AlertTriangle className="h-4 w-4 shrink-0" />
          <span className="min-w-0 flex-1">
            <strong>{c.label}</strong> was not sent. {c.reason}
          </span>
          <Button size="sm" variant="outline" onClick={() => retry(c.id)}>
            Try again
          </Button>
          <Button size="sm" variant="ghost" onClick={() => discard(c.id)}>
            Discard
          </Button>
        </div>
      ))}
    </div>
  );
};

export default OfflineBanner;
