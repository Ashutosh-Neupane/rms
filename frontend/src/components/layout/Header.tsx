import React, { useState, useRef, useEffect, useCallback } from 'react';
import { useNavigate, Link, useLocation } from 'react-router-dom';
import { useBranchContext } from '../../context/BranchContext';
import { logout, call, getLoggedUser, getUserRoles } from '@ury/core';
import {
  TrevoLogo,
  Avatar,
  AvatarFallback,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  Button,
} from '@ury/ui';
import { CommandPalette } from './CommandPalette';
import { crumbsFor } from './nav';
import { reportsRegistry } from '../../pages/Reports/reportsRegistry';
import {
  Bell,
  ChevronDown,
  X,
  CheckCircle2,
  AlertTriangle,
  Info,
  LogOut,
  Settings,
  Store,
  Building2,
  Check,
  RefreshCw,
  Menu as MenuIcon,
  Search,
  ChevronRight,
  Monitor,
} from 'lucide-react';

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  timestamp: string;
  type: 'info' | 'warning' | 'success';
  read: boolean;
}

interface NotificationRecord {
  name: string;
  subject?: string | null;
  email_content?: string | null;
  creation?: string | null;
  read?: boolean | 0 | 1;
}



export const Header: React.FC<{ onMenuClick?: () => void }> = ({ onMenuClick }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const isBranchPage = location.pathname === '/branch' || location.pathname.startsWith('/branch/');
  const { activeBranchId, setActiveBranchId, branches, activeBranch, isMultiBranch } = useBranchContext();

  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [isBranchDropdownOpen, setIsBranchDropdownOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [userInfo, setUserInfo] = useState({ fullName: 'Admin User', email: '' });

  const branchMenuRef = useRef<HTMLDivElement>(null);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const handleClickOutside = useCallback((event: MouseEvent) => {
    if (branchMenuRef.current && !branchMenuRef.current.contains(event.target as Node)) {
      setIsBranchDropdownOpen(false);
    }
  }, []);

  useEffect(() => {
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [handleClickOutside]);

  useEffect(() => {
    const fetchUser = async () => {
      try {
        const userId = await getLoggedUser();
        if (userId) {
          const roles = await getUserRoles(userId);
          setUserInfo({
            fullName: roles.full_name || 'Admin User',
            email: userId
          });
        }
      } catch (e) {
        console.error('Failed to fetch user', e);
      }
    };
    fetchUser();
  }, []);

  useEffect(() => {
    const fetchNotifications = async () => {
      try {
        const res = await call<{ message?: NotificationRecord[] }>('frappe.client.get_list', {
          doctype: 'Notification Log',
          fields: ['name', 'subject', 'email_content', 'creation', 'read'],
          limit_page_length: 5
        });
        if (res && res.message) {
          const mapped: NotificationItem[] = res.message.map((n) => ({
            id: n.name,
            title: n.subject || 'Notification',
            message: n.email_content || '',
            timestamp: n.creation || '',
            type: 'info',
            read: !!n.read
          }));
          setNotifications(mapped);
        }
      } catch (e) {
        console.error('Failed to fetch notifications', e);
      }
    };
    fetchNotifications();
  }, []);

  const handleMarkAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  const handleClearCache = () => {
    // Clear all local storage
    localStorage.clear();
    // Clear all session storage
    sessionStorage.clear();
    // Reload the page
    window.location.reload();
  };

  const handleLogout = async () => {
    try {
      await logout();
    } catch {
      // Ignore logout errors
    } finally {
      window.location.href = '/login?redirect-to=%2Fpos';
    }
  };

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

          {/* Branch switcher: only for sites with more than one branch */}
          {!isBranchPage && isMultiBranch && (
            <div className="relative" ref={branchMenuRef}>
              <Button
                type="button"
                variant="plain"
                onClick={() => setIsBranchDropdownOpen(!isBranchDropdownOpen)}
                aria-haspopup="menu"
                aria-expanded={isBranchDropdownOpen}
                className="h-11 gap-2 border border-primary-200 bg-primary-50 px-3 font-medium text-primary-800 hover:bg-primary-100/70"
              >
                <Building2 className="h-4 w-4" />
                <span className="max-w-[110px] truncate sm:max-w-[160px]">
                  {activeBranchId === 'all' ? 'All branches' : activeBranch?.name || 'Select branch'}
                </span>
                <ChevronDown className={`h-4 w-4 transition-transform ${isBranchDropdownOpen ? 'rotate-180' : ''}`} />
              </Button>
              {isBranchDropdownOpen && (
                <div className="absolute right-0 z-50 mt-2 w-64 rounded-xl border border-gray-200 bg-white py-1.5 shadow-lg">
                  <div className="px-3 py-1.5 text-xs font-semibold uppercase tracking-wider text-gray-400">Active branch</div>
                  {[{ id: 'all', name: 'All branches' }, ...branches.map((b) => ({ id: b.id, name: b.name }))].map((b) => (
                    <Button
                      key={b.id}
                      type="button"
                      variant="plain"
                      size="auto"
                      onClick={() => {
                        setActiveBranchId(b.id);
                        setIsBranchDropdownOpen(false);
                      }}
                      className={`min-h-11 w-full justify-between rounded-none px-3 py-2 text-left text-sm ${
                        activeBranchId === b.id ? 'bg-primary-50 font-semibold text-primary-800' : 'text-gray-700 hover:bg-gray-50'
                      }`}
                    >
                      <span className="flex items-center gap-2 truncate">
                        {b.id === 'all' && <Store className="h-4 w-4" />}
                        <span className="truncate">{b.name}</span>
                      </span>
                      {activeBranchId === b.id && <Check className="h-4 w-4 shrink-0 text-primary" />}
                    </Button>
                  ))}
                </div>
              )}
            </div>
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

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="auto"
                className="min-h-11 min-w-11 gap-2 p-1"
                aria-label="Account menu"
              >
                <Avatar className="h-8 w-8">
                  <AvatarFallback>{initials || 'U'}</AvatarFallback>
                </Avatar>
                <span className="hidden max-w-[140px] truncate text-sm font-medium text-gray-700 md:inline">{userInfo.fullName}</span>
                <ChevronDown className="hidden h-4 w-4 text-gray-400 md:block" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="font-normal">
                <p className="truncate text-sm font-semibold text-gray-900">{userInfo.fullName}</p>
                <p className="truncate text-xs text-gray-500">{userInfo.email}</p>
              </DropdownMenuLabel>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => navigate('/settings')}>
                <Settings className="h-4 w-4" /> Settings
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={() => window.open('/app', '_blank', 'noopener,noreferrer')}>
                <Monitor className="h-4 w-4" /> Frappe Desk
              </DropdownMenuItem>
              <DropdownMenuItem onSelect={handleClearCache}>
                <RefreshCw className="h-4 w-4" /> Clear cache
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              <DropdownMenuItem destructive onSelect={handleLogout}>
                <LogOut className="h-4 w-4" /> Log out
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>
      <CommandPalette open={paletteOpen} onOpenChange={setPaletteOpen} />

      {/* Notifications Slide-over Drawer */}
      {isNotificationOpen && (
        <div className="fixed inset-0 z-50 overflow-hidden">
          <div
            className="absolute inset-0 bg-gray-900/30 backdrop-blur-xs transition-opacity"
            onClick={() => setIsNotificationOpen(false)}
          />

          <div className="fixed inset-y-0 right-0 pl-10 max-w-full flex">
            <div className="w-screen max-w-md bg-white shadow-2xl flex flex-col border-l border-gray-200">
              {/* Drawer Header */}
              <div className="p-4 border-b border-gray-200 flex items-center justify-between bg-gray-50">
                <div className="flex items-center space-x-2">
                  <Bell className="w-5 h-5 text-primary" />
                  <h2 className="text-base font-semibold text-gray-900">Notifications</h2>
                  {unreadCount > 0 && (
                    <span className="px-2 py-0.5 text-xs font-bold bg-primary text-white rounded-full">
                      {unreadCount}
                    </span>
                  )}
                </div>

                <div className="flex items-center space-x-2">
                  {unreadCount > 0 && (
                    <Button type="button" variant="link" size="sm" onClick={handleMarkAllRead} className="text-xs">
                      Mark all read
                    </Button>
                  )}
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    onClick={() => setIsNotificationOpen(false)}
                    className="-me-2 text-gray-400 hover:text-gray-600"
                    aria-label="Close notifications"
                  >
                    <X className="w-5 h-5" />
                  </Button>
                </div>
              </div>

              {/* Drawer List */}
              <div className="flex-1 overflow-y-auto divide-y divide-gray-100">
                {notifications.length === 0 ? (
                  <div className="p-8 text-center text-gray-500">
                    No new notifications
                  </div>
                ) : (
                  notifications.map((item) => (
                    <div
                      key={item.id}
                      className={`p-4 transition-colors ${
                        item.read ? 'bg-white' : 'bg-blue-50/40'
                      }`}
                    >
                      <div className="flex items-start space-x-3">
                        <div className="mt-0.5">
                          {item.type === 'info' && <Info className="w-5 h-5 text-blue-500" />}
                          {item.type === 'warning' && <AlertTriangle className="w-5 h-5 text-amber-500" />}
                          {item.type === 'success' && <CheckCircle2 className="w-5 h-5 text-emerald-500" />}
                        </div>

                        <div className="flex-1">
                          <div className="flex items-center justify-between">
                            <p className="text-sm font-semibold text-gray-900">{item.title}</p>
                            <span className="text-xs text-gray-400">{item.timestamp}</span>
                          </div>
                          <p className="text-xs text-gray-600 mt-1">{item.message}</p>
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>
      )}
    </header>
  );
};
