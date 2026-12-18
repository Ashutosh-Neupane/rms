import React from 'react';
import { NavLink, useLocation, Link } from 'react-router-dom';
import { ArrowLeft, PanelLeftClose, PanelLeftOpen, X } from 'lucide-react';
import { Button, cn, Sheet, SheetContent, SheetHeader, SheetTitle, TrevoLogo } from '@trevo/ui';
import { useAuth } from '../../store/useAuth';
import { groupReports, reportsFor } from '../../pages/Reports/reportsRegistry';
import { useReportAccess } from '../../store/useReportAccess';
import { NAV_GROUPS, SETTINGS_PAGES, type NavEntry } from './nav';

const COLLAPSE_KEY = 'trevo_sidebar_collapsed';

interface RailProps {
  collapsed: boolean;
}

const itemClass = (active: boolean, collapsed: boolean) =>
  cn(
    'group relative flex cursor-pointer items-center gap-3 rounded-lg text-sm font-medium transition-colors duration-150',
    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/30',
    collapsed ? 'h-10 w-10 justify-center' : 'px-3 py-2',
    active ? 'bg-primary-50 text-primary-800' : 'text-gray-600 hover:bg-gray-100 hover:text-gray-900'
  );

function Item({ entry, active, collapsed, to }: { entry: NavEntry; active: boolean; collapsed: boolean; to?: string }) {
  const Icon = entry.icon;
  return (
    <Link to={to ?? entry.path} title={collapsed ? entry.label : undefined} className={itemClass(active, collapsed)} aria-current={active ? 'page' : undefined}>
      <Icon className={cn('h-[18px] w-[18px] shrink-0', active ? 'text-primary-700' : 'text-gray-400 group-hover:text-gray-600')} />
      {!collapsed && <span className="min-w-0 leading-snug">{entry.label}</span>}
    </Link>
  );
}

const ReportsPanel: React.FC<RailProps> = ({ collapsed }) => {
  const groups = Object.entries(groupReports(reportsFor(useReportAccess())));
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Reports">
      <Link to="/dashboard" title="Back" className={cn(itemClass(false, collapsed), 'mb-3')}>
        <ArrowLeft className="h-[18px] w-[18px] shrink-0 text-gray-400" />
        {!collapsed && <span>Back to dashboard</span>}
      </Link>
      <div className="space-y-4">
        {groups.map(([group, reports]) => (
          <div key={group}>
            {!collapsed && <h3 className="mb-1 px-3 text-xs font-semibold uppercase tracking-wider text-gray-500">{group}</h3>}
            <div className={cn('space-y-0.5', collapsed && 'flex flex-col items-center')}>
              {reports.map((r) => (
                <NavLink
                  key={r.id}
                  to={`/reports/${r.path}`}
                  title={collapsed ? r.label : undefined}
                  className={({ isActive }) => itemClass(isActive, collapsed)}
                >
                  {({ isActive }) => (
                    <>
                      <r.icon className={cn('h-[18px] w-[18px] shrink-0', isActive ? 'text-primary-700' : 'text-gray-400 group-hover:text-gray-600')} />
                      {!collapsed && <span className="min-w-0 leading-snug">{r.label}</span>}
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </div>
    </nav>
  );
};

const MainPanel: React.FC<RailProps & { isManager: boolean }> = ({ collapsed, isManager }) => {
  const { pathname } = useLocation();
  const isActive = (e: NavEntry) => {
    if (e.path === '/settings') return ['/settings', ...SETTINGS_PAGES.map((s) => s.path)].some((p) => pathname.startsWith(p));
    return pathname.startsWith(e.path);
  };
  return (
    <nav className="flex-1 overflow-y-auto px-3 py-3" aria-label="Main">
      <div className="space-y-4">
        {NAV_GROUPS.map((g) => {
          const items = g.items.filter((i) => !i.managerOnly || isManager);
          if (!items.length) return null;
          return (
            <div key={g.label}>
              {!collapsed && <h3 className="mb-1 px-3 text-xs font-semibold uppercase tracking-wider text-gray-500">{g.label}</h3>}
              <div className={cn('space-y-0.5', collapsed && 'flex flex-col items-center')}>
                {items.map((i) => (
                  <Item key={i.path} entry={i} active={isActive(i)} collapsed={collapsed} />
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </nav>
  );
};

export const Sidebar: React.FC<{ mobileOpen?: boolean; onClose?: () => void }> = ({ mobileOpen, onClose }) => {
  const location = useLocation();
  const { isManager } = useAuth();
  const [collapsed, setCollapsed] = React.useState(() => localStorage.getItem(COLLAPSE_KEY) === '1');
  const inReports = location.pathname.startsWith('/reports');

  const toggle = () => {
    localStorage.setItem(COLLAPSE_KEY, collapsed ? '0' : '1');
    setCollapsed(!collapsed);
  };

  const panel = (isCollapsed: boolean) =>
    inReports ? <ReportsPanel collapsed={isCollapsed} /> : <MainPanel collapsed={isCollapsed} isManager={isManager} />;

  return (
    <>
      <aside
        className={cn(
          'hidden shrink-0 flex-col border-e border-gray-200 bg-white transition-[width] duration-150 lg:flex',
          collapsed ? 'w-[68px]' : 'w-64'
        )}
      >
        <div className={cn('flex h-14 shrink-0 items-center border-b border-gray-100', collapsed ? 'justify-center' : 'px-4')}>
          <Link to="/dashboard" aria-label="Trevo Restaurant home">
            {collapsed ? <TrevoLogo markOnly /> : <TrevoLogo product="Restaurant" />}
          </Link>
        </div>
        {panel(collapsed)}
        <div className={cn('border-t border-gray-100 p-3', collapsed && 'flex justify-center')}>
          <Button
            type="button"
            variant="ghost"
            size={collapsed ? 'icon' : 'default'}
            onClick={toggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="gap-2 text-xs text-gray-500 hover:text-gray-800"
          >
            {collapsed ? <PanelLeftOpen className="h-4 w-4" /> : <><PanelLeftClose className="h-4 w-4" /> Collapse</>}
          </Button>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={(open) => !open && onClose?.()}>
        <SheetContent side="left" hideClose className="h-full w-72 max-w-[85vw] border-gray-100 p-0">
          <SheetHeader className="flex h-14 shrink-0 flex-row items-center justify-between gap-0 border-b border-gray-100 px-4 py-0 pe-4">
            <SheetTitle className="p-0 text-left">
              <TrevoLogo product="Restaurant" size="sm" />
            </SheetTitle>
            <Button type="button" variant="ghost" size="icon" onClick={onClose} className="text-gray-500" aria-label="Close menu">
              <X className="h-5 w-5" />
            </Button>
          </SheetHeader>
          {panel(false)}
        </SheetContent>
      </Sheet>
    </>
  );
};

export default Sidebar;
