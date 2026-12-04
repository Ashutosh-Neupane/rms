import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { Bell, ClipboardList, LayoutGrid, UserRound, WifiOff } from 'lucide-react';
import { Button, cn } from '@ury/ui';
import { useUnreadAlertCount } from '../lib/captain-alerts';
import { useConnectionState } from '../hooks/useConnectionState';

const TABS = [
  { path: '/order', label: 'Tables', icon: LayoutGrid },
  { path: '/order/orders', label: 'Orders', icon: ClipboardList },
  { path: '/order/alerts', label: 'Alerts', icon: Bell },
  { path: '/order/me', label: 'Me', icon: UserRound },
] as const;

/**
 * Waiter app shell: offline banner on top, routed page, bottom tab bar
 * (Tables / Orders / Alerts / Me) with safe-area padding. The tab bar is hidden
 * on the order screen, which owns the bottom edge for its cart bar.
 */
const CaptainShell = () => {
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const unread = useUnreadAlertCount();
  const connection = useConnectionState();
  const showTabs = !pathname.startsWith('/order/table/');

  return (
    <div className="flex min-h-[100dvh] flex-col bg-gray-50">
      {connection !== 'online' && (
        <div
          role="status"
          className={cn(
            'sticky top-0 z-40 flex items-center justify-center gap-2 px-3 py-2 text-sm font-medium text-white',
            connection === 'offline' ? 'bg-red-600' : 'bg-amber-600'
          )}
        >
          <WifiOff className="h-4 w-4" />
          {connection === 'offline'
            ? "You're offline. Orders can't be sent until you reconnect."
            : 'Live updates paused. Reconnecting...'}
        </div>
      )}

      <div className={cn('flex flex-1 flex-col', showTabs && 'pb-[calc(4rem+env(safe-area-inset-bottom))]')}>
        <Outlet />
      </div>

      {showTabs && (
        <nav
          aria-label="Waiter navigation"
          className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-4 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)]"
        >
          {TABS.map(({ path, label, icon: Icon }) => {
            const active = path === '/order' ? pathname === '/order' : pathname.startsWith(path);
            return (
              <Button
                key={path}
                variant="ghost"
                onClick={() => navigate(path)}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'relative flex h-16 flex-col items-center justify-center gap-0.5 rounded-none text-xs font-medium',
                  active ? 'text-blue-600' : 'text-gray-500'
                )}
              >
                <span className="relative">
                  <Icon className="h-6 w-6" />
                  {path === '/order/alerts' && unread > 0 && (
                    <span className="absolute -right-2 -top-1.5 flex h-4 min-w-[1rem] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {unread}
                    </span>
                  )}
                </span>
                {label}
              </Button>
            );
          })}
        </nav>
      )}
    </div>
  );
};

export default CaptainShell;
