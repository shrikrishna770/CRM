import { NextResponse } from 'next/server';
import { LeadService } from '@/services/leadService';
import { LeadLogService } from '@/services/leadLogService';
import { UserService } from '@/services/userService';
import { requireUser } from '@/lib/session';
import { ASSIGNABLE_ROLES } from '@/lib/constants';

export const dynamic = 'force-dynamic';

// Manually assign / reassign / unassign leads. Body: { leadIds: string[], assigneeId: string | null }
export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, ['admin', 'manager']);
    if (auth.error) return auth.error;
    const { user } = auth;

    const { leadIds, assigneeId } = await request.json();
    if (!Array.isArray(leadIds) || leadIds.length === 0) {
      return NextResponse.json({ message: 'Select at least one lead' }, { status: 400 });
    }
    if (leadIds.length > 5000) {
      return NextResponse.json({ message: 'Too many leads in one request (max 5000)' }, { status: 400 });
    }

    let assignee: { id: string; name: string } | null = null;
    if (assigneeId) {
      const users = await UserService.getUsers();
      const found = users.find((u) => u.id === assigneeId && (ASSIGNABLE_ROLES as readonly string[]).includes(u.role));
      if (!found) return NextResponse.json({ message: 'Employee not found' }, { status: 400 });
      assignee = { id: found.id, name: found.name };
    }

    const count = await LeadService.assignMany(leadIds, assignee);

    // Per-lead audit trail (capped so a huge bulk assign stays fast)
    if (leadIds.length <= 500) {
      for (const leadId of leadIds) {
        await LeadLogService.createLog({
          leadId,
          type: 'assignment',
          creatorId: user.id,
          creatorRole: user.role,
          creatorName: user.name,
          description: assignee ? `Assigned to ${assignee.name}` : 'Unassigned',
        });
      }
    }

    return NextResponse.json({
      message: assignee ? `${count} lead(s) assigned to ${assignee.name}` : `${count} lead(s) unassigned`,
      count,
    });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to assign leads' }, { status: 500 });
  }
}
