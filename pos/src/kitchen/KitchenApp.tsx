import { useEffect, useState } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { getLoggedUser } from '@ury/core';
import { ToastProvider } from '@ury/ui';
import KitchenPicker from './KitchenPicker';
import KitchenBoard from './KitchenBoard';

/**
 * Trevo Kitchen Display, served at /kitchen (and at the old /mosaic address so
 * existing kitchen tablets keep working). It is a separate entry from the cashier
 * POS: kitchen staff need a login, but no POS opening, no till and no wide screen.
 */
export const KITCHEN_BASES = ['/kitchen', '/mosaic'];

export const isKitchenPath = (path = window.location.pathname) =>
  KITCHEN_BASES.some((b) => path === b || path.startsWith(`${b}/`));

export default function KitchenApp() {
  const base = KITCHEN_BASES.find((b) => isKitchenPath() && window.location.pathname.startsWith(b)) || '/kitchen';
  const [ready, setReady] = useState(false);

  useEffect(() => {
    document.title = 'Trevo Kitchen Display';
    getLoggedUser().then((user) => {
      if (!user || user === 'Guest') {
        window.location.href = `/login?redirect-to=${encodeURIComponent(window.location.pathname)}`;
        return;
      }
      setReady(true);
    });
  }, []);

  if (!ready) {
    return <div className="flex min-h-screen items-center justify-center text-gray-500">Loading…</div>;
  }

  return (
    <>
      <ToastProvider />
      <BrowserRouter basename={base}>
        <Routes>
          <Route index element={<KitchenPicker />} />
          <Route path=":unit" element={<KitchenBoard />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </>
  );
}
