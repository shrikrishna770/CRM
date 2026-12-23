import { NextResponse } from 'next/server';
import { LeadLogService } from '@/services/leadLogService';
import { LeadService } from '@/services/leadService';
import { requireUser } from '@/lib/session';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request);
    if (auth.error) return auth.error;
    const { id } = await params;
    const lead = await LeadService.getLeadById(id);
    if (!lead || (auth.user.role === 'sales_rep' && lead.assignedTo !== auth.user.id)) {
      return NextResponse.json({ message: 'Lead not found' }, { status: 404 });
    }
    const logs = await LeadLogService.getLogsByLeadId(id);
    return NextResponse.json({ logs });
  } catch (error: any) {
    return NextResponse.json(
      { message: error?.message || 'Failed to fetch logs' },
      { status: 500 }
    );
  }
}

export async function POST(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request, ['admin', 'manager', 'sales_rep']);
    if (auth.error) return auth.error;
    const { user } = auth;
    const { id } = await params;
    const { description, details } = await request.json();

    const lead = await LeadService.getLeadById(id);
    if (!lead || (user.role === 'sales_rep' && lead.assignedTo !== user.id)) {
      return NextResponse.json({ message: 'Lead not found' }, { status: 404 });
    }
    if (!description) {
      return NextResponse.json({ message: 'Description is required' }, { status: 400 });
    }

    // Only free-text notes can be added by hand; system log types are written by the server.
    const log = await LeadLogService.createLog({
      leadId: id,
      type: 'manual_note',
      creatorId: user.id,
      creatorRole: user.role,
      creatorName: user.name,
      description,
      details,
    });

    return NextResponse.json({ message: 'Log added successfully', log });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to create log' }, { status: 500 });
  }
}
