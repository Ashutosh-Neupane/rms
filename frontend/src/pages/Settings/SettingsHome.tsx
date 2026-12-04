import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  Building2,
  ChefHat,
  ChevronDown,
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
  { title: 'Tills & billing', hint: 'POS profiles, bill timing, discounts', to: '/pos-profile', icon: SlidersHorizontal },
  { title: 'Payments', hint: 'Fonepay QR and other ways to pay', to: '/settings/payments', icon: CreditCard },
  { title: 'Staff', hint: 'Users, roles and who sees what', to: '/user', icon: Users },
  { title: 'Kitchens & printers', hint: 'Which dishes go to which kitchen', to: '/production-unit', icon: ChefHat },
  { title: 'QR menu', hint: 'Menu QR and table cards', to: '/qr-codes', icon: QrCode },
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
    <Link to="/settings" className="mb-2 inline-flex items-center gap-1 text-xs font-medium text-gray-500 hover:text-primary-700">
      <ArrowLeft className="h-3.5 w-3.5" /> Settings
    </Link>
    <h1 className="font-display text-2xl font-semibold text-gray-900">{title}</h1>
    {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
  </div>
);

function Tile({ s }: { s: SettingLink }) {
  const Icon = s.icon;
  const body = (
    <>
      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary-50 text-primary-700">
        <Icon className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-medium text-gray-900">{s.title}</p>
        <p className="truncate text-xs text-gray-500">{s.hint}</p>
      </div>
      {s.desk ? <ExternalLink className="h-4 w-4 text-gray-400" /> : <ChevronRight className="h-4 w-4 text-gray-400" />}
    </>
  );
  const cls =
    'flex items-center gap-3 rounded-xl border bg-white p-4 transition hover:border-primary-200 hover:shadow-sm active:bg-gray-50 focus-visible:outline-none focus-visible:border-primary focus-visible:ring-[3px] focus-visible:ring-primary/15';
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

export const SettingsHome: React.FC = () => {
  const [advanced, setAdvanced] = useState(false);
  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-gray-900">Settings</h1>
        <p className="text-sm text-gray-500">Everything about your restaurant in one place.</p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        {EVERYDAY.map((s) => (
          <Tile key={s.to} s={s} />
        ))}
      </div>

      <section>
        <button
          onClick={() => setAdvanced(!advanced)}
          aria-expanded={advanced}
          className="flex w-full items-center justify-between rounded-xl px-1 py-2 text-sm font-semibold text-gray-700"
        >
          Advanced
          <ChevronDown className={`h-4 w-4 transition-transform ${advanced ? 'rotate-180' : ''}`} />
        </button>
        {advanced && (
          <div className="mt-2 grid gap-3 sm:grid-cols-2">
            {ADVANCED.map((s) => (
              <Tile key={s.to} s={s} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
};

export default SettingsHome;
