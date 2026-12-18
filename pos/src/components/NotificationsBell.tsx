import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import { Bell, BellRing, Check } from 'lucide-react';
import { Button, cn } from '@trevo/ui';
import {
  clearAlerts,
  clearReadyTable,
  dismissAlert,
  dismissAlertsForKot,
  markAllAlertsRead,
  useKotAlerts,
  useUnreadAlertCount,
  type KotReadyItem,
} from '../lib/kot-alerts';
import { markDelivered, useWaitingDelivery } from '../lib/kot-delivery';

const ago = (ts: number): string => {
  const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
};

/** One thing to take: a ticket still waiting on the server list, or an older alert. */
interface Row {
  key: string;
  kot?: string;
  alertId?: string;
  table?: string | null;
  title: string;
  items: KotReadyItem[];
  meta?: string;
  at?: number;
  fresh: boolean;
  waiting: boolean;
}

const itemsText = (items: KotReadyItem[]) => items.map((i) => `${i.qty} x ${i.item_name}`).join(', ');
const LEAVE_MS = 180;
const reducedMotion = () => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/** Header bell: kitchen-ready tickets. Each one has its own "Taken" button; "Clear all" clears the history. */
const NotificationsBell = () => {
  const [open, setOpen] = useState(false);
  const [leaving, setLeaving] = useState<ReadonlySet<string>>(new Set());
  const ref = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  const { alerts } = useKotAlerts();
  const unread = useUnreadAlertCount();
  const waitingKots = useWaitingDelivery();

  // A ticket that is both waiting and has an alert is shown once: the waiting one (it has the server action).
  const { waitingRows, historyRows } = useMemo(() => {
    const waitingSet = new Set(waitingKots.map((k) => k.kot));
    const waitingRows: Row[] = waitingKots.map((k) => ({
      key: `w:${k.kot}`,
      kot: k.kot,
      table: k.table,
      title: k.table ? `Table ${k.table}` : 'Takeaway',
      items: k.items,
      fresh: true,
      waiting: true,
    }));
    const historyRows: Row[] = alerts
      .filter((a) => !(a.payload.kot && waitingSet.has(a.payload.kot)))
      .map((a) => ({
        key: `a:${a.id}`,
        kot: a.payload.kot,
        alertId: a.id,
        table: a.payload.table,
        title: `${a.payload.table ? `Table ${a.payload.table}` : a.payload.order_type || 'Order'} is ready`,
        items: a.payload.items ?? [],
        meta: [a.payload.production, a.payload.kot].filter(Boolean).join(' · '),
        at: a.receivedAt,
        fresh: !a.read,
        waiting: false,
      }));
    return { waitingRows, historyRows };
  }, [waitingKots, alerts]);

  // The number still not taken: every waiting ticket, plus alerts nobody has looked at yet.
  const badge = waitingRows.length + historyRows.filter((r) => r.fresh).length;
  const count = waitingRows.length + historyRows.length;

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

  /** Taken: the row collapses, then only this one notification goes. */
  const take = (row: Row) => {
    if (leaving.has(row.key)) return;
    setLeaving((s) => new Set(s).add(row.key));
    const finish = () => {
      if (row.waiting && row.kot) {
        void markDelivered(row.kot); // server: every phone drops it
        dismissAlertsForKot(row.kot);
      } else if (row.alertId) {
        dismissAlert(row.alertId);
      }
      if (row.table) clearReadyTable(row.table);
      setLeaving((s) => {
        const next = new Set(s);
        next.delete(row.key);
        return next;
      });
    };
    if (reducedMotion()) finish();
    else window.setTimeout(finish, LEAVE_MS);
  };

  const renderRow = (row: Row, i: number) => {
    const label = row.table ? `Table ${row.table}` : row.waiting ? 'Takeaway' : row.title.replace(' is ready', '');
    return (
      <li
        key={row.key}
        className={cn(
          'grid transition-[grid-template-rows,opacity] duration-[180ms] ease-out motion-reduce:transition-none',
          leaving.has(row.key) ? 'grid-rows-[0fr] opacity-0' : 'grid-rows-[1fr] opacity-100'
        )}
      >
        <div className="min-h-0 overflow-hidden">
          <div className="animate-rise pb-2" style={{ '--i': i } as CSSProperties}>
            <div
              className={cn(
                'flex items-stretch gap-1 rounded-xl border transition-colors duration-200',
                row.fresh ? 'border-emerald-300 bg-emerald-50' : 'border-gray-200 bg-white'
              )}
            >
              <Button
                variant="plain"
                disabled={!row.table}
                onClick={() => {
                  setOpen(false);
                  navigate('/tables');
                }}
                className="h-auto min-w-0 flex-1 flex-col items-stretch justify-start rounded-xl p-3 hover:bg-transparent active:bg-transparent disabled:opacity-100"
              >
                <span className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-gray-900">{row.title}</span>
                </span>
                {row.items.length > 0 && <span className="mt-1 text-sm text-gray-700">{itemsText(row.items)}</span>}
                {(row.at !== undefined || row.meta) && (
                  <span className="mt-1 text-xs text-gray-600">
                    {[row.at !== undefined ? ago(row.at) : null, row.meta].filter(Boolean).join(' · ')}
                  </span>
                )}
              </Button>
              <div className="flex items-center pe-2">
                <Button
                  size="sm"
                  variant={row.waiting ? 'default' : 'outline'}
                  aria-label={`Taken, ${label}`}
                  onClick={() => take(row)}
                  className="min-h-11 min-w-11"
                >
                  <Check className="me-1 h-4 w-4" aria-hidden="true" /> Taken
                </Button>
              </div>
            </div>
          </div>
        </div>
      </li>
    );
  };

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
            className="animate-pop absolute end-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-emerald-600 px-1 text-[11px] font-semibold tabular-nums text-white ring-2 ring-white"
          >
            {badge}
          </span>
        )}
      </Button>

      {open && (
        <div className="animate-dialog-in fixed inset-x-3 top-16 z-50 max-h-[70dvh] origin-top overflow-hidden rounded-xl border border-gray-200 bg-white shadow-xl lg:absolute lg:inset-x-auto lg:end-0 lg:top-full lg:mt-2 lg:w-96 lg:origin-top-right">
          <div className="flex min-h-12 items-center justify-between border-b border-gray-200 px-4 py-2">
            <h2 className="text-base font-semibold text-gray-900">
              Kitchen alerts
              {count > 0 && <span className="ms-2 font-normal tabular-nums text-gray-600">{count}</span>}
            </h2>
            {alerts.length > 0 && (
              <Button variant="ghost" size="sm" onClick={clearAlerts}>
                Clear all
              </Button>
            )}
          </div>
          <div className="max-h-[60dvh] overflow-y-auto overscroll-contain p-2">
            {waitingRows.length > 0 && (
              <div className="mb-1">
                <p className="px-1 pb-1.5 text-sm font-semibold text-gray-600">Ready, waiting to be served</p>
                <ul>{waitingRows.map(renderRow)}</ul>
              </div>
            )}
            {count === 0 ? (
              <div className="flex flex-col items-center gap-2 py-10 text-center text-gray-500">
                <span className="flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400" aria-hidden="true">
                  <BellRing className="h-6 w-6" />
                </span>
                <p className="px-6 text-sm">No alerts. You will be told here when the kitchen marks an order ready.</p>
              </div>
            ) : (
              historyRows.length > 0 && (
                <div>
                  {waitingRows.length > 0 && <p className="px-1 pb-1.5 text-sm font-semibold text-gray-600">Earlier</p>}
                  <ul>{historyRows.map(renderRow)}</ul>
                </div>
              )
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default NotificationsBell;
