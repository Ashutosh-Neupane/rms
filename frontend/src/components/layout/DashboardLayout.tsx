import React, { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { BranchProvider } from '../../context/BranchContext';
import { Header } from './Header';
import { Sidebar } from './Sidebar';
import { BottomNav } from './BottomNav';

/**
 * App shell. Desktop (lg+): header + fixed sidebar. Phone/tablet: compact header,
 * sidebar opens as a drawer from the menu button, and a bottom tab bar holds the
 * screens used most (the RestroX mobile pattern).
 */
const DashboardLayout: React.FC = () => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  return (
    <BranchProvider>
      <div className="flex h-[100dvh] overflow-hidden bg-zinc-50 font-inter text-sm text-foreground">
        <Sidebar mobileOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header onMenuClick={() => setDrawerOpen(true)} />
          <main className="min-w-0 flex-1 overflow-y-auto p-4 pb-24 lg:p-6 lg:pb-6">
            {/* Each new page fades and rises in (220ms; off for reduced motion). Keyed on the path so
                filters and query changes on the same page do not replay it. */}
            <div key={location.pathname} className="enter-fade">
              <Outlet />
            </div>
          </main>
        </div>
        <BottomNav onMore={() => setDrawerOpen(true)} />
      </div>
    </BranchProvider>
  );
};

export default DashboardLayout;
