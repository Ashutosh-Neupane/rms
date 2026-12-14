import { createContext, useContext, useState, ReactNode, useCallback, useEffect, useMemo } from 'react';
import { call } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import { useRoomsAndTables } from './useRoomsAndTables';
import { useSetupLists } from './useSetupLists';

export interface BranchData {
  branchName: string;
  invoicePrefix: string;
  takesAggregatorOrders: boolean;
  aggregatorPrefix: string;
  taxId: string;
}

export interface RoomData {
  id: string;
  name: string;
  tableCount: number;
  /** Short code derived from the room name, used to auto-name its tables (e.g. "Emerald Ground" -> "EG"). */
  prefix: string;
}

export interface TableData {
  id: string;
  name: string;
  seats: number;
  /** Room name (matches Trevo Room.name / Trevo Table.restaurant_room on the backend). */
  room: string;
  /** True while the table's name still matches its room's auto-generated pattern (e.g. "EG-03"). */
  auto: boolean;
}

export interface MenuItemData {
  id: string;
  name: string;
  course: string;
  price: number;
}

export interface TaxConfigData {
  taxType: 'Inclusive' | 'Exclusive';
  taxPercentage: number;
}

export interface PaymentMethodData {
  id: string;
  name: string;
}

export interface UserData {
  id: string;
  email: string;
  name: string;
  passwordPlaceholder: string;
  role: string;
}

export interface ConfigureSubmission {
  branch: BranchData;
  rooms: RoomData[];
  tables: TableData[];
  menuItems: MenuItemData[];
  taxConfig: TaxConfigData;
  paymentMethods: PaymentMethodData[];
  users: UserData[];
}

export type SectionId = 'branch' | 'rooms' | 'tables' | 'menu' | 'payment' | 'users';

export const SECTION_ORDER: SectionId[] = ['branch', 'rooms', 'tables', 'menu', 'payment', 'users'];

/** Sections with no safe "use the defaults" floor — an empty payment-methods
 * list or empty menu breaks POS Profile creation, so these can't be skipped,
 * only edited (they always carry at least their seeded default row). */

export { generateRandomPassword } from '../utils/password';

export interface ConfigureState {
  activeSection: SectionId;
  visitedSections: Set<SectionId>;
  completedSections: Set<SectionId>;
  branch: BranchData;
  rooms: RoomData[];
  tables: TableData[];
  menuItems: MenuItemData[];
  menuFile: File | null;
  taxConfig: TaxConfigData;
  paymentMethods: PaymentMethodData[];
  users: UserData[];
}

export interface ConfigureContextType extends ConfigureState {
  setActiveSection: (section: SectionId) => void;
  markSectionCompleted: (section?: SectionId) => void;
  /** Marks the section complete using its current (possibly untouched, seeded) values and advances — the "Use the defaults" affordance. */
  useDefaultsForSection: (section?: SectionId) => void;
  goToNextSection: () => void;
  goToPrevSection: () => void;

  updateBranch: (data: Partial<BranchData>) => void;

  addRoom: (name: string, tableCount: number) => void;
  renameRoom: (id: string, newName: string) => void;
  deleteRoom: (id: string) => void;
  /** Tables that would be removed if this room's count were set to newCount (empty if growing/unchanged). */
  previewShrink: (roomId: string, newCount: number) => TableData[];
  /** Applies a table-count change. Growing always succeeds. Shrinking requires confirmedRemovalIds to exactly match previewShrink's result. */
  setRoomTableCount: (roomId: string, newCount: number, confirmedRemovalIds?: string[]) => void;

  renameTable: (id: string, name: string) => void;
  updateTableSeats: (id: string, seats: number) => void;
  setSeatsForRoom: (roomId: string, seats: number) => void;
  deleteTable: (id: string) => void;

  addMenuItem: (item: Omit<MenuItemData, 'id'>) => void;
  addMenuItems: (items: Omit<MenuItemData, 'id'>[]) => void;
  updateMenuItem: (id: string, item: Partial<MenuItemData>) => void;
  deleteMenuItem: (id: string) => void;

  setMenuFile: (file: File | null) => void;
  updateTaxConfig: (config: Partial<TaxConfigData>) => void;

  addPaymentMethod: (method: Omit<PaymentMethodData, 'id'>) => void;
  updatePaymentMethod: (id: string, method: Partial<PaymentMethodData>) => void;
  deletePaymentMethod: (id: string) => void;

  addUser: (user: Omit<UserData, 'id'>) => void;
  updateUser: (id: string, user: Partial<UserData>) => void;
  deleteUser: (id: string) => void;
}

const ConfigureContext = createContext<ConfigureContextType | undefined>(undefined);

const SESSION_STORAGE_KEY = 'trevo.setup.configureState';

function loadPersisted(): Partial<ConfigureState> | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

