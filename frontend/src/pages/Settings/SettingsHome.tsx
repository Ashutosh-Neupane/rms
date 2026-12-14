import { useBranchContext } from '../../context/BranchContext';
import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button, PageHeader } from '@trevo/ui';
import { useAuth } from '../../store/useAuth';
import {
  ArrowLeft,
  Building2,
  Map,
  ChefHat,
  ChevronDown,
  Download,
  Percent,
  Moon,
  ChevronRight,
  CreditCard,
  ExternalLink,
  FileText,
  QrCode,
  ShieldCheck,
  SlidersHorizontal,
  Store,
  Users,
  UtensilsCrossed,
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

/** Everyday settings, in the order a new restaurant sets them up. */
const EVERYDAY: SettingLink[] = [
  { title: 'Restaurant & branches', hint: 'Name, address, logo, branches', to: '/branch', icon: Building2 },
  { title: 'Menu', hint: 'Dishes, prices, photos, variants', to: '/menu', icon: UtensilsCrossed },
  { title: 'Rooms & floors', hint: 'Dining areas your tables sit in', to: '/room', icon: Map },
  { title: 'Billing counters', hint: 'Billing counters, bill timing, discounts', to: '/pos-profile', icon: SlidersHorizontal },
  { title: 'Payments', hint: 'Fonepay QR and other ways to pay', to: '/settings/payments', icon: CreditCard },
  { title: 'Staff', hint: 'Your team, their roles and who sees what', to: '/user', icon: Users },
  { title: 'Kitchens & printers', hint: 'Which dishes go to which kitchen', to: '/production-unit', icon: ChefHat },
  { title: 'Kitchen to table', hint: 'Simple cafe, restaurant or strict hotel steps', to: '/settings/workflow', icon: ChefHat },
  { title: 'Tax (VAT)', hint: 'Rate, included or added, or off', to: '/settings/tax', icon: Percent },
  { title: 'Install the app', hint: 'Put Trevo on a phone or computer', to: '/settings/install', icon: Download },
  { title: 'Day end', hint: 'For late nights: when your business day finishes', to: '/settings/day-end', icon: Moon },
  { title: 'QR menu', hint: 'Menu QR and table cards', to: '/qr-codes', icon: QrCode },
  { title: 'Sample restaurant', hint: 'Try Trevo with a starter menu, remove it any time', to: '/settings/sample', icon: UtensilsCrossed },
];

/** Rarely needed; kept out of the way so the page stays simple. */
const ADVANCED: SettingLink[] = [
  { title: 'Delivery apps', hint: 'Foodmandu, Pathao and other aggregators', to: '/aggregator', icon: Store },
  { title: 'Daily P&L', hint: 'Fixed and variable costs used by the P&L report', to: '/report-settings', icon: FileText },
  { title: 'Report access', hint: 'Who may open financial reports', to: '/settings/report-access', icon: ShieldCheck },
  { title: 'Fonepay payment log', hint: 'Every Fonepay QR and its status', to: '/desk/trevo-fonepay-payment', icon: CreditCard, desk: true },
  { title: 'POS settings (Desk)', hint: 'ERPNext POS Settings', to: '/desk/pos-settings', icon: SlidersHorizontal, desk: true },
];

export const SettingsHeader: React.FC<{ title: string; subtitle?: string }> = ({ title, subtitle }) => (
  <div>
    <Link to="/settings" className="inline-flex min-h-11 items-center gap-1 text-caption text-muted-foreground hover:text-primary-700 sm:mb-2 sm:min-h-0">
      <ArrowLeft className="h-3.5 w-3.5" /> Settings
    </Link>
    <h1 className="text-title text-foreground">{title}</h1>
    {subtitle && <p className="mt-1 text-body text-muted-foreground">{subtitle}</p>}
  </div>
);

function Row({ s }: { s: SettingLink }) {
  const Icon = s.icon;
  const body = (
    <>
      <Icon className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden="true" />
      <span className="min-w-0 flex-1">
        <span className="block font-medium text-foreground">{s.title}</span>
        <span className="block truncate text-caption text-muted-foreground">{s.hint}</span>
      </span>
      {s.desk ? (
        <ExternalLink className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      ) : (
        <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground rtl:rotate-180" aria-hidden="true" />
      )}
    </>
  );
  const cls =
    'flex min-h-14 min-w-0 items-center gap-3.5 px-4 py-3 transition-colors hover:bg-muted/60 active:bg-muted focus-visible:outline-none focus-visible:bg-muted focus-visible:ring-[3px] focus-visible:ring-inset focus-visible:ring-primary/20';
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

function Group({ items }: { items: SettingLink[] }) {
  return (
    <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs [&>*+*]:border-t [&>*+*]:border-border md:max-w-3xl">
      {items.map((s) => (
        <Row key={s.to} s={s} />
      ))}
    </div>
  );
}

export const SettingsHome: React.FC = () => {
  const [advanced, setAdvanced] = useState(false);
  const { isMultiBranch } = useBranchContext();
  // One branch: say "Restaurant", not "Restaurant & branches".
  // Desk pages are for the system administrator, not for restaurant staff.
  const { roles } = useAuth();
  const everyday = EVERYDAY.map((s) =>
    s.to === '/branch' && !isMultiBranch ? { ...s, title: 'Restaurant', hint: 'Name, address, logo' } : s,
  );
  return (
    <div className="mx-auto max-w-[1600px] space-y-6">
      <PageHeader className="mb-0" title="Settings" description="Everything about your restaurant in one place." />

      <Group items={everyday} />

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
          <ChevronDown className={`ms-1.5 h-4 w-4 transition-transform ${advanced ? 'rotate-180' : ''}`} />
        </Button>
        {advanced && (
          <div className="mt-2">
            <Group items={ADVANCED.filter((s) => !s.desk || roles.includes('System Manager'))} />
          </div>
        )}
      </section>
    </div>
  );
};

export default SettingsHome;
