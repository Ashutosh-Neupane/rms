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
  const item = 'flex flex-1 flex-col items-center justify-center gap-0.5 py-2 text-xs font-medium';

  return (
    <nav
      className="lg:hidden fixed inset-x-0 bottom-0 z-40 flex border-t border-gray-200 bg-white/95 backdrop-blur pb-[env(safe-area-inset-bottom)]"
      aria-label="Main"
    >
      {tabs.map(({ label, path, icon: Icon }) => (
        <NavLink
          key={path}
          to={path}
          className={({ isActive }) => cn(item, isActive ? 'text-primary' : 'text-gray-500')}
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
      <Button type="button" variant="plain" size="auto" onClick={onMore} className={cn(item, 'rounded-none text-gray-500')}>
        <span className="rounded-full px-4 py-1">
          <MenuIcon className="h-5 w-5" />
        </span>
        More
      </Button>
    </nav>
  );
};

export default BottomNav;
