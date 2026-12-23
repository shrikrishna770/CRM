import { NextResponse } from 'next/server';
import { UserService } from '@/services/userService';
import { requireUser } from '@/lib/session';
import { ASSIGNABLE_ROLES } from '@/lib/constants';

export const dynamic = 'force-dynamic';

// Employees that leads can be assigned to (used by assign dropdowns).
export async function GET(request: Request) {
  const auth = await requireUser(request, ['admin', 'manager']);
  if (auth.error) return auth.error;
  const users = await UserService.getUsers();
  return NextResponse.json({
    users: users
      .filter((u) => (ASSIGNABLE_ROLES as readonly string[]).includes(u.role))
      .map((u) => ({ id: u.id, name: u.name, email: u.email, role: u.role })),
  });
}
