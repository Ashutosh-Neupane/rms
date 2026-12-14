import { useCallback, useState } from 'react';
import { nextId } from '../utils/id';
import { generateRandomPassword } from '../utils/password';
import type { ConfigureState, MenuItemData, PaymentMethodData, TaxConfigData, UserData } from './ConfigureContext';

/** The menu, tax, payment methods and staff lists of the setup wizard. */
export function useSetupLists(persisted: Partial<ConfigureState> | null) {
  const [menuItems, setMenuItems] = useState<MenuItemData[]>(
    persisted?.menuItems || [
      { id: nextId('menu'), name: 'Pizza',   course: 'Main Course', price: 250 },
      { id: nextId('menu'), name: 'Burger',  course: 'Main Course', price: 180 },
      { id: nextId('menu'), name: 'Fries',   course: 'Starters',   price: 80  },
      { id: nextId('menu'), name: 'Wings',   course: 'Starters',   price: 120 },
      { id: nextId('menu'), name: 'Coffee',  course: 'Beverages',  price: 60  },
    ]
  );

  const [menuFile, setMenuFileState] = useState<File | null>(null);

  const [taxConfig, setTaxConfig] = useState<TaxConfigData>(
    persisted?.taxConfig || { taxType: 'Inclusive', taxPercentage: 5 }
  );

  const [paymentMethods, setPaymentMethods] = useState<PaymentMethodData[]>(
    persisted?.paymentMethods || [{ id: nextId('pm'), name: 'Cash' }]
  );

  const [users, setUsers] = useState<UserData[]>(
    persisted?.users || [
      {
        id: nextId('user'),
        email: 'cashier@example.com',
        name: 'Cashier',
        passwordPlaceholder: generateRandomPassword(),
        role: 'Trevo Cashier',
      },
    ]
  );

  const addMenuItem = useCallback((item: Omit<MenuItemData, 'id'>) => {
    setMenuItems((prev) => [...prev, { ...item, id: nextId('menu') }]);
  }, []);

  const addMenuItems = useCallback((items: Omit<MenuItemData, 'id'>[]) => {
    setMenuItems((prev) => [...prev, ...items.map((item) => ({ ...item, id: nextId('menu') }))]);
  }, []);

  const updateMenuItem = useCallback((id: string, item: Partial<MenuItemData>) => {
    setMenuItems((prev) => prev.map((m) => (m.id === id ? { ...m, ...item } : m)));
  }, []);

  const deleteMenuItem = useCallback((id: string) => {
    setMenuItems((prev) => prev.filter((m) => m.id !== id));
  }, []);

  const setMenuFile = useCallback((file: File | null) => {
    setMenuFileState(file);
  }, []);

  const updateTaxConfig = useCallback((config: Partial<TaxConfigData>) => {
    setTaxConfig((prev) => ({ ...prev, ...config }));
  }, []);

  const addPaymentMethod = useCallback((method: Omit<PaymentMethodData, 'id'>) => {
    setPaymentMethods((prev) => [...prev, { ...method, id: nextId('pm') }]);
  }, []);

  const updatePaymentMethod = useCallback((id: string, method: Partial<PaymentMethodData>) => {
    setPaymentMethods((prev) => prev.map((p) => (p.id === id ? { ...p, ...method } : p)));
  }, []);

  const deletePaymentMethod = useCallback((id: string) => {
    setPaymentMethods((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const addUser = useCallback((user: Omit<UserData, 'id'>) => {
    setUsers((prev) => [...prev, { ...user, id: nextId('user') }]);
  }, []);

  const updateUser = useCallback((id: string, user: Partial<UserData>) => {
    setUsers((prev) => prev.map((u) => (u.id === id ? { ...u, ...user } : u)));
  }, []);

  const deleteUser = useCallback((id: string) => {
    setUsers((prev) => prev.filter((u) => u.id !== id));
  }, []);

  return {
    menuItems, menuFile, taxConfig, paymentMethods, users,
    addMenuItem, addMenuItems, updateMenuItem, deleteMenuItem, setMenuFile, updateTaxConfig,
    addPaymentMethod, updatePaymentMethod, deletePaymentMethod, addUser, updateUser, deleteUser,
  };
}
