import { NextResponse } from 'next/server';
import { SUPER_ADMIN_EMAIL } from '@/lib/config';
import { UserService } from '@/services/userService';
import { UserRole } from '@/types';
import { requireUser } from '@/lib/session';
import { ROLE_IDS } from '@/lib/validation';


export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, ['admin']);
    if (auth.error) return auth.error;
    const body = await request.json();
    const { email, role } = body as { email: string; role: UserRole };

    if (!email || !role) {
      return NextResponse.json(
        { message: 'Email and role are required' },
        { status: 400 }
      );
    }
    if (!ROLE_IDS.includes(role)) {
      return NextResponse.json({ message: `Invalid role "${role}"` }, { status: 400 });
    }
    if (String(email).toLowerCase() === SUPER_ADMIN_EMAIL && role !== 'admin') {
      return NextResponse.json({ message: 'The super administrator must stay an admin' }, { status: 400 });
    }
    if (String(email).toLowerCase() === auth.user.email.toLowerCase() && role !== auth.user.role) {
      return NextResponse.json({ message: 'You cannot change your own role' }, { status: 400 });
    }

    const updatedUser = await UserService.assignRole(email, role);

    return NextResponse.json({
      message: `Role '${role}' assigned to ${email} successfully`,
      user: updatedUser,
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to assign role' },
      { status: 500 }
    );
  }
}

export async function GET(request: Request) {
  const auth = await requireUser(request, ['admin']);
  if (auth.error) return auth.error;
  const users = await UserService.getUsers();
  return NextResponse.json({ users });
}

export async function DELETE(request: Request) {
  try {
    const auth = await requireUser(request, ['admin']);
    if (auth.error) return auth.error;
    const { searchParams } = new URL(request.url);
    const id = searchParams.get('id');

    if (!id) {
      return NextResponse.json(
        { message: 'User ID is required' },
        { status: 400 }
      );
    }

    // Safety check: protect super admin
    const users = await UserService.getUsers();
    const targetUser = users.find(u => u.id === id);
    if (targetUser && targetUser.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
      return NextResponse.json(
        { message: 'Cannot delete the super administrator' },
        { status: 400 }
      );
    }

    const deleted = await UserService.deleteUser(id);

    if (!deleted) {
      return NextResponse.json(
        { message: 'User not found or could not be deleted' },
        { status: 404 }
      );
    }

    return NextResponse.json({
      message: 'User removed from CRM successfully',
    });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to delete user' },
      { status: 500 }
    );
  }
}
