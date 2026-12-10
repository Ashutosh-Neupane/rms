import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { cn, showToast, TrevoLogo } from '@trevo/ui';
import { ChefHat, ChevronRight } from 'lucide-react';
import { PREF_KEYS, readPref } from './kitchenUtils';
import KitchenBoard from './KitchenBoard';
import { errorText, fetchActiveKots, fetchProductionUnits, kotStartedAt, type Kot, type ProductionUnit } from './api';

/** Same frame as the board header, shown while we work out which kitchen to open. */
function KitchenLoader() {
  return (
    <div className="min-h-screen bg-gray-100" role="status" aria-live="polite">
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="flex items-center gap-3 px-4 py-2">
          <TrevoLogo product="Kitchen" size="sm" className="hidden lg:inline-flex" />
          <div className="h-8 w-48 animate-pulse rounded bg-gray-200" />
        </div>
      </header>
      <main className="p-4">
        <p className="py-20 text-center text-gray-500">Loading orders…</p>
      </main>
    </div>
  );
}

/**
 * Route for /kitchen and /kitchen/<unit>. Opens the board straight away when the kitchen is known:
 * the only kitchen, or the one used last time. The picker is only shown when there is a real choice
 * to make (first visit with several kitchens) or when the user taps "Switch kitchen" on the board.
 * The URL is rewritten with replace, and the board is rendered in the same element, so nothing flashes.
 */
export default function KitchenPicker() {
  const { unit: unitParam } = useParams();
  const [units, setUnits] = useState<ProductionUnit[]>([]);
  const [kots, setKots] = useState<Kot[]>([]);
  const [alertMins, setAlertMins] = useState(15);
  const [loading, setLoading] = useState(true);
  const location = useLocation();
  const navigate = useNavigate();
  const wantsPicker = Boolean((location.state as { pick?: boolean } | null)?.pick) && !unitParam;

  useEffect(() => {
    Promise.all([fetchProductionUnits(), wantsPicker ? fetchActiveKots().catch(() => null) : Promise.resolve(null)])
      .then(([u, board]) => {
        setUnits(u);
        if (board) {
          setKots(board.KOT || []);
          setAlertMins(Number(board.kot_alert_time) || 15);
        }
      })
      .catch((err) => showToast.error(errorText(err, 'Could not load kitchens')))
      .finally(() => setLoading(false));
  }, [wantsPicker]);

  const usable = units.filter((u) => u.disable !== 1);
  const last = readPref(PREF_KEYS.lastUnit, '');
  const resolved = wantsPicker
    ? null
    : (usable.find((u) => u.name === last) ?? (usable.length === 1 ? usable[0] : null))?.name ?? null;
  const target = unitParam ?? resolved;

  useEffect(() => {
    if (!unitParam && resolved) navigate(`/${encodeURIComponent(resolved)}`, { replace: true });
  }, [unitParam, resolved, navigate]);

  if (target) return <KitchenBoard unit={target} canSwitch={!loading && usable.length > 1} />;
  if (loading) return <KitchenLoader />;

  const now = Date.now();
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
