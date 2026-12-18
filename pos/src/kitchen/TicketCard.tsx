import { memo } from 'react';
import { Badge, Button, cn } from '@trevo/ui';
import { Bike, Check, Flame, MessageSquareWarning, ShieldCheck, ShoppingBag, Utensils, type LucideIcon } from 'lucide-react';
import { t } from '../i18n';
import { isCancelType, isTakeaway, itemQty, nextKitchenStep, orderNumber, tableLabel, type KitchenStep, type Kot } from './api';
import { formatClock, shortTable, splitNote, type Density } from './kitchenUtils';

/** Order type tile, the same icons and tints as the POS Orders cards. */
const KIND: Record<'dine_in' | 'take_away' | 'delivery', { icon: LucideIcon; tone: string }> = {
  dine_in: { icon: Utensils, tone: 'bg-primary-50 text-primary-700' },
  take_away: { icon: ShoppingBag, tone: 'bg-gray-100 text-gray-600' },
  delivery: { icon: Bike, tone: 'bg-gray-100 text-gray-600' },
};
/** Order type badge: dine-in in the brand tint (as on the POS Orders cards), takeaway and delivery neutral. */
const KIND_BADGE = {
  dine_in: 'border-primary-200 bg-primary-50 text-primary-700',
  take_away: 'border-gray-200 bg-gray-100 text-gray-700',
  delivery: 'border-gray-200 bg-gray-100 text-gray-700',
};

const STRIKE_KEY = (kot: string, item: string) => `${kot}_${item}_strike`;
export { STRIKE_KEY };

