export interface BranchData {
  name: string;
  branch?: string;
  branch_name?: string;
  invoice_series_prefix?: string;
  aggregator_series_prefix?: string;
  tax_id?: string;
  address?: string;
  custom_no_taxes?: number;
  default_menu?: string;
  custom_enable_reservation?: number;
  custom_buffer_time?: number;
  custom_grace_period?: number;
  custom_avg_table_time_last_day?: number;
  custom_avg_table_time_last_week?: number;
}

export interface RoomMenuRecord {
  name?: string;
  room?: string;
  trevo_room?: string;
  menu?: string;
  trevo_menu?: string;
}

export interface OrderTypeMenuRecord {
  name?: string;
  order_type: string;
  menu?: string;
  trevo_menu?: string;
}

export interface RestaurantData {
  name: string;
  company?: string;
  invoice_series_prefix?: string;
  aggregator_series_prefix?: string;
  address?: string;
  active_menu?: string;
  default_room?: string;
  room_wise_menu?: number;
  order_type_wise_menu?: number;
  menu_for_room?: RoomMenuRecord[];
  order_type_menu?: OrderTypeMenuRecord[];
  default_tax_template?: string;
  tax_id?: string;
}

export interface BranchForm {
  branch_name: string;
  address: string;
  custom_no_taxes: number;
  custom_enable_reservation: number;
  custom_buffer_time: number | string;
  custom_grace_period: number | string;
  custom_avg_table_time_last_day: number | string;
  custom_avg_table_time_last_week: number | string;
}

export interface RestaurantForm {
  invoice_series_prefix: string;
  aggregator_series_prefix: string;
  tax_id: string;
  active_menu: string;
  default_room: string;
  room_wise_menu: number;
  order_type_wise_menu: number;
  menu_for_room: RoomMenuRecord[];
  order_type_menu: OrderTypeMenuRecord[];
  default_tax_template: string;
}

export interface CompanyOption {
  name: string;
}

export const createEmptyBranchForm = (): BranchForm => ({
  branch_name: '',
  address: '',
  custom_no_taxes: 0,
  custom_enable_reservation: 0,
  custom_buffer_time: '',
  custom_grace_period: '',
  custom_avg_table_time_last_day: '',
  custom_avg_table_time_last_week: '',
});

export const createEmptyRestaurantForm = (): RestaurantForm => ({
  invoice_series_prefix: '',
  aggregator_series_prefix: '',
  tax_id: '',
  active_menu: '',
  default_room: '',
  room_wise_menu: 0,
  order_type_wise_menu: 0,
  menu_for_room: [],
  order_type_menu: [],
  default_tax_template: '',
});
