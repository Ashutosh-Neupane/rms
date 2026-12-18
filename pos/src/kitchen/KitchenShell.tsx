import { useEffect, useState, type ReactNode } from 'react';
import { ChefHat, ClipboardList, LayoutDashboard, LayoutGrid, Table, type LucideIcon } from 'lucide-react';
import { getLoggedUser, getUserRoles } from '@trevo/core';
import { cn, TooltipProvider, Tooltip, TooltipContent, TooltipTrigger, TrevoLogo } from '@trevo/ui';
import { t } from '../i18n';

/**
 * The same frame the POS uses (AppLayout + NavRail + bottom tab bar), so moving
 * between /pos and /kitchen feels like one app. The kitchen is a separate entry,
 * so the POS links are plain page links, and only people who also work at the
 * counter get them: a cook only sees the kitchen.
 */

const COUNTER_ROLES = new Set(['Trevo Captain', 'Trevo Cashier', 'Trevo Manager', 'Trevo Admin', 'System Manager', 'Administrator']);

let counterAccess: Promise<boolean> | null = null;
function loadCounterAccess(): Promise<boolean> {
  counterAccess ??= getLoggedUser()
    .then(async (user) => {
      if (!user || user === 'Guest') return false;
      if (user === 'Administrator') return true;
      const { roles } = await getUserRoles(user);
      return roles.some((r) => COUNTER_ROLES.has(r));
    })
    .catch(() => false);
  return counterAccess;
}

/** True when this person also uses the POS, so the POS links are worth showing. */
export function useCounterAccess() {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let live = true;
    loadCounterAccess().then((v) => live && setOk(v));
    return () => {
      live = false;
    };
  }, []);
  return ok;
}

interface NavItem {
  icon: LucideIcon;
  label: string;
  href: string;
  active?: boolean;
}

function navItems(counter: boolean): NavItem[] {
  const kitchen: NavItem = { icon: ChefHat, label: 'Kitchen', href: '/kitchen', active: true };
  if (!counter) return [kitchen];
  return [
    { icon: LayoutDashboard, label: t('footer.dashboard'), href: '/pos/dashboard' },
    { icon: LayoutGrid, label: t('footer.pos'), href: '/pos/pos' },
    { icon: Table, label: t('footer.tables'), href: '/pos/tables' },
    { icon: ClipboardList, label: t('footer.orders'), href: '/pos/orders' },
    kitchen,
  ];
}

/** Desktop / tablet-landscape icon rail, same look as the POS NavRail. */
function KitchenRail({ items }: { items: NavItem[] }) {
  return (
    <nav aria-label="Main" className="hidden w-[80px] shrink-0 flex-col items-center gap-1 border-e border-gray-200 bg-white py-3 lg:flex">
      <div className="mb-3 flex h-10 w-10 items-center justify-center">
        <TrevoLogo markOnly />
      </div>
      {items.map((item) => (
        <Tooltip key={item.href}>
          <TooltipTrigger asChild>
            <a
              href={item.href}
              aria-current={item.active ? 'page' : undefined}
              className={cn(
                'relative flex h-14 w-[72px] cursor-pointer flex-col items-center justify-center gap-1 rounded-xl text-gray-500 transition-colors duration-150',
                'hover:bg-gray-100 hover:text-gray-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring/40',
                item.active && 'bg-primary-50 text-primary-700 hover:bg-primary-50 hover:text-primary-700',
              )}
            >
              <item.icon className="h-5 w-5" />
              <span className="max-w-full truncate px-1 text-[11px] font-medium leading-tight">{item.label}</span>
              {item.active && <span className="absolute start-0 top-3 bottom-3 w-[3px] rounded-e-full bg-primary" />}
            </a>
          </TooltipTrigger>
          <TooltipContent side="right">{item.label}</TooltipContent>
        </Tooltip>
      ))}
    </nav>
  );
}

/** Phone / tablet-portrait bottom tab bar, same look as the POS Footer. */
function KitchenTabBar({ items }: { items: NavItem[] }) {
  return (
    <nav aria-label="Main" className="shrink-0 border-t border-gray-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
      <div className="flex items-center justify-around px-1">
        {items.map((item) => (
          <a
            key={item.href}
            href={item.href}
            aria-current={item.active ? 'page' : undefined}
            className={cn(
              'flex min-h-14 flex-1 cursor-pointer flex-col items-center justify-center gap-1 rounded-lg p-2 text-gray-500 transition-colors',
              item.active && 'text-primary-700',
            )}
          >
            <item.icon className="h-5 w-5" />
            <span className="text-xs font-medium leading-none">{item.label}</span>
          </a>
        ))}
      </div>
    </nav>
  );
}

/**
 * Page frame: rail on the left (lg+), header and an optional filter bar on top, the page
 * scrolls in the middle, the tab bar sits at the bottom on phones (only with POS links).
 */
export default function KitchenShell({
  header,
  toolbar,
  children,
  overlay,
  onClick,
}: {
  header: ReactNode;
  toolbar?: ReactNode;
  children: ReactNode;
  /** Fixed things such as the undo bar; given the space the tab bar takes. */
  overlay?: (bottomClass: string) => ReactNode;
  onClick?: () => void;
}) {
  const counter = useCounterAccess();
  const items = navItems(counter);
  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex h-dvh bg-gray-50 font-inter" onClick={onClick}>
        <KitchenRail items={items} />
        <div className="flex min-w-0 flex-1 flex-col">
          <header className="shrink-0 border-b border-gray-200 bg-white">{header}</header>
          {toolbar}
          <main className="min-h-0 flex-1 overflow-y-auto">{children}</main>
          {counter && <KitchenTabBar items={items} />}
        </div>
        {overlay?.(counter ? 'bottom-[calc(4.5rem+env(safe-area-inset-bottom))] lg:bottom-4' : 'bottom-4')}
      </div>
    </TooltipProvider>
  );
}
