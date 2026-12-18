import { create } from 'zustand';
import { v4 as uuidv4 } from 'uuid';
import { storage } from '@trevo/core';
import { showToast } from '@trevo/ui';
import { getRestaurantMenu, getAggregatorMenu, MenuItem as APIMenuItem } from '../lib/menu-api';
import { getCurrencyInfo, PosProfileCombined, getCombinedPosProfile } from '../lib/pos-profile-api';
import { getMenuCourses } from '../lib/menu-course-api';
import { getCustomerGroups, getCustomerTerritories } from '../lib/customer-api';
import { DEFAULT_ORDER_TYPE, OrderType } from '../data/order-types';
import { getTableOrder, TableOrder } from '../lib/order-api';
import { getPaymentModes } from '../lib/payment-api';

// Constants
const MAX_QUANTITY = 99;
const MIN_QUANTITY = 0;

// Custom error class for cart operations
class CartError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CartError';
  }
}

// Extend the API MenuItem to include UI-specific properties
export interface MenuItem extends Omit<APIMenuItem, 'rate' | 'item_image'> {
  id: string;
  name: string;
  image: string | null;
  price: number;
  quantity?: number;
  description?: string;
  special_dish?: 1 | 0;
  category?: string;
  variants?: Array<{ id: string; name: string; price: number }>;
  addons?: Array<{ id: string; name: string; price: number; category: 'sides' | 'drinks' | 'desserts' }>;
  selectedVariant?: { id: string; name: string; price: number };
  selectedAddons?: Array<{ id: string; name: string; price: number }>;
  uniqueId?: string;
  tax_rate?: number;
  /** Set on a variant (e.g. Chicken Momo): the dish it is picked from (Momo). */
  variant_of?: string | null;
  /** Optional menu data: 1 = vegetarian, 0 = non-veg, absent = unmarked. */
  is_veg?: 0 | 1 | null;
  sold_out?: boolean;
}

export interface Customer {
  id: string;
  name: string;
  phone: string;
}

export interface OrderItem extends MenuItem {
  quantity: number;
  selectedVariant?: { id: string; name: string; price: number };
  selectedAddons?: { id: string; name: string; price: number }[];
  uniqueId?: string;
  comment?: string;
}

interface Category {
  name: string;
  label: string;
  icon?: string;
}

export interface Order {
  id: string;
  cartId: string;
  customerId?: string;
  paymentModeId: string;
  paymentMode: string;
  orderType: OrderType;
  status: 'pending' | 'paid' | 'preparing' | 'ready' | 'completed' | 'cancelled';
  totalAmount: number;
  paidAmount: number;
  createdAt: string;
  updatedAt: string;
}

interface CartTotals {
  subtotal: number;
  tax: number;
  total: number;
  itemCount: number;
}

interface Aggregator {
  customer: string;
}

interface OrderTabState {
  activeOrders: OrderItem[];
  selectedCustomer: Customer | null;
  selectedOrderType: OrderType;
  selectedTable: string | null;
  selectedRoom: string | null;
  selectedAggregator: Aggregator | null;
  orderId: string | null;
  isUpdatingOrder: boolean;
  orderComment: string;
  originalCartHash: string;
}

interface POSState {
  menuItems: MenuItem[];
  categories: Category[];
  activeOrders: OrderItem[];
  selectedCategory: string;
  selectedTable: string | null;
  selectedRoom: string | null;
  searchQuery: string;
  selectedCustomer: Customer | null;
  selectedOrderType: OrderType;
  quickFilter: 'all' | 'special';
  selectedItem: MenuItem | null;
  cartId: string | null;
  loading: boolean;
  menuLoading: boolean;
  orderLoading: boolean;
  profileLoading: boolean;
  error: string | null;
  paymentModes: string[];
  orders: Order[];
  selectedAggregator: Aggregator | null;
  currency: string;
  currencySymbol: string | null;
  isUpdatingOrder: boolean;
  orderId: string | null;
  posProfile: PosProfileCombined | null;
  customerGroups: string[];
  territories: string[];
  tableOrder: TableOrder | null;
  isInitializing: boolean;
  orderComment: string;
  originalCartHash: string;
  tabOrder: { id: string, name: string }[];
  activeTabId: string;
  nextTabNumber: number;
  heldTabs: Record<string, OrderTabState>;
  noOfPax: number;
  lastModifiedTime: string | null;
  /**
   * Voluntarily-triggered POS Closing dialog (Header menu "Close Shift"),
   * distinct from POSOpeningProvider's own forced-closure blocking states.
   * Read by POSOpeningProvider's normal-render branch so the dialog can be
   * shown as an overlay without unmounting the app underneath it.
   */
  showVoluntaryClosing: boolean;
  /** Goes up whenever something outside the opening provider changed the till (the day was closed from the
   *  dashboard): the provider then asks the server again and shows the Open the day screen. */
  openingCheckVersion: number;
}

