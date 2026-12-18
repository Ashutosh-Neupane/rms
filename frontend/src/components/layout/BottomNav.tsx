import React from 'react';
import { NavLink } from 'react-router-dom';
import { Button, cn } from '@trevo/ui';
import { BarChart3, Grid3X3, LayoutDashboard, Menu as MenuIcon, UtensilsCrossed } from 'lucide-react';
import { useAuth } from '../../store/useAuth';

const TABS = [
  { label: 'Home', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Menu', path: '/menu', icon: UtensilsCrossed },
  { label: 'Tables', path: '/table', icon: Grid3X3 },
  { label: 'Reports', path: '/reports', icon: BarChart3, managerOnly: true },
];

/** Phone/tablet bottom tab bar. Hidden on desktop, where the sidebar is always visible. */
export const BottomNav: React.FC<{ onMore: () => void }> = ({ onMore }) => {
  const { isManager } = useAuth();
  const tabs = TABS.filter((t) => !t.managerOnly || isManager);
  // Press feedback: the icon pill dips slightly under the finger; colour changes ease in.
  const item =
    'flex min-h-[3.5rem] min-w-0 flex-1 touch-manipulation flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs font-medium leading-4 transition-colors duration-150 ease-out [&>span]:transition-[background-color,transform] [&>span]:duration-150 [&>span]:ease-out active:[&>span]:scale-90';

  return (
    <nav
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex border-t border-gray-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      aria-label="Main"
    >
      {tabs.map(({ label, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          className={({ isActive }) => cn(item, isActive ? 'font-semibold text-primary-700' : 'text-gray-600 hover:text-gray-900')}
        >
          {({ isActive }) => (
            <>
              <span className={cn('rounded-full px-4 py-1', isActive && 'bg-primary-50')}>
                <Icon className="h-5 w-5" />
              </span>
              {label}
            </>
          )}
        </NavLink>
      ))}
      <Button type="button" variant="plain" size="auto" onClick={onMore} className={cn(item, 'rounded-none text-gray-600')}>
        <span className="rounded-full px-4 py-1">
          <MenuIcon className="h-5 w-5" />
        </span>
        More
      </Button>
    </nav>
  );
};

export default BottomNav;
