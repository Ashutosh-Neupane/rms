import { useBranchContext } from '../../context/BranchContext';
import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, Input, PageHeader, cn } from '@trevo/ui';
import { useAuth } from '../../store/useAuth';
import {
  ArrowLeft,
  Building2,
  FileSpreadsheet,
  ListChecks,
  Map,
  ChefHat,
  ChevronDown,
  Download,
  Percent,
  Moon,
  ChevronRight,
  CreditCard,
  ExternalLink,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Users,
  UtensilsCrossed,
  Tag,
  Gift,
  Route,
  Search,
  Sparkles,
  type LucideIcon,
} from 'lucide-react';

interface SettingLink {
  title: string;
  hint: string;
  to: string;
  icon: LucideIcon;
  /** Opens Frappe Desk in a new tab instead of a page here. */
  desk?: boolean;
}

interface SettingGroup {
  title: string;
  text: string;
  /** Tailwind classes for the icon tile, one colour per group. */
  tone: string;
  items: SettingLink[];
}

/** Everyday settings, grouped the way an owner thinks about the restaurant. */
const GROUPS: SettingGroup[] = [
  {
    title: 'Your restaurant',
    text: 'Who you are and where guests sit',
    tone: 'bg-primary-50 text-primary-700',
    items: [
      { title: 'Restaurant & branches', hint: 'Name, address, logo, branches', to: '/branch', icon: Building2 },
      { title: 'Menu', hint: 'Dishes, prices, photos, variants', to: '/menu', icon: UtensilsCrossed },
      { title: 'Import menu', hint: 'Add many dishes from a spreadsheet', to: '/settings/import-menu', icon: FileSpreadsheet },
      { title: 'Rooms & floors', hint: 'Dining areas your tables sit in', to: '/room', icon: Map },
      { title: 'Staff', hint: 'Your team, their roles and who sees what', to: '/user', icon: Users },
    ],
  },
  {
    title: 'Money',
    text: 'Bills, ways to pay and tax',
    tone: 'bg-emerald-50 text-emerald-700',
    items: [
      { title: 'Billing counters', hint: 'Counters, bill timing, discounts', to: '/pos-profile', icon: SlidersHorizontal },
      { title: 'Payments', hint: 'Fonepay, eSewa, card, pay later', to: '/settings/payments', icon: CreditCard },
      { title: 'Tax (VAT)', hint: 'Rate, included or added, or off', to: '/settings/tax', icon: Percent },
      { title: 'Day end', hint: 'When your business day finishes', to: '/settings/day-end', icon: Moon },
    ],
  },
  {
    title: 'Guests',
    text: 'Bring them back',
    tone: 'bg-amber-50 text-amber-700',
    items: [
      { title: 'Offers', hint: 'Buy 1 get 1, happy hour, festival deals', to: '/settings/offers', icon: Tag },
      { title: 'Guest points', hint: 'Regulars collect points and spend them', to: '/settings/guest-points', icon: Gift },
      { title: 'QR menu', hint: 'Menu QR and table cards', to: '/qr-codes', icon: QrCode },
      { title: 'Guest ordering', hint: 'Rules for orders from the table QR', to: '/settings/guest-ordering', icon: QrCode },
    ],
  },
  {
    title: 'Kitchen & service',
    text: 'How an order travels',
    tone: 'bg-sky-50 text-sky-700',
    items: [
      { title: 'Kitchens & printers', hint: 'Which dishes go to which kitchen', to: '/production-unit', icon: ChefHat },
      { title: 'Kitchen to table', hint: 'Kitchen steps for a cafe, restaurant, hotel or takeaway', to: '/settings/workflow', icon: Route },
    ],
  },
  {
    title: 'Getting started',
    text: 'Install and try things out',
    tone: 'bg-violet-50 text-violet-700',
    items: [
      { title: 'First-day guide', hint: 'Five steps from a new Trevo to your first day', to: '/settings/start', icon: Route },
      { title: 'Ready to open?', hint: 'What is still missing before a real day', to: '/settings/ready', icon: ListChecks },
      { title: 'Install the app', hint: 'Put Trevo on a phone or computer', to: '/settings/install', icon: Download },
      { title: 'Sample restaurant', hint: 'A starter menu to try, removable any time', to: '/settings/sample', icon: Sparkles },
    ],
  },
];

/** Rarely needed; kept out of the way so the page stays simple. */
const ADVANCED: SettingLink[] = [
  { title: 'Delivery apps', hint: 'Foodmandu, Pathao and other aggregators', to: '/aggregator', icon: Store },
  { title: 'Report access', hint: 'Who may open financial reports', to: '/settings/report-access', icon: ShieldCheck },
  { title: 'Fonepay payment log', hint: 'Every Fonepay QR and its status', to: '/desk/trevo-fonepay-payment', icon: CreditCard, desk: true },
  { title: 'POS settings (Desk)', hint: 'ERPNext POS Settings', to: '/desk/pos-settings', icon: SlidersHorizontal, desk: true },
];

