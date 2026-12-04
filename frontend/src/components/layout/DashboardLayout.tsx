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
export const DashboardLayout: React.FC = () => {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const location = useLocation();

  useEffect(() => setDrawerOpen(false), [location.pathname]);

  return (
    <BranchProvider>
      <div className="h-[100dvh] flex flex-col bg-background text-foreground font-inter text-sm overflow-hidden">
        <Header onMenuClick={() => setDrawerOpen(true)} />
        <div className="flex flex-1 min-h-0 overflow-hidden">
          <Sidebar mobileOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
          <main className="flex-1 p-4 pb-24 lg:p-6 lg:pb-6 overflow-y-auto min-w-0">
            <Outlet />
          </main>
        </div>
        <BottomNav onMore={() => setDrawerOpen(true)} />
      </div>
    </BranchProvider>
  );
};

export default DashboardLayout;