interface POSStore extends POSState {
  fetchMenuItems: () => Promise<void>;
  fetchAggregatorMenu: (aggregator: string) => Promise<void>;
  fetchCategories: () => Promise<void>;
  fetchPaymentModes: () => Promise<void>;
  addToOrder: (item: OrderItem) => Promise<void>;
  removeFromOrder: (uniqueId: string) => Promise<void>;
  updateQuantity: (uniqueId: string, quantity: number) => Promise<void>;
  clearOrder: () => Promise<void>;
  setSelectedCategory: (category: string) => void;
  setSearchQuery: (query: string) => void;
  setSelectedCustomer: (customer: Customer | null) => void;
  setSelectedTable: (table: string | null, room: string | null, doNotLoadOrder?: boolean) => void;
  setSelectedOrderType: (type: OrderType) => void;
  setQuickFilter: (filter: 'all' | 'special') => void;
  setSelectedItem: (item: MenuItem | null) => void;
  initializeCart: () => Promise<void>;
  processPayment: (paymentMode: string, amount: number) => Promise<void>;
  updateOrderStatus: (orderId: string, status: Order['status']) => Promise<void>;
  fetchPosProfile: () => Promise<void>;
  fetchCustomerGroups: () => Promise<void>;
  fetchTerritories: () => Promise<void>;
  fetchCurrencySymbol: () => Promise<void>;
  getCartTotals: () => CartTotals;
  itemExistsInCart: (uniqueId: string) => boolean;
  validateQuantity: (quantity: number) => boolean;
  getItemPrice: (item: OrderItem) => number;
  getItemQuantityFromCart: (item: MenuItem) => number;
  loadTableOrder: (table: string) => Promise<void>;
  clearTableOrder: () => void;
  isMenuInteractionDisabled: () => boolean;
  isOrderInteractionDisabled: () => boolean;
  initializeApp: () => Promise<void>;
  setOrderForUpdate: (orderId: string | null) => void;
  resetOrderState: () => void;
  setSelectedAggregator: (aggregator: Aggregator | null) => void;
  setOrderComment: (comment: string) => void;
  addTab: () => void;
  switchTab: (tabId: string) => void;
  closeTab: (tabId: string) => void;
  openDraftOrderInNewTab: (draft: {
    orderId: string;
    orderType: OrderType;
    customer: Customer | null;
    table: string | null;
    room: string | null;
    items: OrderItem[];
  }) => void;
  reorderTabs: (sourceIndex: number, destinationIndex: number) => void;
  setNoOfPax: (pax: number) => void;
  /**
   * Updates only the comment/note on an existing cart line, leaving quantity
   * and everything else untouched. Used by the order panel
   * for note-only edits on already-sent items, without the full `ProductDialog`
   * edit flow (which removes+re-adds the line and exposes variant/addon
   * controls that don't apply to a sent item).
   */
  updateItemComment: (uniqueId: string, comment: string) => void;
  setShowVoluntaryClosing: (show: boolean) => void;
  requestOpeningCheck: () => void;
}

const generateUniqueId = (item: OrderItem): string => {
  const variantId = item.selectedVariant?.id || 'default';
  const addonIds = item.selectedAddons?.map(addon => addon.id).sort().join('-') || 'no-addons';
  const commentStr = item.comment ? item.comment.trim() : '';
  return `${item.id}-${variantId}-${addonIds}-${commentStr}`;
};

const calculateItemPrice = (item: OrderItem): number => {
  const basePrice = item.selectedVariant?.price || item.price;
  const addonsTotal = item.selectedAddons?.reduce((sum, addon) => sum + addon.price, 0) || 0;
  return basePrice + addonsTotal;
};



