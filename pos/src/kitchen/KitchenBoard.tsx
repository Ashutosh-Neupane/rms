import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { cn, showToast, TrevoLogo } from '@ury/ui';
import {
  ArrowLeft,
  Bell,
  BellOff,
  Check,
  History,
  Maximize,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { subscribeToChannels } from '../lib/realtime';
import {
  confirmCancelledKot,
  errorText,
  fetchActiveKots,
  fetchServedKots,
  isCancelType,
  isTakeaway,
  itemQty,
  kotStartedAt,
  notifyDelay,
  orderNumber,
  recallKot,
  serveKot,
  tableLabel,
  type Kot,
} from './api';

type Filter = 'all' | 'new' | 'modified' | 'cancelled' | 'takeaway';

const FILTERS: { id: Filter; label: string; match: (k: Kot) => boolean }[] = [
  { id: 'all', label: 'All', match: () => true },
  { id: 'new', label: 'New', match: (k) => k.type === 'New Order' || k.type === 'Duplicate' },
  { id: 'modified', label: 'Added items', match: (k) => k.type === 'Order Modified' },
  { id: 'cancelled', label: 'Cancelled', match: (k) => isCancelType(k.type) },
  { id: 'takeaway', label: 'Takeaway', match: isTakeaway },
];

const STRIKE_KEY = (kot: string, item: string) => `${kot}_${item}_strike`;

function useNow(intervalMs = 15000) {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

function formatAge(ms: number) {
  const mins = Math.max(0, Math.floor(ms / 60000));
  if (mins < 60) return `${mins} min`;
  return `${Math.floor(mins / 60)} h ${mins % 60} m`;
}

export default function KitchenBoard() {
  const { unit = '' } = useParams();
  const production = decodeURIComponent(unit);

  const [kots, setKots] = useState<Kot[]>([]);
  const [branch, setBranch] = useState('');
  const [alertMins, setAlertMins] = useState<number>(15);
  const [audioOn, setAudioOn] = useState(false);
  const [audioAllowed, setAudioAllowed] = useState(false);
  const [dailyNo, setDailyNo] = useState(false);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>('all');
  const [online, setOnline] = useState(navigator.onLine);
  const [busy, setBusy] = useState<string | null>(null);
  const [showServed, setShowServed] = useState(false);
  const [served, setServed] = useState<Kot[]>([]);
  const [delayBanner, setDelayBanner] = useState<string | null>(null);
  const [strikes, setStrikes] = useState<Record<string, boolean>>({});
  const notified = useRef<Set<string>>(new Set());
  const now = useNow();

  const load = useCallback(async () => {
    try {
      const board = await fetchActiveKots();
      setBranch(board.Branch);
      setAlertMins(Number(board.kot_alert_time) || 15);
      setAudioOn(board.audio_alert === 1);
      setDailyNo(board.daily_order_number === 1);
      setKots((board.KOT || []).filter((k) => k.production === production));
    } catch (err) {
      showToast.error(errorText(err, 'Could not load kitchen orders'));
    } finally {
      setLoading(false);
    }
  }, [production]);

  useEffect(() => {
    load();
  }, [load]);

  // Restore ticked-off items (same localStorage keys the old Mosaic screen used).
  useEffect(() => {
    const next: Record<string, boolean> = {};
    kots.forEach((k) =>
      k.kot_items.forEach((i) => {
        if (localStorage.getItem(STRIKE_KEY(k.name, i.name)) === 'true') next[STRIKE_KEY(k.name, i.name)] = true;
      }),
    );
    setStrikes(next);
  }, [kots]);

  // Live updates: a new or changed KOT for this kitchen arrives on kot_update_<branch>_<unit>.
  useEffect(() => {
    if (!branch || !production) return;
    const updateChannel = `kot_update_${branch}_${production}`;
    const errorChannel = `kot_error_${branch}_${production}`;
    let disposed = false;
    const timers = new Set<ReturnType<typeof setTimeout>>();

    const onUpdate = (doc: { kot: Kot; audio_file?: string }) => {
      if (audioOn && audioAllowed && doc.audio_file) {
        new Audio(window.location.origin + doc.audio_file).play().catch(() => undefined);
      }
      // Cancellations change earlier tickets too, so reload the whole board for them.
      if (isCancelType(doc.kot.type)) {
        load();
        return;
      }
      setKots((prev) => [doc.kot, ...prev.filter((k) => k.name !== doc.kot.name)]);
    };
    const onError = (doc: { kot?: string; invoice?: string }) => {
      setDelayBanner(`Order ${String(doc.invoice || doc.kot || '').slice(-4)} is late — check with the captain`);
      const t = setTimeout(() => {
        timers.delete(t);
        if (!disposed) setDelayBanner(null);
      }, 8000);
      timers.add(t);
    };

    const offUpdate = subscribeToChannels([updateChannel], onUpdate, () => setOnline(false));
    const offError = subscribeToChannels([errorChannel], onError);
    return () => {
      disposed = true;
      timers.forEach(clearTimeout);
      timers.clear();
      offUpdate();
      offError();
    };
  }, [branch, production, audioOn, audioAllowed, load]);

  useEffect(() => {
    const up = () => {
      setOnline(true);
      load();
    };
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    // Safety net in case a realtime message is missed.
    const poll = setInterval(load, 60000);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
      clearInterval(poll);
    };
  }, [load]);

  // Tell managers once when a ticket passes the warning time.
  useEffect(() => {
    kots.forEach((k) => {
      if (isCancelType(k.type) || notified.current.has(k.name)) return;
      if (now - kotStartedAt(k) >= alertMins * 60000) {
        notified.current.add(k.name);
        notifyDelay(k.name).catch(() => undefined);
      }
    });
  }, [kots, now, alertMins]);

  const toggleStrike = (kot: string, item: string) => {
    const key = STRIKE_KEY(kot, item);
    const nextValue = !strikes[key];
    localStorage.setItem(key, JSON.stringify(nextValue));
    setStrikes((prev) => ({ ...prev, [key]: nextValue }));
  };

  const clearStrikes = (kot: string) =>
    Object.keys(localStorage)
      .filter((k) => k.startsWith(`${kot}_`))
      .forEach((k) => localStorage.removeItem(k));

  const done = async (k: Kot) => {
    setBusy(k.name);
    try {
      if (isCancelType(k.type)) {
        await confirmCancelledKot(k.name);
        showToast.success('Cancellation confirmed');
      } else {
        await serveKot(k.name);
        showToast.success(`${tableLabel(k)} — done`);
      }
      clearStrikes(k.name);
      setKots((prev) => prev.filter((x) => x.name !== k.name));
    } catch (err) {
      showToast.error(
        errorText(err, isCancelType(k.type) ? 'Only a manager can confirm a cancellation' : 'Could not mark as done'),
      );
    } finally {
      setBusy(null);
    }
  };

  const openServed = async () => {
    setShowServed(true);
    try {
      const board = await fetchServedKots();
      setServed((board.KOT || []).filter((k) => k.production === production && !isCancelType(k.type)));
    } catch (err) {
      showToast.error(errorText(err, 'Could not load served orders'));
    }
  };

  const recall = async (k: Kot) => {
    try {
      await recallKot(k.name);
      showToast.success(`${tableLabel(k)} is back on the board`);
      setServed((prev) => prev.filter((x) => x.name !== k.name));
      load();
    } catch (err) {
      showToast.error(errorText(err, 'Could not recall the order'));
    }
  };

  const counts = useMemo(
    () => Object.fromEntries(FILTERS.map((f) => [f.id, kots.filter(f.match).length])) as Record<Filter, number>,
    [kots],
  );
  const visible = useMemo(() => {
    const match = FILTERS.find((f) => f.id === filter)!.match;
    // Oldest first: the ticket waiting longest is the one to cook next.
    return kots.filter(match).sort((a, b) => kotStartedAt(a) - kotStartedAt(b));
  }, [kots, filter]);
  const lateCount = kots.filter((k) => now - kotStartedAt(k) >= alertMins * 60000).length;

  return (
    <div
      className="min-h-screen bg-gray-100"
      onClick={() => {
        if (audioOn && !audioAllowed) setAudioAllowed(true);
      }}
    >
      {/* Top bar */}
      <header className="sticky top-0 z-30 border-b border-gray-200 bg-white">
        <div className="flex items-center gap-4 px-4 py-3">
          <Link to="/" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" aria-label="All kitchens">
            <ArrowLeft className="h-5 w-5" />
          </Link>
          <TrevoLogo product="Kitchen" size="sm" className="hidden sm:inline-flex" />
          <div className="min-w-0">
            <h1 className="truncate font-display text-xl font-bold text-gray-900">{production}</h1>
            <p className="text-xs text-gray-500">
              {kots.length} open · {lateCount > 0 ? <span className="font-semibold text-red-600">{lateCount} late</span> : 'none late'}
              {' · '}late after {alertMins} min
            </p>
          </div>
          <div className="ms-auto flex items-center gap-1">
            {!online && (
              <span className="me-2 flex items-center gap-1 rounded-full bg-red-100 px-3 py-1 text-xs font-semibold text-red-700">
                <WifiOff className="h-3.5 w-3.5" /> Offline
              </span>
            )}
            <button onClick={openServed} aria-label="Recall" className="flex items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-100">
              <History className="h-4 w-4" /> <span className="hidden md:inline">Recall</span>
            </button>
            <button onClick={load} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100" aria-label="Refresh">
              <RefreshCw className="h-5 w-5" />
            </button>
            {audioOn && (
              <span className="rounded-lg p-2 text-gray-600" title={audioAllowed ? 'Sound on' : 'Tap anywhere to allow sound'}>
                {audioAllowed ? <Bell className="h-5 w-5" /> : <BellOff className="h-5 w-5 text-amber-600" />}
              </span>
            )}
            <button
              onClick={() => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen())}
              className="rounded-lg p-2 text-gray-600 hover:bg-gray-100"
              aria-label="Full screen"
            >
              <Maximize className="h-5 w-5" />
            </button>
          </div>
        </div>
        <nav className="flex gap-2 overflow-x-auto px-4 pb-3">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              onClick={() => setFilter(f.id)}
              className={cn(
                'flex shrink-0 items-center gap-2 rounded-full border px-4 py-1.5 text-sm font-medium transition-colors',
                filter === f.id ? 'border-primary bg-primary text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50',
              )}
            >
              {f.label}
              <span className={cn('rounded-full px-1.5 text-xs', filter === f.id ? 'bg-white/20' : 'bg-gray-100')}>{counts[f.id]}</span>
            </button>
          ))}
        </nav>
      </header>

      {audioOn && !audioAllowed && (
        <div className="bg-amber-100 px-4 py-2 text-center text-sm font-medium text-amber-900">
          Tap anywhere to turn on the new-order sound.
        </div>
      )}
      {delayBanner && (
        <div className="flex items-center justify-between bg-red-600 px-4 py-2 text-sm font-semibold text-white">
          {delayBanner}
          <button onClick={() => setDelayBanner(null)} aria-label="Dismiss">
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <main className="p-4">
        {loading ? (
          <p className="py-20 text-center text-gray-500">Loading orders…</p>
        ) : visible.length === 0 ? (
          <div className="py-24 text-center">
            <p className="font-display text-2xl font-bold text-gray-800">All caught up</p>
            <p className="mt-1 text-gray-500">New orders for {production} appear here by themselves.</p>
          </div>
        ) : (
          <div className="columns-1 gap-4 sm:columns-2 lg:columns-3 2xl:columns-4">
            {visible.map((k) => {
              const age = now - kotStartedAt(k);
              const late = age >= alertMins * 60000;
              const warn = !late && age >= (alertMins * 60000) / 2;
              const cancel = isCancelType(k.type);
              const items = [...k.kot_items].sort((a, b) => (a.serve_priority ?? 0) - (b.serve_priority ?? 0));
              return (
                <article
                  key={k.name}
                  className={cn(
                    'mb-4 break-inside-avoid overflow-hidden rounded-2xl border-2 bg-white shadow-sm',
                    cancel ? 'border-red-300' : late ? 'border-red-500' : warn ? 'border-amber-400' : 'border-gray-200',
                  )}
                >
                  <div
                    className={cn(
                      'flex items-start justify-between gap-3 px-4 py-3',
                      cancel
                        ? 'bg-red-50'
                        : k.type === 'Order Modified'
                          ? 'bg-amber-50'
                          : isTakeaway(k)
                            ? 'bg-sky-50'
                            : 'bg-gray-50',
                    )}
                  >
                    <div className="min-w-0">
                      <p className="truncate font-display text-2xl font-bold leading-tight text-gray-900">{tableLabel(k)}</p>
                      <p className="text-sm text-gray-600">
                        #{orderNumber(k, dailyNo)}
                        {k.user ? ` · ${k.user}` : ''}
                      </p>
                      {k.is_aggregator === 1 && (
                        <p className="text-sm font-medium text-gray-700">
                          {k.customer_name} · {k.aggregator_id}
                        </p>
                      )}
                    </div>
                    <div className="text-end">
                      <span
                        className={cn(
                          'inline-block rounded-lg px-2 py-1 text-lg font-bold tabular-nums',
                          late ? 'bg-red-600 text-white' : warn ? 'bg-amber-400 text-gray-900' : 'bg-white text-gray-800',
                        )}
                      >
                        {formatAge(age)}
                      </span>
                      <p
                        className={cn(
                          'mt-1 text-xs font-bold uppercase tracking-wide',
                          cancel ? 'text-red-700' : k.type === 'Order Modified' ? 'text-amber-700' : k.type === 'Duplicate' ? 'text-red-700' : 'text-gray-500',
                        )}
                      >
                        {k.type === 'Order Modified' ? 'Added items' : k.type === 'Duplicate' ? 'Duplicate — check with captain' : k.type}
                      </p>
                    </div>
                  </div>

                  {k.comments && <p className="border-b border-gray-100 bg-yellow-50 px-4 py-2 text-sm font-semibold text-yellow-900">Note: {k.comments}</p>}

                  <ul className="divide-y divide-gray-100">
                    {items.map((it) => {
                      const struck = strikes[STRIKE_KEY(k.name, it.name)];
                      return (
                        <li key={it.name}>
                          <button
                            onClick={() => toggleStrike(k.name, it.name)}
                            className={cn('flex w-full items-start gap-3 px-4 py-2.5 text-start', struck && 'bg-primary-50')}
                          >
                            <span className={cn('min-w-[2.25rem] rounded-md text-center text-lg font-bold tabular-nums', struck ? 'bg-primary text-white' : 'bg-gray-900 text-white')}>
                              {itemQty(it, k.type)}
                            </span>
                            <span className="flex-1">
                              <span className={cn('text-lg font-semibold text-gray-900', struck && 'text-primary-700 line-through')}>{it.item_name}</span>
                              {it.indicate_course === 1 && it.course && <span className="ms-2 text-xs text-gray-500">({it.course})</span>}
                              {cancel && <span className="block text-xs text-red-700">was {Number(it.quantity)}, cancelled {Number(it.cancelled_qty) || 0}</span>}
                              {it.comments && <span className="block text-sm font-medium text-amber-800">{it.comments}</span>}
                            </span>
                            {struck && <Check className="mt-1 h-5 w-5 text-primary" />}
                          </button>
                        </li>
                      );
                    })}
                  </ul>

                  <button
                    disabled={busy === k.name}
                    onClick={() => done(k)}
                    className={cn(
                      'flex w-full items-center justify-center gap-2 py-3 text-base font-bold text-white transition-colors disabled:opacity-60',
                      cancel ? 'bg-red-600 hover:bg-red-700' : 'bg-primary hover:bg-primary-700',
                    )}
                  >
                    {cancel ? <ShieldCheck className="h-5 w-5" /> : <Check className="h-5 w-5" />}
                    {cancel ? 'Confirm cancellation' : 'Done'}
                  </button>
                </article>
              );
            })}
          </div>
        )}
      </main>

      {/* Recall drawer */}
      {showServed && (
        <div className="fixed inset-0 z-40 flex justify-end bg-black/30" onClick={() => setShowServed(false)}>
          <aside className="flex h-full w-full max-w-md flex-col bg-white shadow-xl" onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center justify-between border-b border-gray-200 px-4 py-3">
              <div>
                <h2 className="font-display text-lg font-bold">Recently done</h2>
                <p className="text-xs text-gray-500">Last 3 hours. Recall puts an order back on the board.</p>
              </div>
              <button onClick={() => setShowServed(false)} className="rounded-lg p-2 hover:bg-gray-100" aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>
            <ul className="flex-1 divide-y divide-gray-100 overflow-y-auto">
              {served.length === 0 && <li className="p-8 text-center text-gray-500">Nothing done yet.</li>}
              {served.map((k) => (
                <li key={k.name} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="font-semibold text-gray-900">
                      {tableLabel(k)} <span className="font-normal text-gray-500">#{orderNumber(k, dailyNo)}</span>
                    </p>
                    <p className="truncate text-sm text-gray-500">{k.kot_items.map((i) => `${itemQty(i, k.type)}× ${i.item_name}`).join(', ')}</p>
                  </div>
                  <button onClick={() => recall(k)} className="flex items-center gap-1 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium hover:bg-gray-50">
                    <RotateCcw className="h-4 w-4" /> Recall
                  </button>
                </li>
              ))}
            </ul>
          </aside>
        </div>
      )}
    </div>
  );
}
