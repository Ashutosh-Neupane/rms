// The only roles a manager hands out; the server enforces the same list.
export const STAFF_ROLES = [
  { value: 'Trevo Cashier', label: 'Cashier' },
  { value: 'Trevo Captain', label: 'Waiter' },
  { value: 'Trevo Kitchen', label: 'Kitchen' },
  { value: 'Trevo Manager', label: 'Manager' },
];

export const staffRole = (roles?: Array<{ role: string }>) =>
  roles?.find((r) => STAFF_ROLES.some((option) => option.value === r.role))?.role;
