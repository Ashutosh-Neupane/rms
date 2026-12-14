import React, { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useBranchContext } from '../../context/BranchContext';
import { TrevoLogo, Button } from '@trevo/ui';
import { CommandPalette } from './CommandPalette';
import { AccountMenu, BranchSwitcher, NotificationsSheet, useNotifications, useUserInfo } from './HeaderParts';
import { crumbsFor } from './nav';
import { reportsRegistry } from '../../pages/Reports/reportsRegistry';
import { Bell, Menu as MenuIcon, Search, ChevronRight } from 'lucide-react';

export const Header: React.FC<{ onMenuClick?: () => void }> = ({ onMenuClick }) => {
  const location = useLocation();
  const isBranchPage = location.pathname === '/branch' || location.pathname.startsWith('/branch/');
  const { activeBranchId, setActiveBranchId, branches, activeBranch, isMultiBranch } = useBranchContext();

  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const userInfo = useUserInfo();
  const { notifications, unreadCount, markAllRead } = useNotifications();

  const initials = userInfo.fullName
    .split(' ')
    .map((p) => p.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
  const seg = location.pathname.split('/').filter(Boolean);
  const reportLabel = reportsRegistry.find((r) => r.path === seg.slice(1).join('/'))?.label;
  const crumbs = crumbsFor(location.pathname, reportLabel);
  const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-gray-200 bg-white/90 backdrop-blur">
      <div className="flex h-14 items-center justify-between gap-2 px-3 md:px-6">
        <div className="flex min-w-0 items-center gap-1">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={onMenuClick}
            className="-ms-1 text-gray-600 lg:hidden"
            aria-label="Open menu"
          >
            <MenuIcon className="h-5 w-5" />
          </Button>
          <Link to="/dashboard" className="me-1 inline-flex h-11 min-w-11 items-center justify-center lg:hidden" aria-label="Home">
            <TrevoLogo markOnly />
          </Link>
          <nav aria-label="Breadcrumb" className="flex min-w-0 items-center gap-1.5 text-sm">
            {crumbs.map((c, i) => (
              <React.Fragment key={c.label}>
                {i > 0 && <ChevronRight className="hidden h-3.5 w-3.5 shrink-0 text-gray-300 sm:block" />}
                {c.to ? (
                  <Link to={c.to} className="hidden min-h-11 min-w-11 items-center justify-center truncate text-gray-500 sm:inline-flex transition-colors hover:text-gray-900 lg:min-h-0">
                    {c.label}
                  </Link>
                ) : (
                  <span className="truncate font-semibold text-gray-900">{c.label}</span>
                )}
              </React.Fragment>
            ))}
          </nav>
        </div>

        <div className="flex shrink-0 items-center gap-1 sm:gap-2">
          <Button
            type="button"
            variant="plain"
            size="auto"
            onClick={() => setPaletteOpen(true)}
            className="hidden h-11 w-56 gap-2 rounded-lg border border-gray-200 bg-gray-50 px-3 text-sm text-gray-400 hover:border-gray-300 hover:bg-white md:flex"
          >
            <Search className="h-4 w-4" />
            <span className="flex-1 text-start">Search…</span>
            <kbd className="rounded border border-gray-200 bg-white px-1.5 py-0.5 text-[10px] font-medium text-gray-500">{isMac ? '⌘' : 'Ctrl'} K</kbd>
          </Button>
          <Button variant="ghost" size="icon" className="md:hidden" aria-label="Search pages" onClick={() => setPaletteOpen(true)}>
            <Search className="h-5 w-5" />
          </Button>

          {!isBranchPage && isMultiBranch && (
            <BranchSwitcher
              activeBranchId={activeBranchId}
              activeBranchName={activeBranch?.name}
              branches={branches.map((b) => ({ id: b.id, name: b.name }))}
              onChange={setActiveBranchId}
            />
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setIsNotificationOpen(true)}
            className="relative text-gray-500 hover:text-gray-800"
            aria-label="Open notifications"
          >
            <Bell className="h-5 w-5" />
            {unreadCount > 0 && <span className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-primary ring-2 ring-white" />}
          </Button>

          <AccountMenu userInfo={userInfo} initials={initials} />
        </div>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

      <NotificationsSheet
        open={isNotificationOpen}
        onOpenChange={setIsNotificationOpen}
        notifications={notifications}
        unreadCount={unreadCount}
        onMarkAllRead={markAllRead}
      />
    </header>
  );
};