export function ConfigureProvider({ children }: { children: ReactNode }) {
  const persisted = loadPersisted();

  const [activeSection, setActiveSectionState] = useState<SectionId>(
    (persisted?.activeSection as SectionId) || 'branch'
  );
  const [visitedSections, setVisitedSections] = useState<Set<SectionId>>(new Set(['branch']));
  const [completedSections, setCompletedSections] = useState<Set<SectionId>>(new Set());

  const [branch, setBranch] = useState<BranchData>(
    persisted?.branch || {
      branchName: '',
      invoicePrefix: 'INV-',
      takesAggregatorOrders: false,
      aggregatorPrefix: 'AGG-',
      taxId: '',
    }
  );

  const { rooms, tables, addRoom, renameRoom, deleteRoom, previewShrink, setRoomTableCount, renameTable, updateTableSeats, setSeatsForRoom, deleteTable } =
    useRoomsAndTables(persisted?.rooms, persisted?.tables);

  const {
    menuItems, menuFile, taxConfig, paymentMethods, users,
    addMenuItem, addMenuItems, updateMenuItem, deleteMenuItem, setMenuFile, updateTaxConfig,
    addPaymentMethod, updatePaymentMethod, deletePaymentMethod, addUser, updateUser, deleteUser,
  } = useSetupLists(persisted);


  useEffect(() => {
    async function loadCompanyDefault() {
      try {
        const res = await call<FrappeResponse<{
          company?: string;
          data?: { company?: string };
        }>>('trevo.trevo.api.minimal.business_setup.get_business_setup');
        const companyName = res.message.company || res.message.data?.company;
        if (companyName && !persisted?.branch?.branchName) {
          setBranch((prev) => ({ ...prev, branchName: companyName }));
        }
      } catch (err) {
        console.error('Failed to load company name', err);
      }
    }
    loadCompanyDefault();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist to sessionStorage so a mid-wizard refresh doesn't lose progress
  // (report §5.5 / final-plan Phase 3e — wizard resumability).
  useEffect(() => {
    const snapshot: Partial<ConfigureState> = {
      activeSection,
      branch,
      rooms,
      tables,
      menuItems,
      taxConfig,
      paymentMethods,
      users,
    };
    try {
      sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // sessionStorage unavailable (private mode, quota) — non-fatal
    }
  }, [activeSection, branch, rooms, tables, menuItems, taxConfig, paymentMethods, users]);

  const setActiveSection = useCallback((section: SectionId) => {
    setActiveSectionState(section);
    setVisitedSections((prev) => new Set(prev).add(section));
  }, []);

  const markSectionCompleted = useCallback(
    (section?: SectionId) => {
      const sec = section || activeSection;
      setCompletedSections((prev) => new Set(prev).add(sec));
      setVisitedSections((prev) => new Set(prev).add(sec));
    },
    [activeSection]
  );

  const useDefaultsForSection = useCallback(
    (section?: SectionId) => {
      const sec = section || activeSection;
      markSectionCompleted(sec);
      const currentIndex = SECTION_ORDER.indexOf(sec);
      if (currentIndex >= 0 && currentIndex < SECTION_ORDER.length - 1) {
        setActiveSection(SECTION_ORDER[currentIndex + 1]);
      }
    },
    [activeSection, markSectionCompleted, setActiveSection]
  );

  const goToNextSection = useCallback(() => {
    markSectionCompleted(activeSection);
    const currentIndex = SECTION_ORDER.indexOf(activeSection);
    if (currentIndex < SECTION_ORDER.length - 1) {
      setActiveSection(SECTION_ORDER[currentIndex + 1]);
    }
  }, [activeSection, markSectionCompleted, setActiveSection]);

  const goToPrevSection = useCallback(() => {
    const currentIndex = SECTION_ORDER.indexOf(activeSection);
    if (currentIndex > 0) {
      setActiveSection(SECTION_ORDER[currentIndex - 1]);
    }
  }, [activeSection, setActiveSection]);

  const updateBranch = useCallback((data: Partial<BranchData>) => {
    setBranch((prev) => ({ ...prev, ...data }));
  }, []);



  const value = useMemo<ConfigureContextType>(() => ({
    activeSection,
    visitedSections,
    completedSections,
    branch,
    rooms,
    tables,
    menuItems,
    menuFile,
    taxConfig,
    paymentMethods,
    users,
    setActiveSection,
    markSectionCompleted,
    useDefaultsForSection,
    goToNextSection,
    goToPrevSection,
    updateBranch,
    addRoom,
    renameRoom,
    deleteRoom,
    previewShrink,
    setRoomTableCount,
    renameTable,
    updateTableSeats,
    setSeatsForRoom,
    deleteTable,
    addMenuItem,
    addMenuItems,
    updateMenuItem,
    deleteMenuItem,
    setMenuFile,
    updateTaxConfig,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
    addUser,
    updateUser,
    deleteUser,
  }), [
    activeSection,
    visitedSections,
    completedSections,
    branch,
    rooms,
    tables,
    menuItems,
    menuFile,
    taxConfig,
    paymentMethods,
    users,
    setActiveSection,
    markSectionCompleted,
    useDefaultsForSection,
    goToNextSection,
    goToPrevSection,
    updateBranch,
    addRoom,
    renameRoom,
    deleteRoom,
    previewShrink,
    setRoomTableCount,
    renameTable,
    updateTableSeats,
    setSeatsForRoom,
    deleteTable,
    addMenuItem,
    addMenuItems,
    updateMenuItem,
    deleteMenuItem,
    setMenuFile,
    updateTaxConfig,
    addPaymentMethod,
    updatePaymentMethod,
    deletePaymentMethod,
    addUser,
    updateUser,
    deleteUser,
  ]);

  return (
    <ConfigureContext.Provider
      value={value}
    >
      {children}
    </ConfigureContext.Provider>
  );
}

export function useConfigure() {
  const context = useContext(ConfigureContext);
  if (!context) {
    throw new Error('useConfigure must be used within a ConfigureProvider');
  }
  return context;
}
