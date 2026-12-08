import React, { useState, useEffect, useCallback, useRef } from 'react';
import { useBranchContext } from '../../context/BranchContext';
import { Users, Plus, ShieldCheck, Edit2 } from 'lucide-react';
import { Button, Badge, Input, showToast, PageHeader, EmptyState, SkeletonRows } from '@ury/ui';
import { SearchableSelect } from '../../components/common/SearchableSelect';
import { dashboardService } from '../../services/dashboard';
import { call, parseFrappeError, roleLabel } from '@ury/core';
import type { FrappeResponse } from '@ury/core';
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

interface FrappeUserRecord extends UserRecord {
  roles: Array<{ role: string }>;
}

interface UserForm {
  first_name: string;
  last_name: string;
  email: string;
  role: string;
  enabled: boolean;
}

export const UserPage: React.FC = () => {
  const { activeBranchId } = useBranchContext();
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);
  const [editingUser, setEditingUser] = useState<UserRecord | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const [newUser, setNewUser] = useState<UserForm>({
    first_name: '',
    last_name: '',
    email: '',
    role: 'URY Cashier',
    enabled: true,
  });
  const originalUser = useRef<UserForm | null>(null);
  const [allRoles, setAllRoles] = useState<{name: string}[]>([]);

  const fetchRoles = useCallback(async () => {
    try {
      const res = await call<FrappeResponse<Array<{ name: string }>>>('frappe.client.get_list', { doctype: 'Role', fields: ['name'], limit: 1000 });
      setAllRoles(res.message);
    } catch (err) {
      console.error('Failed to fetch roles', err);
      setAllRoles([]);
    }
  }, []);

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
    fetchRoles();
    return () => {
      active = false;
    };
  }, [fetchRoles, fetchUsers]);

  const getDisplayRole = (user: UserRecord): string => {
    if (user.roles && Array.isArray(user.roles) && user.roles.length > 0) {
      return user.roles[0].role;
    }
    return 'User';
  };

  const openAddDrawer = () => {
    setEditingUser(null);
    setNewUser({ first_name: '', last_name: '', email: '', role: 'URY Cashier', enabled: true });
    setIsDrawerOpen(true);
  };

  const openEditDrawer = async (user: UserRecord) => {
    setEditingUser(user);
    let userRole = 'URY Cashier';

    try {
      const fullUserRes = await call<FrappeResponse<FrappeUserRecord>>('frappe.client.get', {
        doctype: 'User',
        name: user.name,
      });
      const fullUser = fullUserRes.message;

      if (fullUser.roles && Array.isArray(fullUser.roles) && fullUser.roles.length > 0) {
        userRole = fullUser.roles[0].role;
      }
    } catch (err) {
      console.error('Failed to fetch user roles', err);
    }
    
    if (userRole === 'URY Cashier' && user.roles && Array.isArray(user.roles) && user.roles.length > 0) {
      userRole = user.roles[0].role;
    }

    const initialForm = {
      first_name: user.first_name || '',
      last_name: user.last_name || '',
      email: user.email || '',
      role: userRole,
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
      if (JSON.stringify(original) === JSON.stringify(current)) {
        showToast.warning('No changes in document');
        return;
      }
    }

    setSaving(true);
    try {
      if (editingUser) {
        await call('frappe.client.set_value', {
          doctype: 'User',
          name: editingUser.name,
          fieldname: {
            first_name: newUser.first_name,
            last_name: newUser.last_name,
            enabled: newUser.enabled ? 1 : 0,
          },
        });

        if (newUser.role) {
          const fullUserRes = await call<FrappeResponse<FrappeUserRecord>>('frappe.client.get', {
            doctype: 'User',
            name: editingUser.name,
          });
          const fullUser = fullUserRes.message;

          let updatedRoles = fullUser.roles && Array.isArray(fullUser.roles) ? [...fullUser.roles] : [];
          updatedRoles = [{ role: newUser.role }];

          await call('frappe.client.set_value', {
            doctype: 'User',
            name: editingUser.name,
            fieldname: 'roles',
            value: updatedRoles,
          });
        }
      } else {
        await call('frappe.client.insert', {
          doc: {
            doctype: 'User',
            email: newUser.email,
            first_name: newUser.first_name,
            last_name: newUser.last_name,
            send_welcome_email: 1,
            enabled: newUser.enabled ? 1 : 0,
            roles: [{ role: newUser.role }],
          },
        });
      }
      fetchUsers();
      setIsDrawerOpen(false);
      showToast.success(`User ${editingUser ? 'updated' : 'added'} successfully`);
    } catch (err) {
      console.error('Failed to save User', err);
      showToast.error(parseFrappeError(err, 'Failed to save User'));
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
                        {user.first_name || user.full_name || user.name}
                      </div>
                    </div>
                  </td>
                  <td className="px-6 py-4 text-gray-600 font-medium" data-label="Email / login ID">
                    {user.email}
                  </td>
                  <td className="px-6 py-4" data-label="Role">
                    <Badge variant="outline" className="border-primary/20 bg-primary/10 text-primary text-xs">
                      <ShieldCheck className="w-3 h-3 mr-1" />
                      {roleLabel(getDisplayRole(user))}
                    </Badge>
                  </td>
                  <td className="px-6 py-4 text-right" data-label="Actions">
                    <Button variant="ghost" size="sm" onClick={() => openEditDrawer(user)} className="text-gray-500 hover:text-primary">
                      <Edit2 className="w-4 h-4" />
                    </Button>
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
              options={
                allRoles.length > 0 
                  ? allRoles.map(r => ({ value: r.name, label: roleLabel(r.name) }))
                  : [
                      { value: 'URY Cashier', label: 'Cashier' },
                      { value: 'URY Waiter', label: 'Waiter' },
                      { value: 'URY Manager', label: 'Manager' },
                    ]
              }
            />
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
    </div>
  );
};

export default UserPage;
