import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation } from 'react-router-dom';
import { cn, showToast, TrevoLogo } from '@ury/ui';
import { ChefHat, ChevronRight } from 'lucide-react';
import { PREF_KEYS, readPref } from './kitchenUtils';
import { errorText, fetchActiveKots, fetchProductionUnits, kotStartedAt, type Kot, type ProductionUnit } from './api';

/** First screen of /kitchen: pick which kitchen (production unit) this screen shows. */
export default function KitchenPicker() {
  const [units, setUnits] = useState<ProductionUnit[]>([]);
  const [kots, setKots] = useState<Kot[]>([]);
  const [alertMins, setAlertMins] = useState(15);
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const wantsPicker = Boolean((location.state as { pick?: boolean } | null)?.pick);

  useEffect(() => {
    Promise.all([fetchProductionUnits(), fetchActiveKots().catch(() => null)])
      .then(([u, board]) => {
        setUnits(u);
        if (board) {
          setKots(board.KOT || []);
          setAlertMins(Number(board.kot_alert_time) || 15);
        }
      })
      .catch((err) => showToast.error(errorText(err, 'Could not load kitchens')))
      .finally(() => setLoading(false));
  }, []);

  const now = Date.now();
  const usable = units.filter((u) => u.disable !== 1);
  const last = readPref(PREF_KEYS.lastUnit, '');
  // One kitchen, or the one used last time: open it straight away (unless the user came back to choose).
  const autoOpen = !loading && !wantsPicker ? (usable.find((u) => u.name === last) ?? (usable.length === 1 ? usable[0] : null)) : null;
  if (autoOpen) return <Navigate to={`/${encodeURIComponent(autoOpen.name)}`} replace />;

  return (
    <div className="min-h-screen bg-gray-100">
      <header className="border-b border-gray-200 bg-white px-6 py-4">
        <TrevoLogo product="Kitchen Display" />
      </header>
      <main className="mx-auto max-w-4xl p-6">
        <h1 className="font-display text-2xl font-bold text-gray-900">Which kitchen is this screen for?</h1>
        <p className="mt-1 text-gray-600">Each kitchen only sees the dishes it cooks. You can bookmark the page after choosing.</p>

        {loading ? (
          <p className="py-16 text-center text-gray-500">Loading…</p>
        ) : units.length === 0 ? (
          <div className="mt-8 rounded-2xl border border-dashed border-gray-300 bg-white p-8 text-center text-gray-600">
            No kitchens are set up yet. Add one in Trevo Restaurant → Settings → Kitchens.
          </div>
        ) : (
          <ul className="mt-6 grid gap-4 sm:grid-cols-2">
            {units.map((u) => {
              const mine = kots.filter((k) => k.production === u.name);
              const late = mine.filter((k) => now - kotStartedAt(k) >= alertMins * 60000).length;
              const disabled = u.disable === 1;
              return (
                <li key={u.name}>
                  <Link
                    to={disabled ? '#' : `/${encodeURIComponent(u.name)}`}
                    aria-disabled={disabled}
                    className={cn(
                      'flex min-h-12 items-center gap-4 rounded-2xl border border-gray-200 bg-white p-5 shadow-sm transition hover:border-primary hover:shadow-md',
                      disabled && 'pointer-events-none opacity-50',
                    )}
                  >
                    <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-primary-50 text-primary">
                      <ChefHat className="h-6 w-6" />
                    </span>
                    <span className="flex-1">
                      <span className="block font-display text-lg font-bold text-gray-900">{u.name}{u.name === last && <span className="ms-2 text-xs font-semibold text-primary">Last used</span>}</span>
                      <span className="text-sm text-gray-500">
                        {disabled ? 'Turned off' : `${mine.length} open order${mine.length === 1 ? '' : 's'}`}
                        {late > 0 && <span className="font-semibold text-red-600"> · {late} late</span>}
                      </span>
                    </span>
                    <ChevronRight className="h-5 w-5 text-gray-400" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </main>
    </div>
  );
}
