import { memo } from 'react';
import { Button, cn } from '@trevo/ui';
import { Check, Flame, MessageSquareWarning, ShieldCheck } from 'lucide-react';
import { isCancelType, isTakeaway, itemQty, nextKitchenStep, orderNumber, tableLabel, type KitchenStep, type Kot } from './api';
import { formatClock, splitNote, type Density } from './kitchenUtils';

const STRIKE_KEY = (kot: string, item: string) => `${kot}_${item}_strike`;
export { STRIKE_KEY };

function Note({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn('flex items-start gap-2 font-bold text-amber-900', className)}>
      <MessageSquareWarning className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden />
      <span>
        {splitNote(text).map((p, i) =>
          p.alert ? (
            <mark key={i} className="bg-transparent font-extrabold uppercase text-red-600">
              {p.text}
            </mark>
          ) : (
            <span key={i}>{p.text}</span>
          ),
        )}
      </span>
    </p>
  );
}

interface Props {
  kot: Kot;
  now: number;
  startedAt: number;
  alertMs: number;
  dailyNo: boolean;
  density: Density;
  course: string | null;
  busy: boolean;
  isStarted: boolean;
  fresh: boolean;
  onStart: (kot: Kot) => void;
  strikes: Record<string, boolean>;
  onStrike: (kot: Kot, item: string) => void;
  onDone: (kot: Kot) => void;
  /** Kitchen steps between Ordered and Ready (Frappe Workflow); empty for a counter or cafe. */
  steps: KitchenStep[];
  onAdvance: (kot: Kot) => void;
}

