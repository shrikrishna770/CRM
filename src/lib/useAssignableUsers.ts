'use client';

import { useEffect, useState } from 'react';

export interface Assignee {
  id: string;
  name: string;
  email: string;
  role: string;
}

/** Employees leads can be assigned to. Only fetched for admin/manager (others get an empty list). */
export function useAssignableUsers(enabled: boolean): Assignee[] {
  const [users, setUsers] = useState<Assignee[]>([]);
  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    fetch('/api/users/assignable', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : { users: [] }))
      .then((d) => !cancelled && setUsers(d.users || []))
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [enabled]);
  return users;
}