function Note({ text, className }: { text: string; className?: string }) {
  return (
    <p className={cn('flex items-start gap-2 font-semibold text-amber-900', className)}>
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
  /** Branch name, taken off the front of table names. */
  branch?: string;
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

function TicketCardBase({ kot: k, now, startedAt, alertMs, dailyNo, density, branch, course, busy, isStarted, fresh, onStart, strikes, onStrike, onDone, steps, onAdvance }: Props) {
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

  // Same shape as the POS Orders cards: type tile, title, caption, badges; time shows in the clock colour and the border.
  const clockTone = late ? 'text-red-600' : warn ? 'text-amber-700' : 'text-gray-900';
  const barTone = late ? 'bg-red-600' : warn ? 'bg-amber-500' : 'bg-primary';
  const typeLabel =
    k.type === 'Order Modified' ? 'Added items' : k.type === 'Duplicate' ? 'Duplicate — check with captain' : k.type;
  const kind = k.is_aggregator === 1 ? 'delivery' : isTakeaway(k) ? 'take_away' : 'dine_in';
  const Kind = KIND[kind];
  const no = `#${orderNumber(k, dailyNo)}`;
  const title = kind === 'dine_in' ? shortTable(tableLabel(k), branch) : kind === 'delivery' && k.aggregator_id ? k.aggregator_id : no;
  const caption = [kind === 'dine_in' || title !== no ? no : null, k.is_aggregator === 1 ? k.customer_name : null, k.user]
    .filter(Boolean)
    .join(' · ');
  // Without kitchen steps, Start is a one-way switch: once cooking, the badge says so and Ready takes the row.
  const cooking = steps.length === 0 && isStarted;
  const status = step ?? (cooking ? 'Cooking' : 'New');
  // A ticket in the cooking hands is easy to spot from across the kitchen: amber strip, warm card, flame chip.
  const inProgress = !cancel && (cooking || step !== null);

  return (
    <article
      className={cn(
        'flex flex-col overflow-hidden rounded-xl border bg-white shadow-xs transition-[border-color,box-shadow] duration-200',
        fresh && 'shadow-md ring-4 ring-primary/30 motion-safe:animate-pulse',
        cancel
          ? 'border-red-300'
          : late
            ? 'border-red-400 ring-1 ring-red-400'
            : inProgress
              ? 'border-amber-400 bg-gradient-to-b from-amber-50 to-white'
              : warn
                ? 'border-amber-300'
                : 'border-gray-200',
      )}
    >
      {inProgress && <div className={cn('w-full shrink-0', tv ? 'h-2' : 'h-1.5', late ? 'bg-red-600' : 'bg-amber-500')} aria-hidden />}
      <div className="flex items-start gap-3 px-4 pt-4">
        <span className={cn('flex shrink-0 items-center justify-center rounded-lg', Kind.tone, tv ? 'h-14 w-14' : 'h-12 w-12')} aria-hidden>
          <Kind.icon className={tv ? 'h-7 w-7' : 'h-6 w-6'} />
        </span>
        <div className="min-w-0 flex-1">
          <p className={cn('truncate font-bold leading-tight tracking-tight text-gray-900', tv ? 'text-[36px]' : 'text-[28px]')}>{title}</p>
          <p className={cn('line-clamp-2 break-words tabular-nums text-gray-500', tv ? 'text-base' : 'text-sm')}>{caption}</p>
        </div>
        <p className={cn('shrink-0 font-bold leading-tight tabular-nums tracking-tight', clockTone, tv ? 'text-[36px]' : 'text-[28px]')}>{formatClock(age)}</p>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 px-4 pt-3">
        <Badge variant="outline" size="lg" className={KIND_BADGE[kind]}>
          {t(`order_types.${kind}`)}
        </Badge>
        {cancel ? (
          <Badge variant="danger" size="lg">
            {typeLabel}
          </Badge>
        ) : (
          <>
            {late ? (
              // One status badge: a late ticket says so here (a plain "New" adds nothing once it is late).
              <Badge variant="danger" size="lg" className="gap-1.5 bg-red-600 text-white ring-0">
                <span>Late</span>
                {status !== 'New' && (
                  <>
                    <span aria-hidden>·</span>
                    <span>{status}</span>
                  </>
                )}
              </Badge>
            ) : (
              <Badge
                variant={status === 'New' ? 'info' : 'warning'}
                size="lg"
                className={cn(inProgress && 'gap-1.5 bg-amber-500 font-bold text-white ring-0')}
              >
                {inProgress && <Flame className="h-4 w-4" aria-hidden />}
                {status}
              </Badge>
            )}
            {k.type !== 'New Order' && (
              <Badge variant="warning" size="lg">
                {typeLabel}
              </Badge>
            )}
          </>
        )}
      </div>

      <div className="px-4 pt-3 pb-4">
        <div className="h-1.5 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100} aria-label="Time used">
          <div
            className={cn('h-full min-w-1.5 rounded-full transition-[width] duration-1000', barTone, inProgress && !late && 'motion-safe:animate-pulse')}
            style={{ width: `${pct}%` }}
          />
        </div>
      </div>

      {k.comments && (
        <Note text={k.comments} className={cn('mx-4 mb-3 rounded-lg border border-amber-300 bg-amber-50 px-3 py-2', tv ? 'text-2xl' : 'text-lg')} />
      )}

      <ul className="flex-1 divide-y divide-gray-100 border-t border-gray-100">
        {items.map((it, idx) => {
          const struck = strikes[STRIKE_KEY(k.name, it.name)];
          const dim = course !== null && it.course !== course;
          return (
            <li key={it.name} className={cn(dim && 'opacity-40')}>
              {multiCourse && (idx === 0 || items[idx - 1].course !== it.course) && (
                <p className="px-4 pt-3 pb-0.5 text-caption font-medium uppercase tracking-wide text-gray-500">{it.course || 'Other'}</p>
              )}
              <Button variant="plain" size="auto"
                type="button"
                onClick={() => onStrike(k, it.name)}
                className={cn('min-h-14 w-full items-start justify-start gap-3 rounded-none px-4 py-2.5 hover:bg-gray-50', struck && 'bg-primary-50/60 hover:bg-primary-50')}
              >
                <span
                  className={cn(
                    'flex shrink-0 items-center justify-center rounded-lg font-bold tabular-nums',
                    tv ? 'h-12 min-w-12 px-2 text-[26px]' : 'h-10 min-w-10 px-1.5 text-[21px]',
                    struck ? 'bg-primary text-white' : 'bg-gray-100 text-gray-900',
                  )}
                >
                  {itemQty(it, k.type)}
                </span>
                <span className="min-w-0 flex-1 self-center">
                  <span className={cn('font-semibold leading-snug text-gray-900', tv ? 'text-[26px]' : 'text-[21px]', struck && 'text-gray-400 line-through')}>
                    {it.item_name}
                  </span>
                  {!multiCourse && it.indicate_course === 1 && it.course && <span className="ms-2 text-sm text-gray-500">({it.course})</span>}
                  {cancel && (
                    <span className="block text-sm font-medium text-red-700">
                      was {Number(it.quantity)}, cancelled {Number(it.cancelled_qty) || 0}
                    </span>
                  )}
                  {it.comments && <Note text={it.comments} className="mt-1.5 rounded-md border border-amber-300 bg-amber-50 px-2 py-1 text-base" />}
                </span>
                {struck && <Check className="mt-2 h-6 w-6 shrink-0 text-primary" aria-hidden />}
              </Button>
            </li>
          );
        })}
      </ul>

      <div className="mt-auto flex gap-2 border-t border-gray-100 p-3">
        {!cancel && steps.length === 0 && !isStarted && (
          <Button
            type="button"
            variant="outline"
            size="lg"
            disabled={busy}
            onClick={() => onStart(k)}
            className={cn('flex-1 font-semibold', tv ? 'h-14 text-lg' : 'h-12')}
          >
            <Flame className="me-2 h-5 w-5" />
            Start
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
            className={cn('min-w-0 flex-1 px-3 font-semibold', tv ? 'h-14 text-lg' : 'h-12')}
          >
            {next.who === 'manager' ? <ShieldCheck className="me-2 h-5 w-5" /> : <Flame className="me-2 h-5 w-5" />}
            <span className="truncate">{next.action}</span>
          </Button>
        )}
        <Button
          disabled={busy || (!cancel && waitingCheck)}
          title={!cancel && waitingCheck ? 'Waiting for the manager’s check' : undefined}
          onClick={() => onDone(k)}
          variant={cancel ? 'danger' : 'default'}
          size="lg"
          className={cn('min-w-0 flex-1 px-3 font-semibold', tv ? 'h-14 text-lg' : 'h-12')}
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