function TicketCardBase({ kot: k, now, startedAt, alertMs, dailyNo, density, course, busy, isStarted, fresh, onStart, strikes, onStrike, onDone, steps, onAdvance }: Props) {
  const tv = density === 'tv';
  const age = now - startedAt;
  const late = age >= alertMs;
  const warn = !late && age >= alertMs / 2;
  const cancel = isCancelType(k.type);
  const pct = Math.min(100, Math.round((age / alertMs) * 100));
  const items = [...k.kot_items].sort((a, b) => (a.serve_priority ?? 0) - (b.serve_priority ?? 0));
  const multiCourse = new Set(items.map((i) => i.course || '')).size > 1;
  const next = steps.length ? nextKitchenStep(k, steps) : null;
  const step = steps.length && k.workflow_state && k.workflow_state !== 'Ordered' ? k.workflow_state : null;
  // Ready waits for a manager's check (the server says so too); kitchen steps nobody tapped may be skipped.
  const waitingCheck = next !== null && steps.slice(steps.indexOf(next)).some((s) => s.who === 'manager');

  const headTone = cancel
    ? 'bg-red-100 text-red-900'
    : late
      ? 'animate-pulse bg-red-600 text-white'
      : warn
        ? 'bg-amber-300 text-gray-900'
        : 'bg-gray-100 text-gray-900';
  const barTone = late ? 'bg-red-600' : warn ? 'bg-amber-500' : 'bg-primary';
  const typeLabel =
    k.type === 'Order Modified' ? 'Added items' : k.type === 'Duplicate' ? 'Duplicate — check with captain' : k.type;

  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border-2 bg-white shadow-xs transition-shadow duration-150',
        fresh && 'animate-pulse shadow-lg ring-4 ring-primary/50',
        cancel ? 'border-red-400' : late ? 'border-red-500' : warn ? 'border-amber-400' : 'border-gray-200',
      )}
    >
      <div className={cn('flex items-start justify-between gap-3 px-4 py-3', headTone)}>
        <div className="min-w-0">
          <p className={cn('truncate font-display font-extrabold leading-tight', tv ? 'text-[40px]' : 'text-[32px]')}>
            {tableLabel(k)}
          </p>
          <p className={cn('font-medium opacity-80', tv ? 'text-lg' : 'text-sm')}>
            #{orderNumber(k, dailyNo)}
            {isTakeaway(k) ? '' : ' · Dine in'}
            {k.user ? ` · ${k.user}` : ''}
          </p>
          {k.is_aggregator === 1 && (
            <p className="text-sm font-semibold">
              {k.customer_name} · {k.aggregator_id}
            </p>
          )}
        </div>
        <div className="shrink-0 text-end">
          <p className={cn('font-bold tabular-nums leading-none', tv ? 'text-[40px]' : 'text-[32px]')}>{formatClock(age)}</p>
          <p className="mt-1 text-xs font-extrabold uppercase tracking-wide">{typeLabel}</p>
          {step && <p className="mt-1 inline-block rounded-full bg-white/80 px-2 py-0.5 text-xs font-bold text-gray-900">{step}</p>}
        </div>
      </div>
      <div className="h-2 bg-gray-200" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Time used">
        <div className={cn('h-full transition-[width] duration-1000', barTone)} style={{ width: `${pct}%` }} />
      </div>

      {k.comments && <Note text={k.comments} className={cn('border-b border-amber-200 bg-amber-100 px-4 py-2', tv ? 'text-2xl' : 'text-xl')} />}

      <ul className="divide-y divide-gray-100">
        {items.map((it, idx) => {
          const struck = strikes[STRIKE_KEY(k.name, it.name)];
          const dim = course !== null && it.course !== course;
          return (
            <li key={it.name} className={cn(dim && 'opacity-40')}>
              {multiCourse && (idx === 0 || items[idx - 1].course !== it.course) && (
                <p className="bg-gray-50 px-4 py-1 text-xs font-bold uppercase tracking-wide text-gray-500">{it.course || 'Other'}</p>
              )}
              <Button variant="plain" size="auto"
                type="button"
                onClick={() => onStrike(k, it.name)}
                className={cn('min-h-12 w-full items-start justify-start gap-3 rounded-none px-4 py-2.5', struck && 'bg-primary-50')}
              >
                <span
                  className={cn(
                    'min-w-[2.75rem] rounded-md px-1 text-center font-extrabold tabular-nums',
                    tv ? 'text-[28px]' : 'text-[22px]',
                    struck ? 'bg-primary text-white' : 'bg-gray-900 text-white',
                  )}
                >
                  {itemQty(it, k.type)}
                </span>
                <span className="flex-1">
                  <span className={cn('font-semibold text-gray-900', tv ? 'text-[28px]' : 'text-[22px]', struck && 'text-primary-700 line-through')}>
                    {it.item_name}
                  </span>
                  {!multiCourse && it.indicate_course === 1 && it.course && <span className="ms-2 text-sm text-gray-500">({it.course})</span>}
                  {cancel && (
                    <span className="block text-sm text-red-700">
                      was {Number(it.quantity)}, cancelled {Number(it.cancelled_qty) || 0}
                    </span>
                  )}
                  {it.comments && <Note text={it.comments} className="mt-1 rounded-md bg-amber-100 px-2 py-1 text-lg" />}
                </span>
                {struck && <Check className="mt-1 h-6 w-6 shrink-0 text-primary" aria-hidden />}
              </Button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto flex">
        {!cancel && steps.length === 0 && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={busy || isStarted}
            onClick={() => onStart(k)}
            className="h-14 flex-1 rounded-none border-0 border-t border-e text-lg font-bold"
          >
            <Flame className="me-2 h-5 w-5" />
            {isStarted ? 'Cooking' : 'Start'}
          </Button>
        )}
        {!cancel && next && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={() => onAdvance(k)}
            title={next.who === 'manager' ? 'A manager approves this step' : undefined}
            className="h-14 flex-1 rounded-none border-0 border-t border-e text-lg font-bold"
          >
            {next.who === 'manager' ? <ShieldCheck className="me-2 h-5 w-5" /> : <Flame className="me-2 h-5 w-5" />}
            <span className="truncate">{next.action}</span>
          </Button>
        )}
        {!cancel && steps.length > 0 && !next && step && (
          <span className="flex h-14 flex-1 items-center justify-center border-t border-e text-base font-semibold text-gray-600">{step}</span>
        )}
        <Button
          disabled={busy || (!cancel && waitingCheck)}
          title={!cancel && waitingCheck ? 'Waiting for the manager’s check' : undefined}
          onClick={() => onDone(k)}
          variant={cancel ? 'danger' : 'default'}
          size="lg"
          className="h-14 flex-[1.4] rounded-none text-lg font-bold"
        >
          {cancel ? <ShieldCheck className="me-2 h-5 w-5" /> : <Check className="me-2 h-5 w-5" />}
          {cancel ? 'Confirm cancellation' : 'Ready'}
        </Button>
      </div>
    </article>
  );
}

const TicketCard = memo(TicketCardBase);
export default TicketCard;
