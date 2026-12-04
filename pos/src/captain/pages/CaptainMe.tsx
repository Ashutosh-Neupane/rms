import { useState } from 'react';
import { LogOut } from 'lucide-react';
import { Button, showToast } from '@ury/ui';
import { logout } from '@ury/core';
import { useCaptainContext } from '../hooks/useCaptainContext';

/** "Me" tab: who is signed in, which branch, and logout. */
export default function CaptainMe() {
  const { user, branch, roles, context } = useCaptainContext();
  const [busy, setBusy] = useState(false);

  const handleLogout = async () => {
    setBusy(true);
    try {
      await logout();
      window.location.assign('/login');
    } catch {
      showToast.error('Failed to log out.');
      setBusy(false);
    }
  };

  const rows: Array<[string, string]> = [
    ['User', user?.name ?? '-'],
    ['Branch', branch ?? '-'],
    ['POS profile', context?.pos_profile?.name ?? '-'],
    ['Roles', roles.length ? roles.slice(0, 4).join(', ') : '-'],
  ];

  return (
    <div className="flex flex-1 flex-col">
      <div className="sticky top-0 z-10 border-b border-gray-200 bg-white p-3">
        <h1 className="text-lg font-bold text-gray-900">Me</h1>
      </div>
      <div className="space-y-4 p-3">
        <dl className="divide-y divide-gray-100 rounded-xl border border-gray-200 bg-white">
          {rows.map(([k, v]) => (
            <div key={k} className="flex items-start justify-between gap-4 px-4 py-3">
              <dt className="text-sm text-gray-500">{k}</dt>
              <dd className="break-all text-right text-sm font-medium text-gray-900">{v}</dd>
            </div>
          ))}
        </dl>
        <Button variant="outline" className="h-12 w-full text-red-600" onClick={handleLogout} disabled={busy}>
          <LogOut className="me-2 h-4 w-4" />
          Log out
        </Button>
      </div>
    </div>
  );
}
