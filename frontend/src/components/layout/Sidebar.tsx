import React from 'react';
import { NavLink, useLocation, Link } from 'react-router-dom';
import { useAuth } from '../../store/useAuth';
import { groupReports, reportsFor } from '../../pages/Reports/reportsRegistry';
import { useReportAccess } from '../../store/useReportAccess';
import { SidebarContainer, SidebarActiveIndicator, sidebarItemVariants, cn, TrevoLogo } from '@ury/ui';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Grid3X3,
  Map,
  Building2,
  SlidersHorizontal,
  Users,
  FileText,
  Settings,
  Store,
  BarChart3,
  ArrowLeft,
  Grid,
  QrCode,
  X
} from 'lucide-react';

interface NavItem {
  label: string;
  path: string;
  icon: React.ElementType;
}

const NAV_ITEMS: NavItem[] = [
  { label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard },
  { label: 'Menu', path: '/menu', icon: UtensilsCrossed },
  { label: 'Table', path: '/table', icon: Grid3X3 },
  { label: 'Room', path: '/room', icon: Map },
  { label: 'QR Codes', path: '/qr-codes', icon: QrCode },
  { label: 'Branch', path: '/branch', icon: Building2 },
];

const SETTINGS_ITEMS: NavItem[] = [
  { label: 'POS Profile', path: '/pos-profile', icon: SlidersHorizontal },
  { label: 'User', path: '/user', icon: Users },
  { label: 'Aggregators', path: '/aggregator', icon: Store },
  { label: 'Daily P&L Settings', path: '/report-settings', icon: FileText },
  { label: 'Production Unit', path: '/production-unit', icon: Grid }
];

const ReportsPanel: React.FC = () => {
  const reportGroupEntries = Object.entries(groupReports(reportsFor(useReportAccess())));
  return (
  <nav className="flex-1 px-3 py-4 overflow-y-auto">
    <Link
      to="/dashboard"
      className={cn(sidebarItemVariants({ active: false }), 'mb-4')}
    >
      <div className="flex items-center gap-3 ms-1">
        <ArrowLeft className="w-4 h-4 text-gray-500 shrink-0" />
        <span>Back</span>
      </div>
    </Link>

    <div className="space-y-4">
      {reportGroupEntries.map(([group, reports], index) => (
        <div key={group} className={index > 0 ? 'pt-3 border-t border-gray-200' : undefined}>
          <h3 className="text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-2 px-2">
            {group}
          </h3>
          <div className="space-y-1">
            {reports.map((report) => {
              const Icon = report.icon;
              return (
                <NavLink
                  key={report.id}
                  to={`/reports/${report.path}`}
                  className={({ isActive }) => sidebarItemVariants({ active: isActive })}
                >
                  {({ isActive }) => (
                    <>
                      {isActive && <SidebarActiveIndicator />}
                      <div className="flex items-center gap-3 ms-1">
                        <Icon className="w-4 h-4 text-gray-500 shrink-0" />
                        <span>{report.label}</span>
                      </div>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </div>
      ))}
    </div>
  </nav>
  );
};

const MainPanel: React.FC<{ isManager: boolean }> = ({ isManager }) => {
  const location = useLocation();
  // Every setting lives under the Settings home; it stays highlighted on each of them.
  const isSettingsPath = ['/settings', ...SETTINGS_ITEMS.map((i) => i.path)].some((p) => location.pathname.startsWith(p));

  return (
    <nav className="flex-1 px-3 py-4 overflow-y-auto space-y-1">
      {isManager && (
        <NavLink
          to="/reports"
          className={({ isActive }) => sidebarItemVariants({ active: isActive })}
        >
          {({ isActive }) => (
            <>
              {isActive && <SidebarActiveIndicator />}
              <div className="flex items-center gap-3 ms-1">
                <BarChart3 className="w-4 h-4 text-gray-500 shrink-0" />
                <span>Reports</span>
              </div>
            </>
          )}
        </NavLink>
      )}

      {NAV_ITEMS.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.path}
            to={item.path}
            className={({ isActive }) => sidebarItemVariants({ active: isActive })}
          >
            {({ isActive }) => (
              <>
                {isActive && <SidebarActiveIndicator />}
                <div className="flex items-center gap-3 ms-1">
                  <Icon className="w-4 h-4 text-gray-500 shrink-0" />
                  <span>{item.label}</span>
                </div>
              </>
            )}
          </NavLink>
        );
      })}

      <NavLink to="/settings" className={() => sidebarItemVariants({ active: isSettingsPath })}>
        {isSettingsPath && <SidebarActiveIndicator />}
        <div className="flex items-center gap-3 ms-1">
          <Settings className="w-4 h-4 text-gray-500 shrink-0" />
          <span>Settings</span>
        </div>
      </NavLink>
    </nav>
  );
};

export const Sidebar: React.FC<{ mobileOpen?: boolean; onClose?: () => void }> = ({ mobileOpen, onClose }) => {
  const location = useLocation();
  const { isManager } = useAuth();
  const inReports = location.pathname.startsWith('/reports');
  const panel = inReports ? <ReportsPanel /> : <MainPanel isManager={isManager} />;

  return (
    <>
      <SidebarContainer className="hidden lg:flex">{panel}</SidebarContainer>
      {mobileOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <SidebarContainer className="relative w-72 max-w-[85vw] shadow-xl">
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <TrevoLogo product="Restaurant" size="sm" />
              <button onClick={onClose} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {panel}
          </SidebarContainer>
        </div>
      )}
    </>
  );
};

export default Sidebar;
