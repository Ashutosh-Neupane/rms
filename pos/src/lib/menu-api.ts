import { call, parseFrappeError } from '@trevo/core';

export interface MenuItem {
  item: string;
  item_name: string;
  item_image: string | null;
  rate: number | string;
  course: string;
  course_label?: string;
  trending?: boolean;
  popular?: boolean;
  recommended?: boolean;
  description?: string;
  special_dish?: 1 | 0;
  variant_of?: string | null;
  is_veg?: 0 | 1 | null;
  sold_out?: boolean;
}

export interface GetMenuResponse {
  message: {
    items: MenuItem[];
  };
}

export interface GetAggregatorMenuResponse {
  message: MenuItem[];
}

export const getRestaurantMenu = async (posProfile: string, room: string | null, order_type: string | null) => {
  try {
    const response = await call.get<GetMenuResponse>(
      'trevo.trevo_pos.api.getRestaurantMenu',
      {
        pos_profile: posProfile,
        room: room,
        order_type: order_type
      }
    );
    return response.message.items;
  } catch (error) {
    throw new Error(parseFrappeError(error, 'Could not load the menu.'));
  }
};

export const getAggregatorMenu = async (aggregator: string) => {
  try {
    const response = await call.get<GetAggregatorMenuResponse>(
      'trevo.trevo_pos.api.getAggregatorItem',
      {
        aggregator
      }
    );
    return response.message;
  } catch (error) {
    throw new Error(parseFrappeError(error, 'Could not load the menu.'));
  }
}; 