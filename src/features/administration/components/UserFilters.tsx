import { useState, type ReactNode } from 'react';
import { ROLE_DEFINITIONS } from '@/src/app/config/roles';
import { Input, Label, Select } from '@/src/components/ui/FormControls';
import type { UserRecord } from '@/src/types/domain';

/** The search and role filter that the user list and the permission list share. */
export function useUserFilters() {
  const [q, setQ] = useState('');
  const [role, setRole] = useState('');
  const text = q.trim().toLowerCase();
  return {
    q,
    setQ,
    role,
    setRole,
    active: Boolean(text || role),
    clear: () => {
      setQ('');
      setRole('');
    },
    matches: (user: UserRecord) =>
      (!role || user.roles.some((r) => r === role)) && (!text || [user.displayName, user.email].some((v) => v.toLowerCase().includes(text))),
  };
}

export function UserFilters({ filters, children }: { filters: ReturnType<typeof useUserFilters>; children?: ReactNode }) {
  return (
    <div role="search" aria-label="Users" className="grid gap-3 border-b border-slate-200 px-4 py-4 sm:grid-cols-2 sm:px-5 lg:grid-cols-4">
      <div className={children ? undefined : 'lg:col-span-2'}>
        <Label htmlFor="user-search">Search</Label>
        <Input id="user-search" type="search" placeholder="Name or email" value={filters.q} onChange={(e) => filters.setQ(e.target.value)} />
      </div>
      <div>
        <Label htmlFor="user-role">Role</Label>
        <Select id="user-role" value={filters.role} onChange={(e) => filters.setRole(e.target.value)}>
          <option value="">All roles</option>
          {ROLE_DEFINITIONS.map((r) => (
            <option key={r.code} value={r.code}>
              {r.label}
            </option>
          ))}
        </Select>
      </div>
      {children}
    </div>
  );
}