export const generateCartHash = (state: Partial<POSState>) => {
  // Use stable semantic fields instead of uniqueId, which differs between
  // server-assigned IDs (from handleEditOrder) and client-generated IDs (addToOrder).
  const items = state.activeOrders
    ?.map(i => ({
      itemId: i.id,
      qty: i.quantity,
      variantId: i.selectedVariant?.id ?? null,
      addonIds: i.selectedAddons?.map(a => a.id).sort() ?? [],
      comment: i.comment ?? '',
    }))
    // Sort by itemId so order in array doesn't produce false positives.
    .sort((a, b) => (a.itemId > b.itemId ? 1 : a.itemId < b.itemId ? -1 : 0));
  return JSON.stringify({
    items,
    customer: state.selectedCustomer?.id ?? null,
    comment: state.orderComment ?? '',
  });
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTab(value: unknown): value is { id: string; name: string } {
  return isRecord(value) && typeof value.id === 'string' && typeof value.name === 'string';
}

function isVariant(value: unknown): value is { id: string; name: string; price: number } {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.price === 'number';
}

function isOrderItem(value: unknown): value is OrderItem {
  if (!isRecord(value)) return false;
  const isOptionalString = (key: string) => value[key] === undefined || typeof value[key] === 'string';
  const isOptionalNumber = (key: string) => value[key] === undefined || typeof value[key] === 'number';
  const isOptionalBoolean = (key: string) => value[key] === undefined || typeof value[key] === 'boolean';
  const isOptionalVariantList = (key: string) =>
    value[key] === undefined || (Array.isArray(value[key]) && value[key].every(isVariant));
  const isOptionalAddonList = (key: string) =>
    value[key] === undefined ||
    (Array.isArray(value[key]) &&
      value[key].every((addon: unknown) =>
        isRecord(addon) &&
        typeof addon.id === 'string' &&
        typeof addon.name === 'string' &&
        typeof addon.price === 'number' &&
        (addon.category === 'sides' || addon.category === 'drinks' || addon.category === 'desserts')));
  const isOptionalSelectedAddons = value.selectedAddons === undefined ||
    (Array.isArray(value.selectedAddons) && value.selectedAddons.every(isVariant));
  const variant = value.selectedVariant;
  const veg = value.is_veg;
  const dish = value.special_dish;

  return typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    (typeof value.image === 'string' || value.image === null) &&
    typeof value.price === 'number' &&
    typeof value.item === 'string' &&
    typeof value.item_name === 'string' &&
    typeof value.course === 'string' &&
    typeof value.quantity === 'number' &&
    (variant === undefined || isVariant(variant)) &&
    isOptionalSelectedAddons &&
    isOptionalString('description') &&
    isOptionalString('category') &&
    isOptionalString('uniqueId') &&
    isOptionalNumber('tax_rate') &&
    (value.variant_of === undefined || value.variant_of === null || typeof value.variant_of === 'string') &&
    (veg === undefined || veg === null || veg === 0 || veg === 1) &&
    (dish === undefined || dish === 0 || dish === 1) &&
    isOptionalBoolean('sold_out') &&
    isOptionalString('course_label') &&
    isOptionalBoolean('trending') &&
    isOptionalBoolean('popular') &&
    isOptionalBoolean('recommended') &&
    isOptionalVariantList('variants') &&
    isOptionalAddonList('addons') &&
    (value.comment === undefined || typeof value.comment === 'string');
}

function isOrderType(value: unknown): value is OrderType {
  return value === 'Dine In' ||
    value === 'Take Away' ||
    value === 'Delivery' ||
    value === 'Phone In' ||
    value === 'Aggregators';
}

function isCustomer(value: unknown): value is Customer {
  return isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.name === 'string' &&
    typeof value.phone === 'string';
}

function isOrderTabState(value: unknown): value is OrderTabState {
  if (!isRecord(value)) return false;
  const selectedCustomer = value.selectedCustomer;
  const selectedAggregator = value.selectedAggregator;
  return Array.isArray(value.activeOrders) &&
    value.activeOrders.every(isOrderItem) &&
    (selectedCustomer === null || isCustomer(selectedCustomer)) &&
    isOrderType(value.selectedOrderType) &&
    (value.selectedTable === null || typeof value.selectedTable === 'string') &&
    (value.selectedRoom === null || typeof value.selectedRoom === 'string') &&
    (selectedAggregator === null ||
      (isRecord(selectedAggregator) && typeof selectedAggregator.customer === 'string')) &&
    (value.orderId === null || typeof value.orderId === 'string') &&
    typeof value.isUpdatingOrder === 'boolean' &&
    typeof value.orderComment === 'string' &&
    typeof value.originalCartHash === 'string';
}

function getDefaultOrderTabState(): OrderTabState {
  return {
    activeOrders: [],
    selectedCustomer: null,
    selectedOrderType: DEFAULT_ORDER_TYPE as OrderType,
    selectedTable: null,
    selectedRoom: null,
    selectedAggregator: null,
    orderId: null,
    isUpdatingOrder: false,
    orderComment: '',
    originalCartHash: '',
  };
}

const getInitialTabsState = () => {
  try {
    const saved = localStorage.getItem('posOrderTabsData');
    if (saved) {
      const parsed: unknown = JSON.parse(saved);
      if (isRecord(parsed) && Array.isArray(parsed.tabOrder)) {
        const tabOrder = parsed.tabOrder.filter(isTab);
        if (tabOrder.length === 0) return getInitialTabsStateFallback();
        const correctedTabOrder = tabOrder.map((tab) => ({
          ...tab,
          name: typeof tab.name === 'string' ? tab.name.replace(/^Order /, 'Tab ') : tab.name
        }));
        const heldTabs: Record<string, OrderTabState> = {};
        if (isRecord(parsed.heldTabs)) {
          for (const [tabId, tabState] of Object.entries(parsed.heldTabs)) {
            if (isOrderTabState(tabState)) heldTabs[tabId] = tabState;
          }
        }
        const activeTabState = isOrderTabState(parsed.activeTabState)
          ? parsed.activeTabState
          : getDefaultOrderTabState();
        const activeTabId = typeof parsed.activeTabId === 'string' &&
          correctedTabOrder.some((tab) => tab.id === parsed.activeTabId)
          ? parsed.activeTabId
          : correctedTabOrder[0].id;
        return {
          tabOrder: correctedTabOrder,
          activeTabId,
          nextTabNumber: typeof parsed.nextTabNumber === 'number' ? parsed.nextTabNumber : correctedTabOrder.length + 1,
          heldTabs,
          ...activeTabState
        };
      }
    }
  } catch(e) {
    console.error('Failed to parse order tabs from localStorage', e);
  }

  return getInitialTabsStateFallback();
};

const getInitialTabsStateFallback = () => {
  const initialId = uuidv4();
  return {
    tabOrder: [{ id: initialId, name: 'Tab 1' }],
    activeTabId: initialId,
    nextTabNumber: 2,
    heldTabs: {},
    ...getDefaultOrderTabState(),
  };
};

const initialTabsState = getInitialTabsState();

export const usePOSStore = create<POSStore>((set, get) => ({
  ...initialTabsState,

  menuItems: [],
  categories: [],
  selectedCategory: '',
  searchQuery: '',
  quickFilter: "all",
  selectedItem: null,
  cartId: null,
  loading: false,
  menuLoading: false,
  orderLoading: false,
  profileLoading: false,
  error: null,
  paymentModes: ['Cash'],
  orders: [],
  posProfile: null,
  customerGroups: [],
  territories: [],
  currency: storage.getItem('currency') || 'INR',
  currencySymbol: storage.getItem('currencySymbol') || null,
  tableOrder: null,
  isInitializing: true,
  isUpdatingOrder: false,
  orderId: null,
  showVoluntaryClosing: false,
  openingCheckVersion: 0,
  orderComment: '',
  noOfPax: 1,
  lastModifiedTime: null,

  initializeApp: async () => {
    try {
      set({ isInitializing: true, error: null });
      
      const [profileResult, menuResult, categoriesResult, paymentModesResult] = await Promise.allSettled([
        get().fetchPosProfile(),
        get().fetchMenuItems(),
        get().fetchCategories(),
        get().fetchPaymentModes()
      ]);

      if (profileResult.status === 'rejected' || 
          menuResult.status === 'rejected' || 
          categoriesResult.status === 'rejected' ||
          paymentModesResult.status === 'rejected') {
        set({ 
          error: 'Failed to initialize app. Please refresh the page.',
          isInitializing: false 
        });
        return;
      }

      set({ isInitializing: false });
    } catch (error) {
      console.error('Error initialising the app:', error);
      set({ 
        error: 'Failed to initialize app. Please refresh the page.',
        isInitializing: false 
      });
    }
  },

  fetchPosProfile: async () => {
    try {
      // The counter belongs to the person: a profile kept from another login (or from before their branch changed)
      // would compare today's open day with the wrong counter. Kept for this user and a few minutes only.
      const me = decodeURIComponent((document.cookie.match(/(?:^|; )user_id=([^;]*)/) || [])[1] || '');
      const cachedRaw = sessionStorage.getItem('posProfile');
      let cached: string | null = null;
      if (cachedRaw) {
        const stamp = sessionStorage.getItem('posProfileFor');
        const [who, at] = (stamp || '').split('|');
        const fresh = Date.now() - Number(at || 0) < 5 * 60 * 1000;
        if (who === me && fresh) cached = cachedRaw;
        else sessionStorage.removeItem('posProfile');
      }
      if (cached) {
        const profile = JSON.parse(cached);
        set({ 
          posProfile: profile, 
          profileLoading: false,
          currency: profile.currency || 'INR'
        });
        if (!storage.getItem('currencySymbol')) {
          await get().fetchCurrencySymbol();
        }
        return;
      }

      set({ profileLoading: true, error: null });
      const combinedProfile = await getCombinedPosProfile();
      
      sessionStorage.setItem('posProfile', JSON.stringify(combinedProfile));
      sessionStorage.setItem('posProfileFor', `${me}|${Date.now()}`);
      set({ 
        posProfile: combinedProfile, 
        profileLoading: false,
        currency: combinedProfile.currency || 'INR'
      });
      
      if (!storage.getItem('currencySymbol')) {
        await get().fetchCurrencySymbol();
      }
    } catch (error) {
      console.error('Error fetching POS profile:', error);
      set({ 
        error: 'Failed to fetch POS profile',
        profileLoading: false 
      });
    }
  },

  fetchCurrencySymbol: async () => {
    try {
      const currency = get().currency;
      const response = await getCurrencyInfo(currency);
      const { symbol } = response;
      
      set({ currencySymbol: symbol });
      storage.setItem('currencySymbol', symbol);
    } catch (error) {
      console.error('Error fetching currency symbol:', error);
      set({ currencySymbol: get().currency });
      storage.setItem('currencySymbol', get().currency);
    }
  },

  fetchMenuItems: async () => {
    const { posProfile, selectedRoom, selectedOrderType } = get();
    if (!posProfile?.restaurant) return;

    try {
      set({ menuLoading: true, error: null });
      const items = await getRestaurantMenu(posProfile.name, selectedRoom, selectedOrderType);
      
      const menuItems: MenuItem[] = items.map((item) => ({
        id: item.item,
        name: item.item_name,
        image: item.item_image || null,
        price: typeof item.rate === 'string' ? parseFloat(item.rate) : item.rate || 0,
        item: item.item,
        item_name: item.item_name,
        item_image: item.item_image,
        course: item.course,
        course_label: item.course_label || item.course,
        description: item.description || '',
        special_dish: item.special_dish || 0,
        tax_rate: 0,
        variant_of: item.variant_of || null,
        is_veg: item.is_veg ?? null,
        sold_out: Boolean(item.sold_out),
      }));

      set({ menuItems });
    } catch (error) {
      set({ error: 'Failed to load menu items' });
      console.error('Error loading menu items:', error);
    } finally {
      set({ menuLoading: false });
    }
  },

  fetchAggregatorMenu: async (aggregator: string) => {
    try {
      set({ menuLoading: true, error: null });
      const items = await getAggregatorMenu(aggregator);
      
      const menuItems: MenuItem[] = items.map((item) => ({
        ...item,
        id: item.item,
        name: item.item_name,
        image: item.item_image || null,
        price: typeof item.rate === 'string' ? parseFloat(item.rate) : item.rate || 0,
        category: item.course
      }));

      set({ menuItems, menuLoading: false });
    } catch (error) {
      set({ error: 'Failed to load aggregator menu', menuLoading: false });
      console.error('Error loading aggregator menu:', error);
    }
  },

  fetchCategories: async () => {
    try {
      const cached = sessionStorage.getItem('menuCategories');
      if (cached) {
        const categories = JSON.parse(cached);
        set({ categories });
        return;
      }

      const courses = await getMenuCourses();
      sessionStorage.setItem('menuCategories', JSON.stringify(courses));
      set({ categories: courses });
    } catch (error) {
      set({ error: 'Failed to load menu categories' });
      throw error;
    }
  },

  fetchPaymentModes: async () => {
    try {
      const modes = await getPaymentModes();
      set({ paymentModes: modes });
    } catch (error) {
      console.error('Failed to fetch payment modes:', error);
    }
  },

  initializeCart: async () => {
    set({ cartId: uuidv4() });
  },

  addToOrder: async (item: OrderItem) => {
    try {
      if (!get().validateQuantity(item.quantity)) {
        throw new CartError(`Quantity must be between ${MIN_QUANTITY} and ${MAX_QUANTITY}`);
      }

      // A dish with variants (Momo) is sold only as one of its variants (Chicken Momo).
      if (get().menuItems.some((m) => m.variant_of === item.item)) {
        throw new CartError(`Pick a variant of ${item.name}`);
      }

      const uniqueId = generateUniqueId(item);
      const existingItemIndex = get().activeOrders.findIndex(orderItem => orderItem.uniqueId === uniqueId);

      if (existingItemIndex !== -1) {
        const existingItem = get().activeOrders[existingItemIndex];
        const newQuantity = existingItem.quantity + item.quantity;
        const newComment = item.comment !== undefined ? item.comment : existingItem?.comment || "";

        if (!get().validateQuantity(newQuantity)) {
          throw new CartError(`Cannot add item. Total quantity would exceed ${MAX_QUANTITY}`);
        }

        const newOrders = [...get().activeOrders];
        newOrders[existingItemIndex] = {
          ...existingItem,
          quantity: newQuantity,
          comment: newComment
        };
        
        set({ activeOrders: newOrders });
      } else {
        const newOrders = [...get().activeOrders, { ...item, uniqueId }];
        set({ activeOrders: newOrders });
      }
    } catch (error) {
      // A toast, not the store-wide `error`: that one replaces the whole POS screen.
      showToast.error(error instanceof CartError ? error.message : 'Failed to add item to cart');
    }
  },

  removeFromOrder: async (uniqueId: string) => {
    try {
      const newOrders = get().activeOrders.filter(item => item.uniqueId !== uniqueId);
      set({ activeOrders: newOrders });
    } catch (error) {
      console.error('Error removing an item from the cart:', error);
      set({ error: 'Failed to remove item from cart' });
    }
  },

  updateQuantity: async (uniqueId: string, quantity: number) => {
    try {
      if (!get().validateQuantity(quantity)) {
        throw new CartError(`Quantity must be between ${MIN_QUANTITY} and ${MAX_QUANTITY}`);
      }

      const newOrders = get().activeOrders.map(item =>
        item.uniqueId === uniqueId ? { ...item, quantity } : item
      );
      set({ activeOrders: newOrders });
    } catch (error) {
      if (error instanceof CartError) {
        set({ error: error.message });
      } else {
        set({ error: 'Failed to update quantity' });
      }
    }
  },

  updateItemComment: (uniqueId: string, comment: string) => {
    const newOrders = get().activeOrders.map(item =>
      item.uniqueId === uniqueId ? { ...item, comment } : item
    );
    set({ activeOrders: newOrders });
  },

  clearOrder: async () => {
    try {
      set({ activeOrders: [] });
    } catch (error) {
      console.error('Error clearing the cart:', error);
      set({ error: 'Failed to clear cart' });
    }
  },

  setSelectedCategory: (category) => set({ selectedCategory: category }),
  setSearchQuery: (query) => set({ searchQuery: query }),
  setSelectedCustomer: (customer) => set({ selectedCustomer: customer }),
  setSelectedTable: (table: string | null, room: string | null, doNotLoadOrder: boolean = false) => {
    set({ selectedTable: table, selectedRoom: room });
    if (table ) {
      if (!doNotLoadOrder) 
        get().loadTableOrder(table);
    } else {
      get().clearTableOrder();
    }
    if (room) {
      get().fetchMenuItems();
    }
  },
  setSelectedOrderType: (type) => {
    const { fetchMenuItems, isUpdatingOrder, posProfile, selectedOrderType } = get();
    const isToggleable = (t: string) => t === 'Take Away' || t === 'Delivery';

    if (isUpdatingOrder && !(posProfile?.edit_order_type && isToggleable(selectedOrderType) && isToggleable(type))) {
      // Leaving a saved order for another order type: that cart belongs to the saved order.
      set({ activeOrders: [], selectedOrderType: type, isUpdatingOrder: false, orderId: null });
    } else {
      // A cart that has not been sent yet stays; only the order type changes.
      set({ selectedOrderType: type, ...(isUpdatingOrder ? {} : { orderId: null }) });
    }

    if (type !== 'Aggregators') {
      // Menus can differ per order type: re-price what is in the cart, drop what is not sold here.
      fetchMenuItems().then(() => {
        const { activeOrders, menuItems } = get();
        if (!activeOrders.length || !menuItems.length) return;
        const byItem = new Map(menuItems.map((m) => [m.item, m]));
        const kept = activeOrders.filter((o) => byItem.has(o.item));
        const dropped = activeOrders.length - kept.length;
        set({ activeOrders: kept.map((o) => ({ ...o, price: byItem.get(o.item)!.price })) });
        if (dropped) showToast.error(`Removed ${dropped} item${dropped > 1 ? 's' : ''} not sold on the ${type} menu`);
      });
    }
  },
  setQuickFilter: (filter) => set({ quickFilter: filter }),
  setSelectedItem: (item) => set({ selectedItem: item }),
  setSelectedAggregator: (aggregator) => set({ selectedAggregator: aggregator }),
  setOrderComment: (comment: string) => set({ orderComment: comment }),
  setNoOfPax: (pax: number) => set({ noOfPax: pax }),
  setShowVoluntaryClosing: (show: boolean) => set({ showVoluntaryClosing: show }),
  requestOpeningCheck: () => set((s) => ({ openingCheckVersion: s.openingCheckVersion + 1 })),

  processPayment: async (paymentMode: string, amount: number) => {
    try {
      const { cartId, selectedCustomer, selectedOrderType } = get();
      
      const order: Order = {
        id: uuidv4(),
        cartId: cartId!,
        customerId: selectedCustomer?.id,
        paymentModeId: paymentMode,
        paymentMode,
        orderType: selectedOrderType,
        status: 'paid',
        totalAmount: amount,
        paidAmount: amount,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      const newOrders = [...get().orders, order];
      set({ orders: newOrders });
      
      await get().clearOrder();
    } catch (error) {
      set({ error: (error as Error).message });
    }
  },

  updateOrderStatus: async (orderId: string, status: Order['status']) => {
    try {
      const newOrders = get().orders.map(order => 
        order.id === orderId 
          ? { ...order, status, updatedAt: new Date().toISOString() }
          : order
      );
      set({ orders: newOrders });
    } catch (error) {
      set({ error: (error as Error).message });
    }
  },

  fetchCustomerGroups: async () => {
    const cached = sessionStorage.getItem('customerGroups');
    if (cached) {
      set({ customerGroups: JSON.parse(cached) });
      return;
    }
    const groups = await getCustomerGroups();
    const names = groups.map((group) => group.name);
    set({ customerGroups: names });
    sessionStorage.setItem('customerGroups', JSON.stringify(names));
  },

  fetchTerritories: async () => {
    const cached = sessionStorage.getItem('territories');
    if (cached) {
      set({ territories: JSON.parse(cached) });
      return;
    }
    const terrs = await getCustomerTerritories();
    const names = terrs.map((territory) => territory.name);
    set({ territories: names });
    sessionStorage.setItem('territories', JSON.stringify(names));
  },

  getCartTotals: (): CartTotals => {
    const items = get().activeOrders;
    const itemCount = items.reduce((sum, item) => sum + item.quantity, 0);
    
    const subtotal = items.reduce((sum, item) => {
      const itemPrice = calculateItemPrice(item);
      return sum + (itemPrice * item.quantity);
    }, 0);

    const tax = items.reduce((sum, item) => {
      const itemPrice = calculateItemPrice(item);
      const taxRate = item.tax_rate || 0;
      return sum + (itemPrice * item.quantity * (taxRate / 100));
    }, 0);

    return {
      subtotal,
      tax,
      total: subtotal + tax,
      itemCount
    };
  },

  itemExistsInCart: (uniqueId: string): boolean => {
    return get().activeOrders.some(item => item.uniqueId === uniqueId);
  },

  validateQuantity: (quantity: number): boolean => {
    return !isNaN(quantity) && quantity >= MIN_QUANTITY && quantity <= MAX_QUANTITY;
  },

  getItemPrice: (item: OrderItem): number => {
    return calculateItemPrice(item);
  },

  getItemQuantityFromCart: (item: MenuItem): number => {
    const uniqueId = generateUniqueId(item as OrderItem);
    const cartItem = get().activeOrders.find(orderItem => orderItem.uniqueId === uniqueId);
    return cartItem?.quantity || 0;
  },

  loadTableOrder: async (table: string) => {
    try {
      set({ orderLoading: true, error: null });
      const response = await getTableOrder(table);
      const order = response.message;
      if (order && order.name && order.items && order.items.length > 0) {
        const orderItems: OrderItem[] = order.items.map(item => {
          const orderItem = {
            id: item.item_code,
            name: item.item_name,
            price: item.rate,
            quantity: item.qty,
            amount: item.amount,
            image: item.image || null,
            item: item.item_code,
            item_name: item.item_name,
            item_image: null,
            course: '',
            description: item.description || '',
            special_dish: 0 as 0 | 1,
            tax_rate: 0,
            comment: item.comment || '',
          };
          return {
            ...orderItem,
            uniqueId: generateUniqueId(orderItem as OrderItem)
          } as OrderItem;
        });

        set({
          tableOrder: response,
          activeOrders: orderItems,
          selectedCustomer: order.customer ? {
            id: order.customer,
            name: order.customer_name,
            phone: order.mobile_number,
          } : null,
          isUpdatingOrder: true,
          orderId: order.name,
          originalCartHash: generateCartHash({
            activeOrders: orderItems,
            selectedCustomer: order.customer ? {
              id: order.customer,
              name: order.customer_name || order.customer,
              phone: order.mobile_number || '',
            } : null,
            orderComment: '',
          }),
          noOfPax: order.no_of_pax || 1,
          lastModifiedTime: order.modified || null,
          orderComment: order.custom_comments || '',
        });
      } else {
        set({
          tableOrder: order ? response : null,
          // A free table keeps a cart that was started before picking it; a cart from
          // another table's saved order does not carry over.
          activeOrders: get().isUpdatingOrder ? [] : get().activeOrders,
          selectedCustomer: order && order.customer ? {
            id: order.customer,
            name: order.customer_name || order.customer,
            phone: order.mobile_number || '',
          } : null,
          isUpdatingOrder: false,
          orderId: order?.name || null,
          noOfPax: order?.no_of_pax || 1,
          lastModifiedTime: order?.modified || null,
          orderComment: order?.custom_comments || '',
        });
      }
    } catch (error) {
      console.error('Error loading the table order:', error);
      set({
        error: 'Failed to load table order',
        tableOrder: null,
        activeOrders: [],
        selectedCustomer: null,
        isUpdatingOrder: false,
        orderId: null,
        noOfPax: 1,
        lastModifiedTime: null,
        orderComment: '',
      });
    } finally {
      set({ orderLoading: false });
    }
  },

  clearTableOrder: () => {
    set({
      tableOrder: null,
      activeOrders: [],
      selectedCustomer: null,
      isUpdatingOrder: false,
      orderId: null,
      noOfPax: 1,
      lastModifiedTime: null,
      orderComment: '',
    });
  },

  setOrderForUpdate: (orderId: string | null) => {
    set({ 
      isUpdatingOrder: orderId !== null,
      orderId,
    });
  },

  resetOrderState: () => {
    const state = get();
    const { fetchMenuItems } = state;
    
    const newTabOrder = state.tabOrder.filter(t => t.id !== state.activeTabId);
    const newHeldTabs = { ...state.heldTabs };
    delete newHeldTabs[state.activeTabId];

    if (newTabOrder.length > 0) {
      const targetTab = newTabOrder[newTabOrder.length - 1];
      const targetTabState = newHeldTabs[targetTab.id];
      
      set({
        tabOrder: newTabOrder,
        activeTabId: targetTab.id,
        heldTabs: newHeldTabs,
        activeOrders: targetTabState.activeOrders,
        selectedCustomer: targetTabState.selectedCustomer,
        selectedOrderType: targetTabState.selectedOrderType,
        selectedTable: targetTabState.selectedTable,
        selectedRoom: targetTabState.selectedRoom,
        selectedAggregator: targetTabState.selectedAggregator,
        orderId: targetTabState.orderId,
        isUpdatingOrder: targetTabState.isUpdatingOrder,
        orderComment: targetTabState.orderComment,
        originalCartHash: targetTabState.originalCartHash,
        selectedItem: null,
        orderLoading: false,
        error: null,
      });
    } else {
      const newTabId = uuidv4();
      
      set({
        tabOrder: [{ id: newTabId, name: 'Tab 1' }],
        activeTabId: newTabId,
        heldTabs: {},
        nextTabNumber: 2,
        activeOrders: [],
        selectedCustomer: null,
        selectedOrderType: DEFAULT_ORDER_TYPE,
        selectedTable: null,
        selectedRoom: null,
        selectedAggregator: null,
        orderId: null,
        isUpdatingOrder: false,
        orderComment: '',
        originalCartHash: '',
        selectedItem: null,
        orderLoading: false,
        error: null,
      });
    }

    fetchMenuItems();
  },

  addTab: () => {
    const state = get();
    const currentTabState: OrderTabState = {
      activeOrders: state.activeOrders,
      selectedCustomer: state.selectedCustomer,
      selectedOrderType: state.selectedOrderType,
      selectedTable: state.selectedTable,
      selectedRoom: state.selectedRoom,
      selectedAggregator: state.selectedAggregator,
      orderId: state.orderId,
      isUpdatingOrder: state.isUpdatingOrder,
      orderComment: state.orderComment,
      originalCartHash: state.originalCartHash,
    };
    
    const newTabId = uuidv4();
    const newTabName = `Tab ${state.nextTabNumber}`;
    
    set({
      activeTabId: newTabId,
      tabOrder: [...state.tabOrder, { id: newTabId, name: newTabName }],
      nextTabNumber: state.nextTabNumber + 1,
      heldTabs: { ...state.heldTabs, [state.activeTabId]: currentTabState },
      activeOrders: [],
      selectedCustomer: null,
      selectedOrderType: DEFAULT_ORDER_TYPE,
      selectedTable: null,
      selectedRoom: null,
      selectedAggregator: null,
      orderId: null,
      isUpdatingOrder: false,
      orderComment: '',
      originalCartHash: '',
      noOfPax: 1,
      lastModifiedTime: null,
    });
  },

  reorderTabs: (sourceIndex: number, destinationIndex: number) => {
    const state = get();
    if (
      sourceIndex < 0 ||
      sourceIndex >= state.tabOrder.length ||
      destinationIndex < 0 ||
      destinationIndex >= state.tabOrder.length
    ) {
      return;
    }
    const newTabOrder = [...state.tabOrder];
    const [movedTab] = newTabOrder.splice(sourceIndex, 1);
    newTabOrder.splice(destinationIndex, 0, movedTab);
    
    set({ tabOrder: newTabOrder });
  },

  switchTab: (tabId: string) => {
    const state = get();
    if (state.activeTabId === tabId) return;

    const currentTabState: OrderTabState = {
      activeOrders: state.activeOrders,
      selectedCustomer: state.selectedCustomer,
      selectedOrderType: state.selectedOrderType,
      selectedTable: state.selectedTable,
      selectedRoom: state.selectedRoom,
      selectedAggregator: state.selectedAggregator,
      orderId: state.orderId,
      isUpdatingOrder: state.isUpdatingOrder,
      orderComment: state.orderComment,
      originalCartHash: state.originalCartHash,
    };

    const newHeldTabs = { ...state.heldTabs, [state.activeTabId]: currentTabState };
    const targetTabState = newHeldTabs[tabId];

    set({
      activeTabId: tabId,
      heldTabs: newHeldTabs,
      activeOrders: targetTabState.activeOrders,
      selectedCustomer: targetTabState.selectedCustomer,
      selectedOrderType: targetTabState.selectedOrderType,
      selectedTable: targetTabState.selectedTable,
      selectedRoom: targetTabState.selectedRoom,
      selectedAggregator: targetTabState.selectedAggregator,
      orderId: targetTabState.orderId,
      isUpdatingOrder: targetTabState.isUpdatingOrder,
      orderComment: targetTabState.orderComment,
        originalCartHash: targetTabState.originalCartHash,
    });
  },

  closeTab: (tabId: string) => {
    const state = get();
    const { fetchMenuItems } = state;
    const newTabOrder = state.tabOrder.filter(t => t.id !== tabId);
    const newHeldTabs = { ...state.heldTabs };
    delete newHeldTabs[tabId];

    if (newTabOrder.length === 0) {
      // No tabs remain — create a fresh Tab 1
      const newTabId = uuidv4();
      set({
        tabOrder: [{ id: newTabId, name: 'Tab 1' }],
        activeTabId: newTabId,
        heldTabs: {},
        nextTabNumber: 2,
        activeOrders: [],
        selectedCustomer: null,
        selectedOrderType: DEFAULT_ORDER_TYPE,
        selectedTable: null,
        selectedRoom: null,
        selectedAggregator: null,
        orderId: null,
        isUpdatingOrder: false,
        orderComment: '',
        originalCartHash: '',
        selectedItem: null,
        orderLoading: false,
        error: null,
      });
      fetchMenuItems();
      return;
    }

    if (state.activeTabId === tabId) {
      // Closing the active tab — switch to the nearest remaining tab
      const closedIndex = state.tabOrder.findIndex(t => t.id === tabId);
      const targetIndex = Math.min(closedIndex, newTabOrder.length - 1);
      const targetTab = newTabOrder[targetIndex];
      const targetTabState = newHeldTabs[targetTab.id];

      set({
        tabOrder: newTabOrder,
        activeTabId: targetTab.id,
        heldTabs: newHeldTabs,
        activeOrders: targetTabState.activeOrders,
        selectedCustomer: targetTabState.selectedCustomer,
        selectedOrderType: targetTabState.selectedOrderType,
        selectedTable: targetTabState.selectedTable,
        selectedRoom: targetTabState.selectedRoom,
        selectedAggregator: targetTabState.selectedAggregator,
        orderId: targetTabState.orderId,
        isUpdatingOrder: targetTabState.isUpdatingOrder,
        orderComment: targetTabState.orderComment,
        originalCartHash: targetTabState.originalCartHash,
        selectedItem: null,
        orderLoading: false,
        error: null,
      });
    } else {
      // Closing an inactive tab — just remove it
      set({ tabOrder: newTabOrder, heldTabs: newHeldTabs });
    }
  },

  openDraftOrderInNewTab: (draft) => {
    const state = get();

    // Check if this draft order is already open in any tab
    // Check active tab first
    if (state.orderId === draft.orderId) {
      // Already the active tab — nothing to do
      return;
    }
    // Check held tabs
    const existingTabEntry = Object.entries(state.heldTabs).find(
      ([, tabState]) => tabState.orderId === draft.orderId
    );
    if (existingTabEntry) {
      // Switch to the existing tab that already has this draft order
      const [existingTabId] = existingTabEntry;
      const currentTabState: OrderTabState = {
        activeOrders: state.activeOrders,
        selectedCustomer: state.selectedCustomer,
        selectedOrderType: state.selectedOrderType,
        selectedTable: state.selectedTable,
        selectedRoom: state.selectedRoom,
        selectedAggregator: state.selectedAggregator,
        orderId: state.orderId,
        isUpdatingOrder: state.isUpdatingOrder,
        orderComment: state.orderComment,
      originalCartHash: state.originalCartHash,
      };
      const newHeldTabs = { ...state.heldTabs, [state.activeTabId]: currentTabState };
      const targetTabState = newHeldTabs[existingTabId];
      set({
        activeTabId: existingTabId,
        heldTabs: newHeldTabs,
        activeOrders: targetTabState.activeOrders,
        selectedCustomer: targetTabState.selectedCustomer,
        selectedOrderType: targetTabState.selectedOrderType,
        selectedTable: targetTabState.selectedTable,
        selectedRoom: targetTabState.selectedRoom,
        selectedAggregator: targetTabState.selectedAggregator,
        orderId: targetTabState.orderId,
        isUpdatingOrder: targetTabState.isUpdatingOrder,
        orderComment: targetTabState.orderComment,
        originalCartHash: targetTabState.originalCartHash,
      });
      return;
    }

    // Save the current active tab into heldTabs
    const currentTabState: OrderTabState = {
      activeOrders: state.activeOrders,
      selectedCustomer: state.selectedCustomer,
      selectedOrderType: state.selectedOrderType,
      selectedTable: state.selectedTable,
      selectedRoom: state.selectedRoom,
      selectedAggregator: state.selectedAggregator,
      orderId: state.orderId,
      isUpdatingOrder: state.isUpdatingOrder,
      orderComment: state.orderComment,
      originalCartHash: state.originalCartHash,
    };

    // Create a new tab for the draft order
    const newTabId = uuidv4();
    const newTabName = `Tab ${state.nextTabNumber}`;

    set({
      activeTabId: newTabId,
      tabOrder: [...state.tabOrder, { id: newTabId, name: newTabName }],
      nextTabNumber: state.nextTabNumber + 1,
      heldTabs: { ...state.heldTabs, [state.activeTabId]: currentTabState },
      // Populate the new tab with the draft order's data
      activeOrders: draft.items,
      selectedCustomer: draft.customer,
      selectedOrderType: draft.orderType,
      selectedTable: draft.table,
      selectedRoom: draft.room,
      selectedAggregator: null,
      orderId: draft.orderId,
      isUpdatingOrder: true,
      orderComment: '',
      originalCartHash: generateCartHash({ activeOrders: draft.items, selectedCustomer: draft.customer, orderComment: '' }),
      selectedItem: null,
      error: null,
    });
  },

  isMenuInteractionDisabled: () => {

    const state = get();
    return state.menuLoading || state.profileLoading;
  },

  isOrderInteractionDisabled: () => {
    const state = get();
    return state.orderLoading;
  }
})); 
usePOSStore.subscribe((state) => {
  if (state.isInitializing) return;

  const dataToSave = {
    tabOrder: state.tabOrder,
    activeTabId: state.activeTabId,
    nextTabNumber: state.nextTabNumber,
    heldTabs: state.heldTabs,
    activeTabState: {
      activeOrders: state.activeOrders,
      selectedCustomer: state.selectedCustomer,
      selectedOrderType: state.selectedOrderType,
      selectedTable: state.selectedTable,
      selectedRoom: state.selectedRoom,
      selectedAggregator: state.selectedAggregator,
      orderId: state.orderId,
      isUpdatingOrder: state.isUpdatingOrder,
      orderComment: state.orderComment,
      originalCartHash: state.originalCartHash,
    }
  };
  localStorage.setItem('posOrderTabsData', JSON.stringify(dataToSave));
});
