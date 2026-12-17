import { useEffect, useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import {
  LayoutDashboard,
  LayoutGrid,
  ClipboardList,
  Table,
  BookLock,
  ChefHat,
  type LucideIcon,
} from 'lucide-react';
import { cn, TrevoLogo, Tooltip, TooltipContent, TooltipTrigger } from '@trevo/ui';
import { t } from '../i18n';
import { usePOSStore } from '../store/pos-store';
import { getBranchReservationSettings } from '../lib/table-api';

interface NavItem {
  icon: LucideIcon;
  label: string;
  path: string;
  /** Kitchen is its own entry (/kitchen), so it is a plain link, not a router route. */
  external?: boolean;
}

const useNavItems = (): NavItem[] => {
  const { posProfile } = usePOSStore();
  const branch = posProfile?.branch ?? null;
  const [reservationEnabled, setReservationEnabled] = useState(false);

  useEffect(() => {
    setReservationEnabled(false);
    if (!branch) return;
    let isMounted = true;
    getBranchReservationSettings(branch)
      .then((settings) => {
        if (isMounted) setReservationEnabled(Number(settings?.enable_reservation) === 1);
      })
      .catch(() => {
        if (isMounted) setReservationEnabled(false);
      });
    return () => {
      isMounted = false;
    };
  }, [branch]);

  return [
    { icon: LayoutDashboard, label: t('footer.dashboard'), path: '/dashboard' },
    { icon: LayoutGrid, label: t('footer.pos'), path: '/pos' },
    { icon: Table, label: t('footer.tables'), path: '/tables' },
    ...(reservationEnabled
      ? [{ icon: BookLock, label: t('footer.reservations') || 'Reservations', path: '/reservations' }]
      : []),
    { icon: ClipboardList, label: t('footer.orders'), path: '/orders' },
    ...(posProfile?.has_kitchen === false
      ? []
      : [{ icon: ChefHat, label: 'Kitchen', path: '/kitchen', external: true }]),
  ];
};

/** Desktop/tablet-landscape icon rail (lg and up). */
export const NavRail = () => {
  const items = useNavItems();
  const { pathname } = useLocation();
  return (
    <nav
      aria-label="Main"
      className="hidden w-[88px] shrink-0 flex-col items-center gap-1 border-e border-gray-200 bg-white py-3 lg:flex"
    >
      <div className="mb-3 flex h-10 w-10 items-center justify-center">
        <TrevoLogo markOnly />
      </div>
      {items.map((item) => {
        const body = (active: boolean) => (
          <>
            <item.icon className="h-5 w-5" />
            <span className="max-w-full truncate px-1 text-[11px] font-medium leading-tight">{item.label}</span>
            {active && <span className="absolute start-0 top-3 bottom-3 w-[3px] rounded-e-full bg-primary" />}
          </>
        );
        const cls = (active: boolean) =>
          cn(
            'relative flex h-14 w-[76px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-gray-500 transition-colors duration-150',
            'hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
            active && 'bg-primary-50 text-primary-700 hover:bg-primary-50 hover:text-primary-700'
          );
        return (
          <Tooltip key={item.path}>
            <TooltipTrigger asChild>
              {item.external ? (
                <a href={item.path} className={cls(false)}>
                  {body(false)}
                </a>
              ) : (
                <NavLink to={item.path} className={cls(pathname === item.path)}>
                  {body(pathname === item.path)}
                </NavLink>
              )}
            </TooltipTrigger>
            <TooltipContent side="right">{item.label}</TooltipContent>
          </Tooltip>
        );
      })}
    </nav>
  );
};

/** Phone / tablet-portrait bottom tab bar (below lg). */
const Footer = () => {
  const items = useNavItems().filter((i) => !i.external);
  return (
    <nav
      aria-label="Main"
      className="border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden"
    >
      <div className="flex items-center justify-around px-1">
        {items.map((item) => (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) =>
              cn(
                'flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg p-2 text-gray-500 transition-colors',
                isActive && 'text-primary-700'
              )
            }
          >
            <item.icon className="h-5 w-5" />
            <span className="text-xs font-medium leading-none">{item.label}</span>
          </NavLink>
        ))}
      </div>
    </nav>
  );
};

export default Footer;
