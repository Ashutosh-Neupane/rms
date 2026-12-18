import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, Check } from 'lucide-react';
import { Button, cn } from '@trevo/ui';
import {
  clearAlerts,
  clearReadyTable,
  markAllAlertsRead,
  useKotAlerts,
  useUnreadAlertCount,
} from '../lib/kot-alerts';
import { markDelivered, useWaitingDelivery } from '../lib/kot-delivery';

const ago = (ts: number): string => {
  const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
};

/** Header bell: kitchen-ready alerts (last 30), fed by the KOT-ready listener. */
const NotificationsBell = () => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { alerts } = useKotAlerts();
  const unread = useUnreadAlertCount();
  const waitingKots = useWaitingDelivery();
  const badge = waitingKots.length || unread;

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!open || unread === 0) return;
    const timer = window.setTimeout(markAllAlertsRead, 1500);
    return () => window.clearTimeout(timer);
  }, [open, unread]);

  return (
    <div className="relative" ref={ref}>
      <Button
        variant="ghost"
        size="icon"
        aria-label={badge > 0 ? `Notifications, ${badge} waiting` : 'Notifications'}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="relative text-gray-600 hover:text-gray-900"
      >
        {badge > 0 ? <BellRing className="h-5 w-5" aria-hidden="true" /> : <Bell className="h-5 w-5" aria-hidden="true" />}
        {badge > 0 && (
          <span
            key={badge}
            aria-hidden="true"
            className="animate-pop absolute end-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-emerald-600 px-1 text-[10px] font-semibold tabular-nums text-white ring-2 ring-white"
          >
            {badge}
          </span>
        )}
      </Button>

      {open && (
        <div className="animate-dialog-in fixed inset-x-3 top-16 z-50 max-h-[70vh] origin-top overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl lg:absolute lg:inset-x-auto lg:end-0 lg:top-full lg:mt-2 lg:w-96 lg:origin-top-right">
          <div className="flex min-h-12 items-center justify-between border-b border-gray-200 px-4 py-2">
            <h2 className="text-sm font-semibold text-gray-900">Kitchen alerts</h2>
            {alerts.length > 0 && (
              <Button variant="ghost" size="sm" onClick={clearAlerts}>
                Clear all
              </Button>
            )}
          </div>
          <div className="max-h-[60vh] overflow-y-auto overscroll-contain p-2">
            {waitingKots.length > 0 && (
              <div className="mb-3">
                <p className="px-1 pb-1 text-xs font-semibold text-gray-600">Ready, waiting to be served</p>
                <ul className="space-y-2">
                  {waitingKots.map((k, i) => (
                    <li key={k.kot} className="animate-rise flex items-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 p-3" style={{ '--i': i } as CSSProperties}>
                      <span className="min-w-0 flex-1">
                        <span className="block font-semibold text-gray-900">{k.table ? `Table ${k.table}` : 'Takeaway'}</span>
                        <span className="block truncate text-sm text-gray-700">
                          {k.items.map((i) => `${i.qty} x ${i.item_name}`).join(', ')}
                        </span>
                      </span>
                      <Button size="sm" onClick={() => void markDelivered(k.kot)}>
                        <Check className="me-1 h-4 w-4" /> Served
                      </Button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {alerts.length === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-gray-500">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400" aria-hidden="true">
                  <BellRing className="h-6 w-6" />
                </span>
                <p className="px-6 text-sm">No alerts. You will be told here when the kitchen marks an order ready.</p>
              </div>
            ) : (
              <ul className="space-y-2">
                {alerts.map((a, i) => {
                  const p = a.payload;
                  return (
                    <li key={a.id} className="animate-rise" style={{ '--i': i } as CSSProperties}>
                      <Button
                        variant="ghost"
                        disabled={!p.table}
                        onClick={() => {
                          if (p.table) clearReadyTable(p.table);
                          setOpen(false);
                          navigate('/tables');
                        }}
                        className={cn(
                          'h-auto w-full flex-col items-stretch whitespace-normal rounded-xl border p-3 text-start font-normal leading-normal transition-colors duration-200',
                          a.read ? 'border-gray-200 bg-white' : 'border-emerald-300 bg-emerald-50'
                        )}
                      >
                        <span className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-gray-900">
                            {p.table ? `Table ${p.table}` : p.order_type || 'Order'} is ready
                          </span>
                          <span className="shrink-0 text-xs text-gray-500">{ago(a.receivedAt)}</span>
                        </span>
                        {p.items && p.items.length > 0 && (
                          <span className="mt-1 whitespace-normal text-sm text-gray-700">
                            {p.items.map((i) => `${i.qty} x ${i.item_name}`).join(', ')}
                          </span>
                        )}
                        {(p.production || p.kot) && (
                          <span className="mt-0.5 text-xs text-gray-500">
                            {[p.production, p.kot].filter(Boolean).join(' · ')}
                          </span>
                        )}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationsBell;
