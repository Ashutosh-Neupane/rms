import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { subDays } from 'date-fns';
import { toApiDate } from '../lib/reportDate';

export interface DashboardSummary {
  today_sales: number;
  today_orders: number;
  occupied_tables: number;
  total_tables: number;
  avg_order_value: number;
  active_cashiers: number;
  pending_kitchen_orders: number;
  total_menu_items: number;
}

export interface ChartSalesTrend {
  date: string;
  sales: number;
}

export interface ChartHourlySales {
  hour: string;
  sales: number;
}

export interface ChartPaymentMethod {
  method: string;
  total: number;
}

export interface ChartOrderType {
  order_type: string;
  count: number;
  total: number;
}

export interface ChartTopItem {
  item_name: string;
  total_qty: number;
  total_amount: number;
}

export interface ChartRevenueByBranch {
  branch: string;
  total: number;
}

export interface ChartSalesByCourse {
  course: string;
  total: number;
}

export interface DashboardChartsData {
  sales_trend: ChartSalesTrend[];
  hourly_sales: ChartHourlySales[];
  payment_methods: ChartPaymentMethod[];
  order_types: ChartOrderType[];
  top_items: ChartTopItem[];
  revenue_by_branch: ChartRevenueByBranch[];
  sales_by_course: ChartSalesByCourse[];
}

export interface TransactionRecord {
  name: string;
  customer?: string;
  posting_date: string;
  posting_time: string;
  grand_total: number;
  status: string;
  order_type?: string;
  restaurant_table?: string;
  cashier?: string;
}

interface TimeWiseResponse {
  intervals: { start_hour: number; sales: number }[];
}

export interface HourlyComparison {
  today: number[];
  yesterday: number[];
  currentHour: number;
  todaySoFar: number;
  yesterdaySoFar: number;
}

export interface TopItemToday {
  item_code: string;
  item_name: string;
  qty: number;
  amount: number;
}

export const dashboardService = {
  async getSummary(branch?: string): Promise<DashboardSummary> {
    try {
      const res = await call<FrappeResponse<DashboardSummary>>('trevo.trevo.api.dashboard.get_dashboard_summary', { branch });
      const summary = res.message;
      return summary || {
        today_sales: 0,
        today_orders: 0,
        occupied_tables: 0,
        total_tables: 0,
        avg_order_value: 0,
        active_cashiers: 0,
        pending_kitchen_orders: 0,
        total_menu_items: 0,
      };
    } catch {
      return {
        today_sales: 0,
        today_orders: 0,
        occupied_tables: 0,
        total_tables: 0,
        avg_order_value: 0,
        active_cashiers: 0,
        pending_kitchen_orders: 0,
        total_menu_items: 0,
      };
    }
  },

  async getCharts(branch?: string): Promise<DashboardChartsData> {
    try {
      const res = await call<FrappeResponse<DashboardChartsData>>('trevo.trevo.api.dashboard.get_dashboard_charts', { branch });
      return res.message || {
        sales_trend: [],
        hourly_sales: [],
        payment_methods: [],
        order_types: [],
        top_items: [],
        revenue_by_branch: [],
        sales_by_course: [],
      };
    } catch {
      return {
        sales_trend: [],
        hourly_sales: [],
        payment_methods: [],
        order_types: [],
        top_items: [],
        revenue_by_branch: [],
        sales_by_course: [],
      };
    }
  },

  async getRecentTransactions(branch?: string, limit: number = 10): Promise<TransactionRecord[]> {
    try {
      const res = await call<FrappeResponse<TransactionRecord[]>>('trevo.trevo.api.dashboard.get_recent_transactions', { branch, limit });
      return res.message || [];
    } catch {
      return [];
    }
  },

  async getModuleRecords<T = unknown>(doctype: string, branch?: string): Promise<T[]> {
    try {
      const res = await call<FrappeResponse<T[]>>('trevo.trevo.api.dashboard.get_module_records', { doctype, branch });
      return res.message || [];
    } catch {
      return [];
    }
  },

  /** Hour-by-hour sales for today and yesterday (null when the user may not open reports). */
  async getHourlyComparison(branch?: string): Promise<HourlyComparison | null> {
    const b = branch && branch !== 'all' ? branch : undefined;
    const now = new Date();
    const fetchDay = async (date: Date): Promise<number[]> => {
      const res = await call<TimeWiseResponse | { message: TimeWiseResponse }>(
        'trevo.trevo.report_api.sales.get_time_wise_sales',
        { branch: b, date: toApiDate(date), bucket_size_hours: 1 }
      );
      const data = 'message' in res ? res.message : res;
      const byHour = new Array<number>(24).fill(0);
      for (const row of data.intervals) byHour[row.start_hour] = row.sales;
      return byHour;
    };
    try {
      const [today, yesterday] = await Promise.all([fetchDay(now), fetchDay(subDays(now, 1))]);
      const currentHour = now.getHours();
      const sum = (arr: number[], upTo: number) => arr.slice(0, upTo + 1).reduce((a, v) => a + v, 0);
      return {
        today,
        yesterday,
        currentHour,
        todaySoFar: sum(today, currentHour),
        yesterdaySoFar: sum(yesterday, currentHour),
      };
    } catch {
      return null;
    }
  },

  /** Best-selling dishes for today (report API, so it respects report access). */
  async getTopItemsToday(branch?: string, limit = 5): Promise<TopItemToday[]> {
    const b = branch && branch !== 'all' ? branch : undefined;
    const today = toApiDate(new Date());
    try {
      const res = await call<{ items: TopItemToday[] } | { message: { items: TopItemToday[] } }>(
        'trevo.trevo.report_api.items.get_item_wise_sales',
        { branch: b, start_date: today, end_date: today, page: 1, page_size: limit }
      );
      const data = 'message' in res ? res.message : res;
      return data.items ?? [];
    } catch {
      return [];
    }
  },
};
