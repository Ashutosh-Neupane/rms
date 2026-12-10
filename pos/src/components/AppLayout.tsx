import { Outlet } from 'react-router-dom';
import { TooltipProvider } from '@trevo/ui';
import Header from './Header';
import Footer, { NavRail } from './Footer';
import OfflineBanner from './OfflineBanner';

const AppLayout = () => {
  return (
    <TooltipProvider delayDuration={200}>
      <div className="flex h-dvh bg-gray-50 font-inter">
        <NavRail />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header />
          <OfflineBanner />
          <main className="min-h-0 flex-1 overflow-hidden">
            <Outlet />
          </main>
          <Footer />
        </div>
      </div>
    </TooltipProvider>
  );
};

export default AppLayout;