export const SettingsHeader: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <div>
    <Link to="/settings" className="inline-flex min-h-11 items-center gap-1 text-sm text-muted-foreground hover:text-primary-700 sm:mb-2 sm:min-h-0 [@media(pointer:coarse)]:min-h-11">
      <ArrowLeft className="h-3.5 w-3.5" /> Settings
    </Link>
    <h1 className="text-title text-foreground">{title}</h1>
    {subtitle && <p className="mt-1 text-body text-muted-foreground">{subtitle}</p>}
  </div>
);

function Tile({ s, tone }: { s: SettingLink; tone: string }) {
  const Icon = s.icon;
  const body = (
    <>
      <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', tone)}>
        <Icon className="h-5 w-5" aria-hidden="true" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">{s.title}</span>
        <span className="block text-body text-muted-foreground">{s.hint}</span>
      </span>
      {s.desk ? (
        <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      ) : (
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-150 ease-out group-hover:translate-x-0.5 rtl:rotate-180 rtl:group-hover:-translate-x-0.5" aria-hidden="true" />
      )}
    </>
  );
  // Phones: rows of one grouped list (like a phone's own settings). From `sm` up: separate tiles.
  const cls = cn(
    'group flex min-h-[4.5rem] min-w-0 items-center gap-3.5 bg-card p-4 transition-[border-color,box-shadow,background-color,transform] duration-150 ease-out',
    'active:bg-muted focus-visible:outline-none focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-primary/20',
    'sm:rounded-xl sm:border sm:border-border sm:shadow-xs sm:hover:border-primary-200 sm:hover:shadow-sm sm:active:scale-[0.99]'
  );
  return s.desk ? (
    <a href={s.to} target="_blank" rel="noopener noreferrer" className={cls}>
      {body}
    </a>
  ) : (
    <Link to={s.to} className={cls}>
      {body}
    </Link>
  );
}

/** One card with dividers on phones; a grid of tiles from `sm` up. */
const TILE_GRID =
  'grid divide-y divide-border overflow-hidden rounded-xl border border-border bg-card shadow-xs sm:grid-cols-2 sm:gap-3 sm:divide-y-0 sm:overflow-visible sm:rounded-none sm:border-0 sm:bg-transparent sm:shadow-none xl:grid-cols-3';

function Section({ group }: { group: SettingGroup }) {
  return (
    <section aria-labelledby={`settings-${group.title}`} className="space-y-3">
      <div>
        <h2 id={`settings-${group.title}`} className="text-base font-semibold text-foreground">
          {group.title}
        </h2>
        <p className="text-body text-muted-foreground">{group.text}</p>
      </div>
      <div className={TILE_GRID}>
        {group.items.map((s) => (
          <Tile key={s.to} s={s} tone={group.tone} />
        ))}
      </div>
    </section>
  );
}

export const SettingsHome: React.FC = () => {
  const [advanced, setAdvanced] = useState(false);
  const [query, setQuery] = useState('');
  const { isMultiBranch } = useBranchContext();
  // Desk pages are for the system administrator, not for restaurant staff.
  const { roles } = useAuth();
  const advancedItems = ADVANCED.filter((s) => !s.desk || roles.includes('System Manager'));

  const groups = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all: SettingGroup[] = [...GROUPS, { title: 'Advanced', text: 'Rarely needed', tone: 'bg-gray-100 text-gray-600', items: advancedItems }];
    return all
      .map((g) => ({
        ...g,
        // One branch: say "Restaurant", not "Restaurant & branches".
        items: g.items
          .map((s) => (s.to === '/branch' && !isMultiBranch ? { ...s, title: 'Restaurant', hint: 'Name, address, logo' } : s))
          .filter((s) => !q || `${s.title} ${s.hint}`.toLowerCase().includes(q)),
      }))
      .filter((g) => g.items.length > 0 && (q || g.title !== 'Advanced'));
  }, [query, isMultiBranch, advancedItems]);

  return (
    <div className="mx-auto max-w-6xl space-y-8">
      <PageHeader
        className="mb-0"
        title="Settings"
        description="Everything about your restaurant in one place."
        actionsClassName="max-sm:w-full"
        actions={
          <div className="relative w-full sm:w-72">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
            <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find a setting" aria-label="Find a setting" className="h-11 ps-9" />
          </div>
        }
      />

      {groups.length === 0 && <p className="enter-fade rounded-xl border border-dashed border-border px-4 py-10 text-center text-body text-muted-foreground">No setting matches “{query}”.</p>}
      <div className="enter-list space-y-8">
        {groups.map((g) => (
          <Section key={g.title} group={g} />
        ))}
      </div>

      {!query && (
        <section>
          <Button
            variant="ghost"
            size="sm"
            type="button"
            onClick={() => setAdvanced(!advanced)}
            aria-expanded={advanced}
            className="-ms-3 text-muted-foreground"
          >
            Advanced
            <ChevronDown className={cn('ms-1.5 h-4 w-4 transition-transform duration-200 ease-out', advanced && 'rotate-180')} />
          </Button>
          {advanced && (
            <div className={cn('enter-fade mt-3', TILE_GRID)}>
              {advancedItems.map((s) => (
                <Tile key={s.to} s={s} tone="bg-gray-100 text-gray-600" />
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
};

export default SettingsHome;
