import type { LucideIcon } from 'lucide-react';
import {
  Sun,
  CalendarDays,
  Receipt,
  BarChart3,
  Clock,
  PieChart,
  Ban,
  Gauge,
  Package,
  ShoppingCart,
  Users,
  UserPlus,
  Repeat,
  UserCog,
  ClipboardList,
  Factory,
  Wallet,
  FileSpreadsheet,
  Undo2,
  FileX2,
  Table2,
  Landmark,
} from 'lucide-react';

export interface ReportEntry {
  id: string;
  label: string;
  group: string;
  path: string;
  icon: LucideIcon;
  /** Which Report access switch controls it. */
  kind: 'sales' | 'financial';
  /** One line on the report card. */
  hint?: string;
  /** Shown as a large card on Reports home; the rest sit under "More reports". */
  featured?: boolean;
}

export const reportsRegistry: ReportEntry[] = [
  { id: 'today-sales', label: "Today's Sales", group: 'Sales', path: 'today-sales', hint: 'Live totals for the business day', icon: Sun, kind: 'sales', featured: true },
  { id: 'daywise-sales', label: 'Daywise Sales', group: 'Sales', path: 'daywise-sales', hint: 'Totals day by day', icon: CalendarDays, kind: 'sales', featured: true },
  { id: 'daywise-invoices', label: 'Daywise Invoices', group: 'Sales', path: 'daywise-invoices', hint: 'Every bill, by day', icon: Receipt, kind: 'sales' },
  { id: 'month-wise-sales', label: 'Month Wise Sales', group: 'Sales', path: 'month-wise-sales', hint: 'Month by month', icon: BarChart3, kind: 'sales' },
  { id: 'time-wise-sales', label: 'Time Wise Sales', group: 'Sales', path: 'time-wise-sales', hint: 'Busy hours', icon: Clock, kind: 'sales', featured: true },
  { id: 'service-wise-sales', label: 'Service Wise Sales', group: 'Sales', path: 'service-wise-sales', hint: 'Dine in, takeaway, delivery', icon: PieChart, kind: 'sales' },
  { id: 'cancelled-invoices', label: 'Cancelled Invoices', group: 'Sales', path: 'cancelled-invoices', hint: 'Cancelled bills and reasons', icon: Ban, kind: 'sales' },
  { id: 'average-bill-value', label: 'Average Bill Value', group: 'Sales', path: 'average-bill-value', hint: 'Average spend per bill', icon: Gauge, kind: 'sales' },

  { id: 'item-wise-sales', label: 'Item Wise Sales', group: 'Menu & Customers', path: 'item-wise-sales', hint: 'Best and worst sellers', icon: Package, kind: 'sales', featured: true },
  { id: 'item-wise-purchase-history', label: 'Item-wise Purchase History', group: 'Menu & Customers', path: 'item-wise-purchase-history', hint: 'What each customer bought', icon: ShoppingCart, kind: 'sales' },
  { id: 'customer-data', label: 'Customer Data', group: 'Menu & Customers', path: 'customer-data', hint: 'Customer list and spend', icon: Users, kind: 'sales' },
  { id: 'daywise-customer-details', label: 'Daywise Customer Details', group: 'Menu & Customers', path: 'daywise-customer-details', hint: 'New customers by day', icon: UserPlus, kind: 'sales' },
  { id: 'repeated-customers', label: 'Repeated Customers', group: 'Menu & Customers', path: 'repeated-customers', hint: 'Regulars and how often they come', icon: Repeat, kind: 'sales' },

  { id: 'employee-sales', label: 'Employee Sales', group: 'Staff & Operations', path: 'employee-sales', hint: 'Sales by cashier or waiter', icon: UserCog, kind: 'sales' },
  { id: 'employee-item-wise-sales', label: 'Employee Item Wise Sales', group: 'Staff & Operations', path: 'employee-item-wise-sales', hint: 'What each staff member sold', icon: ClipboardList, kind: 'sales' },
  { id: 'completed-work-orders', label: 'Completed Work Orders', group: 'Staff & Operations', path: 'completed-work-orders', hint: 'Kitchen production done', icon: Factory, kind: 'sales' },

  { id: 'daily-pnl', label: 'Profit', group: 'Finance', path: 'daily-pnl', icon: Wallet, kind: 'financial', hint: 'Sales, food and costs, and what is left', featured: true },

  { id: 'ird-sales', label: 'Sales register', group: 'IRD / VAT (Nepal)', path: 'ird/sales', hint: 'Every tax invoice, with BS date and PAN', icon: FileSpreadsheet, kind: 'financial' },
  { id: 'ird-sales-return', label: 'Sales return register', group: 'IRD / VAT (Nepal)', path: 'ird/sales-return', hint: 'Credit notes against tax invoices', icon: Undo2, kind: 'financial' },
  { id: 'ird-cancellation', label: 'Cancellation register', group: 'IRD / VAT (Nepal)', path: 'ird/cancellation', hint: 'Cancelled bills with reasons', icon: FileX2, kind: 'financial' },
  { id: 'ird-materialized', label: 'Materialized view', group: 'IRD / VAT (Nepal)', path: 'ird/materialized', hint: 'All issued bills in the IRD layout', icon: Table2, kind: 'financial' },
  { id: 'ird-vat-summary', label: 'Monthly VAT summary', group: 'IRD / VAT (Nepal)', path: 'ird/vat-summary', hint: 'Taxable sales and VAT per month', icon: Landmark, kind: 'financial' },
];

export function splitFeatured(reports: ReportEntry[]): { featured: ReportEntry[]; more: ReportEntry[] } {
  return { featured: reports.filter((r) => r.featured), more: reports.filter((r) => !r.featured) };
}

export function groupReports(reports: ReportEntry[]): Record<string, ReportEntry[]> {
  return reports.reduce<Record<string, ReportEntry[]>>((acc, report) => {
    if (!acc[report.group]) {
      acc[report.group] = [];
    }
    acc[report.group].push(report);
    return acc;
  }, {});
}

export function reportsFor(access: { sales: boolean; financial: boolean } | null): ReportEntry[] {
  if (!access) return [];
  return reportsRegistry.filter((r) => access[r.kind]);
}
