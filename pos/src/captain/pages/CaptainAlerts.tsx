import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing } from 'lucide-react';
import { Button } from '@ury/ui';
import { clearAlerts, clearReadyTable, markAllAlertsRead, useCaptainAlerts } from '../lib/captain-alerts';

const ago = (ts: number): string => {
  const m = Math.max(0, Math.round((Date.now() - ts) / 60000));
  if (m < 1) return 'just now';
  if (m < 60) return `${m}m ago`;
  return `${Math.floor(m / 60)}h ${m % 60}m ago`;
};

/** "Alerts" tab: kitchen-ready notifications (last 30). */
export default function CaptainAlerts() {
  const navigate = useNavigate();
  const { alerts } = useCaptainAlerts();
  const unreadSeen = alerts.some((a) => !a.read);

  // Opening the tab counts as reading; keep the unread highlight for this visit
  // by marking only on leave is overkill, so mark when mounted with a delay.
  useEffect(() => {
    if (!unreadSeen) return;
    const t = window.setTimeout(markAllAlertsRead, 1500);
    return () => window.clearTimeout(t);
  }, [unreadSeen]);

  return (
    <div className="flex flex-1 flex-col">
      <div className="sticky top-0 z-10 flex items-center justify-between border-b border-gray-200 bg-white p-3">
        <h1 className="text-lg font-bold text-gray-900">Alerts</h1>
        {alerts.length > 0 && (
          <Button variant="ghost" size="sm" className="h-11" onClick={clearAlerts}>
            Clear all
          </Button>
        )}
      </div>
      <div className="flex-1 p-3">
        {alerts.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-16 text-gray-500">
            <BellRing className="h-8 w-8" />
            <p className="text-sm">No alerts. You will be told here when the kitchen marks an order ready.</p>
          </div>
        ) : (
          <ul className="space-y-2">
            {alerts.map((a) => {
              const p = a.payload;
              return (
                <li key={a.id}>
                  <Button
                    variant="ghost"
                    disabled={!p.table}
                    onClick={() => {
                      if (p.table) {
                        clearReadyTable(p.table);
                        navigate(`/order/table/${p.table}`);
                      }
                    }}
                    className={`h-auto w-full flex-col items-stretch rounded-xl border p-3 text-left font-normal ${
                      a.read ? 'border-gray-200 bg-white' : 'border-emerald-300 bg-emerald-50'
                    }`}
                  >
                    <span className="flex items-center justify-between">
                      <span className="font-semibold text-gray-900">
                        {p.table ? `Table ${p.table}` : p.order_type || 'Order'} is ready
                      </span>
                      <span className="text-xs text-gray-500">{ago(a.receivedAt)}</span>
                    </span>
                    {p.items && p.items.length > 0 && (
                      <span className="mt-1 text-sm text-gray-700">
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
  );
}
