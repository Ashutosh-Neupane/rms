import React from 'react';
import { useConfigure } from '../../../context/ConfigureContext';
import { generateRandomPassword } from '../../../utils/password';
import type { UserData } from '../../../context/ConfigureContext';
import { Input, Button } from '@trevo/ui';
import { Plus, Trash2, Eye, EyeOff } from 'lucide-react';
import { SearchableSelect } from '../../common/SearchableSelect';

interface UserRowProps {
  user: UserData;
  usersLength: number;
  updateUser: (id: string, user: Partial<UserData>) => void;
  deleteUser: (id: string) => void;
}

function UserRow({ user, usersLength, updateUser, deleteUser }: UserRowProps) {
  const [showPassword, setShowPassword] = React.useState(false);

  return (
    <div
      key={user.id}
      className="py-2 flex flex-col md:flex-row md:items-center gap-3"
    >
      <div className="flex-1 grid grid-cols-1 md:grid-cols-4 gap-3">
        <div>
          <label htmlFor={`user-name-${user.id}`} className="sr-only">
            User Name
          </label>
          <Input
            id={`user-name-${user.id}`}
            type="text"
            value={user.name}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateUser(user.id, { name: e.target.value })}
            placeholder="Full Name"
            className="w-full text-sm bg-white"
          />
        </div>

        <div>
          <label htmlFor={`user-email-${user.id}`} className="sr-only">
            Email Address
          </label>
          <Input
            id={`user-email-${user.id}`}
            type="email"
            value={user.email}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateUser(user.id, { email: e.target.value })}
            placeholder="user@example.com"
            className="w-full text-sm bg-white"
          />
        </div>

        <div className="relative">
          <label htmlFor={`user-password-${user.id}`} className="sr-only">
            Password
          </label>
          <Input
            id={`user-password-${user.id}`}
            type={showPassword ? 'text' : 'password'}
            value={user.passwordPlaceholder}
            onChange={(e: React.ChangeEvent<HTMLInputElement>) => updateUser(user.id, { passwordPlaceholder: e.target.value })}
            placeholder="Password"
            className="w-full text-sm bg-white pr-9"
            autoComplete="new-password"
          />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => setShowPassword(!showPassword)}
            className="absolute right-0 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground active:scale-100"
            title={showPassword ? "Hide password" : "Show password"}
            aria-label={showPassword ? "Hide password" : "Show password"}
          >
            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
          </Button>
        </div>

        <div>
          <label htmlFor={`user-role-${user.id}`} className="sr-only">
            Role
          </label>
          <SearchableSelect
            id={`user-role-${user.id}`}
            value={user.role}
            options={[
              { value: 'Trevo Cashier', label: 'Cashier' },
              { value: 'Trevo Captain', label: 'Captain' },
              { value: 'Trevo Manager', label: 'Manager' },
            ]}
            onChange={(_, val) => updateUser(user.id, { role: val })}
          />
        </div>
      </div>

      {usersLength > 1 && (
        <Button
          type="button"
          variant="ghost"
          onClick={() => deleteUser(user.id)}
          className="text-red-500 hover:text-red-700 hover:bg-red-50 self-end md:self-center shrink-0 p-2 h-auto"
          title="Delete User"
          aria-label="Delete user"
        >
          <Trash2 className="w-4 h-4" />
        </Button>
      )}
    </div>
  );
}

export function UserSection() {
  const { users, addUser, updateUser, deleteUser } = useConfigure();

  const handleAdd = () => {
    addUser({
      name: '',
      email: '',
      passwordPlaceholder: generateRandomPassword(),
      role: 'Trevo Cashier',
    });
  };

  return (
    <div className="space-y-6">
      <div className="space-y-3">
        {/* Header Row */}
        <div className="hidden md:flex gap-3 px-2 text-xs font-medium text-muted-foreground">
          <div className="flex-1">User Name</div>
          <div className="flex-1">Email Address</div>
          <div className="flex-1">Password</div>
          <div className="flex-1">Role</div>
          {users.length > 1 && <div className="w-8"></div>}
        </div>

        {users.map((user) => (
          <UserRow
            key={user.id}
            user={user}
            usersLength={users.length}
            updateUser={updateUser}
            deleteUser={deleteUser}
          />
        ))}
      </div>

      <Button
        type="button"
        variant="outline"
        onClick={handleAdd}
        className="w-full py-2.5 border-dashed border-primary text-primary hover:bg-primary/10 flex items-center justify-center gap-2 text-sm font-medium"
      >
        <Plus className="w-4 h-4" />
        Add User
      </Button>
    </div>
  );
}
