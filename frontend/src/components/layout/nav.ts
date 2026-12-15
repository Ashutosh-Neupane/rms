import type { LucideIcon } from 'lucide-react';
import {
  LayoutDashboard,
  UtensilsCrossed,
  Grid3X3,
  Map,
  Building2,
  SlidersHorizontal,
  Users,
  Settings,
  Store,
  BarChart3,
  Grid,
  QrCode,
  CreditCard,
  Moon,
  ChefHat,
  Download,
  FileSpreadsheet,
  ListChecks,
  Percent,
  Route,
  Sparkles,
  ShieldCheck,
  Package,
  Tag,
  Gift,
  NotebookPen,
} from 'lucide-react';

export interface NavEntry {
  label: string;
  path: string;
  icon: LucideIcon;
  managerOnly?: boolean;
  /** Only shown when the site has more than one branch. */
  multiBranchOnly?: boolean;
}

export interface NavGroup {
  label: string;
  items: NavEntry[];
}

export const NAV_GROUPS: NavGroup[] = [
  { label: 'Overview', items: [{ label: 'Dashboard', path: '/dashboard', icon: LayoutDashboard }] },
  {
    label: 'Restaurant',
    items: [
      { label: 'Menu', path: '/menu', icon: UtensilsCrossed },
      { label: 'Stock & recipes', path: '/stock', icon: Package, managerOnly: true },
      { label: 'Tables', path: '/table', icon: Grid3X3 },
      { label: 'QR Codes', path: '/qr-codes', icon: QrCode, managerOnly: true },
    ],
  },
  {
    label: 'Insights',
    items: [
      { label: 'Reports', path: '/reports', icon: BarChart3, managerOnly: true },
      { label: 'Guest accounts', path: '/guest-accounts', icon: NotebookPen, managerOnly: true },
    ],
  },
  { label: 'Manage', items: [{ label: 'Settings', path: '/settings', icon: Settings }] },
];

/** Every page that lives under Settings (the sidebar keeps Settings highlighted on each). */
export const SETTINGS_PAGES: NavEntry[] = [
  { label: 'Billing counters', path: '/pos-profile', icon: SlidersHorizontal },
  { label: 'Staff', path: '/user', icon: Users },
  { label: 'Delivery apps', path: '/aggregator', icon: Store },
  { label: 'Kitchens & printers', path: '/production-unit', icon: Grid },
  { label: 'Branches', path: '/branch', icon: Building2, multiBranchOnly: true },
  { label: 'Rooms', path: '/room', icon: Map },
  { label: 'Payments', path: '/settings/payments', icon: CreditCard },
  { label: 'Offers', path: '/settings/offers', icon: Tag },
  { label: 'Guest points', path: '/settings/guest-points', icon: Gift },
  { label: 'Report access', path: '/settings/report-access', icon: ShieldCheck },
  { label: 'Day end', path: '/settings/day-end', icon: Moon },
  { label: 'Kitchen to table', path: '/settings/workflow', icon: ChefHat },
  { label: 'Tax (VAT)', path: '/settings/tax', icon: Percent },
  { label: 'Install the app', path: '/settings/install', icon: Download },
  { label: 'Guest ordering', path: '/settings/guest-ordering', icon: QrCode },
  { label: 'First-day guide', path: '/settings/start', icon: Route },
  { label: 'Ready to open?', path: '/settings/ready', icon: ListChecks },
  { label: 'Import menu', path: '/settings/import-menu', icon: FileSpreadsheet },
  { label: 'Sample restaurant', path: '/settings/sample', icon: Sparkles },
];

/** Breadcrumb labels by first path segment. */
export function crumbsFor(pathname: string, reportLabel?: string): { label: string; to?: string }[] {
  const all = [...NAV_GROUPS.flatMap((g) => g.items), ...SETTINGS_PAGES];
  const seg = pathname.split('/').filter(Boolean);
  if (seg.length === 0) return [{ label: 'Dashboard' }];
  if (seg[0] === 'reports') {
    const base = [{ label: 'Reports', to: '/reports' }];
    return seg.length > 1 ? [...base, { label: reportLabel ?? 'Report' }] : [{ label: 'Reports' }];
  }
  if (seg[0] === 'settings' && seg.length > 1) {
    const hit = all.find((e) => e.path === `/${seg[0]}/${seg[1]}`);
    return [{ label: 'Settings', to: '/settings' }, { label: hit?.label ?? seg[1] }];
  }
  const hit = all.find((e) => e.path === `/${seg[0]}`);
  const isSettingsChild = SETTINGS_PAGES.some((e) => e.path === `/${seg[0]}`);
  if (isSettingsChild) return [{ label: 'Settings', to: '/settings' }, { label: hit?.label ?? seg[0] }];
  return [{ label: hit?.label ?? seg[0] }];
}
