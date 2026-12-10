import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Users, Plus, ShieldCheck, Edit2, KeyRound } from 'lucide-react';
import {
  Button,
  Badge,
  Input,
  showToast,
  PageHeader,
  EmptyState,
  SkeletonRows,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@trevo/ui';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { dashboardService } from '../../services/dashboard';
import { call, parseFrappeError, roleLabel } from '@trevo/core';
import type { FrappeResponse } from '@trevo/core';
import SideDrawer from '../../components/layout/SideDrawer';

interface UserRecord {
  name: string;
  email: string;
  first_name?: string;
  last_name?: string;
  full_name?: string;
  user_type?: string;
  enabled?: number;
  roles?: Array<{ role: string }>;
}

// The only roles a manager hands out; the server enforces the same list.
const STAFF_ROLES = [
  { value: 'Trevo Cashier', label: 'Cashier' },
  { value: 'Trevo Captain', label: 'Waiter' },
  { value: 'Trevo Kitchen', label: 'Kitchen' },
  { value: 'Trevo Manager', label: 'Manager' },
];

const staffRole = (roles?: Array<{ role: string }>) =>
  roles?.find((r) => STAFF_ROLES.some((option) => option.value === r.role))?.role;

interface FrappeUserRecord extends UserRecord {
  roles: Array<{ role: string }>;
}

interface UserForm {
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  password: string;
  enabled: boolean;
}

export const UserPage: React.FC = () => {
  const { activeBranchId } = useBranchContext();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [saving, setSaving] = useState<boolean>(false);
  const [pinTarget, setPinTarget] = useState<UserRecord | null>(null);
  const [managerPin, setManagerPin] = useState('');
  const [managerPinConfirmation, setManagerPinConfirmation] = useState('');
  const [savingPin, setSavingPin] = useState(false);

  const [newUser, setNewUser] = useState<UserForm>({
    first_name: '',
    last_name: '',
    email: '',
    role: 'Trevo Cashier',
    password: '',
    enabled: true,
  });
  const originalUser = useRef<UserForm | null>(null);
  const fetchUsers = useCallback(async (isCurrent: () => boolean = () => true) => {
    setLoading(true);
    try {
      const records = await dashboardService.getModuleRecords<UserRecord>('User', activeBranchId);
      if (isCurrent()) {
        setUsers(records);
      }
    } catch {
      if (isCurrent()) {
        setUsers([]);
      }
    } finally {
      if (isCurrent()) setLoading(false);
    }
  }, [activeBranchId]);

  useEffect(() => {
    let active = true;
    void fetchUsers(() => active);
    return () => {
      active = false;
    };
  }, [fetchUsers]);

  const getDisplayRole = (user: UserRecord): string =>
    staffRole(user.roles) ?? user.roles?.[0]?.role ?? 'User';

  const openAddDrawer = () => {
    setEditingUser(null);
    setNewUser({ first_name: '', last_name: '', email: '', role: 'Trevo Cashier', password: '', enabled: true });
    setIsDrawerOpen(true);
  };

  const openManagerPinDialog = (user: UserRecord) => {
    setManagerPin('');
    setManagerPinConfirmation('');
    setPinTarget(user);
  };

  const handleSaveManagerPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pinTarget) return;
    if (!activeBranchId || activeBranchId === 'all') {
      showToast.error('Select one branch before setting a manager PIN.');
      return;
    }

    setSavingPin(true);
    try {
      await call.post('trevo.trevo.api.trevo_refunds.set_manager_pin', {
        branch: activeBranchId,
        manager: pinTarget.name,
        pin: managerPin,
        confirmation: managerPinConfirmation,
      });
      setPinTarget(null);
      setManagerPin('');
      setManagerPinConfirmation('');
      showToast.success('Manager PIN saved. It cannot be viewed later.');
    } catch (err) {
      showToast.error(parseFrappeError(err, 'Could not save this manager PIN'));
    } finally {
      setSavingPin(false);
    }
  };

  const openEditDrawer = async (user: UserRecord) => {
    setEditingUser(user);
    let userRole = 'Trevo Cashier';

    try {
      const fullUserRes = await call<FrappeResponse<FrappeUserRecord>>('frappe.client.get', {
        doctype: 'User',
        name: user.name,
      });
      const fullUser = fullUserRes.message;

      userRole = staffRole(fullUser.roles) ?? userRole;
    } catch (err) {
      console.error('Failed to fetch user roles', err);
      userRole = staffRole(user.roles) ?? userRole;
    }

    const initialForm = {
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
      role: userRole,
      password: '',
      enabled: user.enabled === 1,
    };
    setNewUser(initialForm);
    originalUser.current = initialForm;
    setIsDrawerOpen(true);
  };

  const handleSaveUser = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUser.email) return;

    if (editingUser && originalUser.current) {
      const original = {
        first_name: (originalUser.current.first_name || '').trim(),
        last_name: (originalUser.current.last_name || '').trim(),
        role: originalUser.current.role,
        enabled: originalUser.current.enabled ? 1 : 0,
      };
      const current = {
        first_name: (newUser.first_name || '').trim(),
        last_name: (newUser.last_name || '').trim(),
        role: newUser.role,
        enabled: newUser.enabled ? 1 : 0,
      };
      if (!newUser.password && JSON.stringify(original) === JSON.stringify(current)) {
        showToast.warning('No changes in document');
        return;
      }
    }

    setSaving(true);
    try {
      await call.post('trevo.trevo.api.trevo_staff.save_staff', {
        email: editingUser ? editingUser.name : newUser.email,
        first_name: newUser.first_name,
        last_name: newUser.last_name,
        role: newUser.role,
        password: newUser.password || undefined,
        enabled: newUser.enabled ? 1 : 0,
        branch: activeBranchId,
        is_new: editingUser ? 0 : 1,
      });
      fetchUsers();
      setIsDrawerOpen(false);
      showToast.success(editingUser ? 'Staff member updated' : 'Staff member added. They can sign in now.');
    } catch (err) {
      console.error('Failed to save User', err);
      showToast.error(parseFrappeError(err, 'Could not save this staff member'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        className="mb-0"
        title="Staff"
        description="People who can sign in, and the roles they have."
        actions={
          <>
          <Button
            onClick={openAddDrawer}
            className="gap-1.5"
          >
            <Plus className="w-4 h-4" />
            <span>Add staff</span>
          </Button>
          </>
        }
      />

      {loading ? (
        <div className="overflow-hidden rounded-xl border border-border bg-card shadow-xs">
          <SkeletonRows rows={5} />
        </div>
      ) : users.length === 0 ? (
        <EmptyState
          icon={<Users />}
          title="No staff yet"
          text="Add your team and give each person a role for this branch."
          action={
            <Button onClick={openAddDrawer} className="gap-1.5">
              <Plus className="w-4 h-4" />
              <span>Add staff</span>
            </Button>
          }
        />
      ) : (
        <div className="bg-card rounded-xl border border-border shadow-xs overflow-hidden">
          <table className="responsive-table w-full text-left text-body text-gray-600">
            <thead className="bg-gray-50 border-b border-gray-100 text-xs uppercase text-gray-500 font-semibold">
              <tr>
                <th className="px-6 py-4">Staff member</th>
                <th className="px-6 py-4">Email / login ID</th>
                <th className="px-6 py-4">Role</th>
                <th className="px-6 py-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {users.map((user) => (
                <tr key={user.name} className="hover:bg-primary/10 transition-colors">
                  <td className="px-6 py-4" data-label="Staff member">
                    <div className="flex items-center gap-3">
                      <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center text-primary font-bold text-xs uppercase shrink-0">
                        {(user.first_name || user.email || user.name || '?').charAt(0)}
                      </div>
                      <div className="font-semibold text-gray-900">
                        {user.full_name || [user.first_name, user.last_name].filter(Boolean).join(' ') || user.name}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-600 font-medium" data-label="Email / login ID">
                    {user.email}
                  </td>
                  <td className="px-6 py-4" data-label="Role">
                    <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary text-xs">
                      <ShieldCheck className="w-3 h-3 mr-1" />
                      {STAFF_ROLES.find((r) => r.value === getDisplayRole(user))?.label ?? roleLabel(getDisplayRole(user))}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right" data-label="Actions">
                    <div className="flex justify-end gap-1">
                      {staffRole(user.roles) === 'Trevo Manager' && (
                        <Button
                          variant="ghost"
                          size="sm"
                          type="button"
                          aria-label={`Set PIN for ${user.full_name || user.name}`}
                          title="Set or reset manager PIN"
                          onClick={() => openManagerPinDialog(user)}
                          className="cursor-pointer text-gray-500 hover:text-primary"
                        >
                          <KeyRound className="w-4 h-4" />
                        </Button>
                      )}
                      <Button
                        variant="ghost"
                        size="sm"
                        type="button"
                        aria-label={`Edit ${user.full_name || user.name}`}
                        onClick={() => openEditDrawer(user)}
                        className="cursor-pointer text-gray-500 hover:text-primary"
                      >
                        <Edit2 className="w-4 h-4" />
                      </Button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Add/Edit SideDrawer */}
      <SideDrawer
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        title={editingUser ? 'Edit staff' : 'Add staff'}
      >
        <form onSubmit={handleSaveUser} className="space-y-5 text-sm">
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label htmlFor="staff-first-name" className="block font-semibold text-gray-700 mb-1.5">First Name</label>
              <Input
                id="staff-first-name"
                value={newUser.first_name}
                onChange={(e) => setNewUser({ ...newUser, first_name: e.target.value })}
                required
              />
            </div>
            <div>
              <label htmlFor="staff-last-name" className="block font-semibold text-gray-700 mb-1.5">Last Name</label>
              <Input
                id="staff-last-name"
                value={newUser.last_name}
                onChange={(e) => setNewUser({ ...newUser, last_name: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label htmlFor="staff-email" className="block font-semibold text-gray-700 mb-1.5">Email / login ID</label>
            <Input
              id="staff-email"
              type="email"
              value={newUser.email}
              onChange={(e) => setNewUser({ ...newUser, email: e.target.value })}
              required
              disabled={!!editingUser}
            />
          </div>

          <div>
            <label htmlFor="role" className="block font-semibold text-gray-700 mb-1.5">Role</label>
            <SearchableSelect
              id="role"
              value={newUser.role}
              onChange={(_, value) => setNewUser({ ...newUser, role: value })}
              options={STAFF_ROLES}
            />
          </div>

          <div>
            <label htmlFor="staff-password" className="block font-semibold text-gray-700 mb-1.5">
              {editingUser ? 'New password' : 'Password'}
            </label>
            <Input
              id="staff-password"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={newUser.password}
              onChange={(e) => setNewUser({ ...newUser, password: e.target.value })}
              required={!editingUser}
            />
            <p className="mt-1 text-xs text-gray-500">
              {editingUser ? 'Leave empty to keep the current one.' : 'At least 8 characters. They sign in with the email and this password.'}
            </p>
          </div>

          <div className="pt-6 flex justify-end gap-3 border-t mt-4 border-gray-100">
            <Button type="button" variant="outline" onClick={() => setIsDrawerOpen(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" className="bg-primary hover:bg-primary/90 text-white px-6 flex items-center gap-2" disabled={saving}>
              {editingUser ? 'Save Changes' : 'Add staff'}
            </Button>
          </div>
        </form>
      </SideDrawer>

      <Dialog
        open={!!pinTarget}
        onOpenChange={(open) => {
          if (!open && !savingPin) setPinTarget(null);
        }}
      >
        <DialogContent className="w-full max-w-sm bg-white">
          <DialogHeader>
            <DialogTitle>Set manager PIN</DialogTitle>
            <DialogDescription>
              {pinTarget?.full_name || pinTarget?.name} can use this PIN to approve refunds. It is stored as a one-way hash and cannot be viewed.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleSaveManagerPin} className="space-y-4">
            <div className="space-y-1.5">
              <label htmlFor="manager-pin" className="text-sm font-medium text-gray-800">New PIN</label>
              <Input
                id="manager-pin"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                minLength={4}
                maxLength={6}
                value={managerPin}
                onChange={(event) => setManagerPin(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="4 to 6 digits"
                required
                disabled={savingPin}
              />
            </div>
            <div className="space-y-1.5">
              <label htmlFor="manager-pin-confirm" className="text-sm font-medium text-gray-800">Confirm PIN</label>
              <Input
                id="manager-pin-confirm"
                type="password"
                inputMode="numeric"
                autoComplete="new-password"
                minLength={4}
                maxLength={6}
                value={managerPinConfirmation}
                onChange={(event) => setManagerPinConfirmation(event.target.value.replace(/\D/g, '').slice(0, 6))}
                placeholder="Enter the PIN again"
                required
                disabled={savingPin}
              />
            </div>
            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                className="cursor-pointer"
                onClick={() => setPinTarget(null)}
                disabled={savingPin}
              >
                Cancel
              </Button>
              <Button type="submit" className="cursor-pointer" disabled={savingPin || managerPin.length < 4 || managerPinConfirmation.length < 4}>
                {savingPin ? 'Saving...' : 'Save PIN'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default UserPage;
