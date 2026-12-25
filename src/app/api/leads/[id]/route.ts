import { NextResponse } from 'next/server';
import { LeadService } from '@/services/leadService';
import { LeadLogService } from '@/services/leadLogService';
import { requireUser } from '@/lib/session';
import { Lead, CallOutcome, User } from '@/types';
import { CALL_OUTCOMES } from '@/lib/constants';
import { validateLeadUpdate } from '@/lib/validation';

const canAccess = (user: User, lead: Lead) => user.role !== 'sales_rep' || lead.assignedTo === user.id;

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const auth = await requireUser(request);
  if (auth.error) return auth.error;
  const { id } = await params;
  const lead = await LeadService.getLeadById(id);
  if (!lead || !canAccess(auth.user, lead)) {
    return NextResponse.json({ message: 'Lead not found' }, { status: 404 });
  }
  return NextResponse.json({ lead });
}

export async function PUT(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  try {
    const auth = await requireUser(request, ['admin', 'manager', 'sales_rep']);
    if (auth.error) return auth.error;
    const { user } = auth;

    const { id } = await params;
    const body = await request.json();
    const data = (body.data || {}) as Partial<Lead> & { callOutcome?: CallOutcome | '' };

    const existingLead = await LeadService.getLeadById(id);
    if (!existingLead || !canAccess(user, existingLead)) {
      return NextResponse.json({ message: 'Lead not found' }, { status: 404 });
    }

    const isAdmin = user.role === 'admin';
    let allowedUpdates: Partial<Lead> = {};

    if (isAdmin) {
      // Admin can edit contact/pipeline fields (whitelisted + validated); assignment goes through /api/leads/assign
      const checked = validateLeadUpdate(data as Record<string, any>);
      if (checked.error) return NextResponse.json({ message: checked.error }, { status: 400 });
      allowedUpdates = checked.value as Partial<Lead>;
    } else {
      // Everyone else can ONLY update the call workflow fields
      const checked = validateLeadUpdate(data as Record<string, any>, ['leadStatus', 'followUpStatus', 'remark']);
      if (checked.error) return NextResponse.json({ message: checked.error }, { status: 400 });
      allowedUpdates = {
        leadStatus: (checked.value!.leadStatus ?? existingLead.leadStatus) as Lead['leadStatus'],
        followUpStatus: (checked.value!.followUpStatus ?? existingLead.followUpStatus) as Lead['followUpStatus'],
        remark: (checked.value!.remark ?? existingLead.remark) as string,
      };
    }

    const outcome = data.callOutcome || '';
    if (outcome) {
      if (!CALL_OUTCOMES.some((o) => o.id === outcome)) {
        return NextResponse.json({ message: 'Invalid call outcome' }, { status: 400 });
      }
      allowedUpdates.callOutcome = outcome;
      allowedUpdates.lastFollowDate = new Date().toISOString().split('T')[0];
    }

    const updatedLead = await LeadService.updateLead(id, allowedUpdates);

    if (updatedLead) {
      const actor = { creatorId: user.id, creatorRole: user.role, creatorName: user.name };

      // 0. Call log (powers "calls made / connected" in reports)
      if (outcome) {
        const label = CALL_OUTCOMES.find((o) => o.id === outcome)?.label || outcome;
        await LeadLogService.createLog({
          leadId: id,
          type: 'call',
          ...actor,
          outcome,
          description: `Call logged: ${label}`,
          details: allowedUpdates.remark || undefined,
        });
      }

      // 1. Status Change Log
      if (allowedUpdates.leadStatus && allowedUpdates.leadStatus !== existingLead.leadStatus) {
        await LeadLogService.createLog({
          leadId: id,
          type: 'status_change',
          ...actor,
          description: `Lead status updated to ${allowedUpdates.leadStatus}`,
          details: `${existingLead.leadStatus} → ${allowedUpdates.leadStatus}`,
        });
      }

      // 2. Follow-Up Status Change Log
      if (allowedUpdates.followUpStatus && allowedUpdates.followUpStatus !== existingLead.followUpStatus) {
        await LeadLogService.createLog({
          leadId: id,
          type: 'followup_change',
          ...actor,
          description: `Follow-up status updated to ${allowedUpdates.followUpStatus}`,
          details: `${existingLead.followUpStatus} → ${allowedUpdates.followUpStatus}`,
        });
      }

      // 3. Remark Change Log
      if (allowedUpdates.remark !== undefined && allowedUpdates.remark !== existingLead.remark) {
        await LeadLogService.createLog({
          leadId: id,
          type: 'remark_change',
          ...actor,
          description: allowedUpdates.remark ? 'Activity notes / remarks updated' : 'Cleared activity notes',
          details: allowedUpdates.remark || undefined,
        });
      }

      // 4. Admin field updates
      if (isAdmin) {
        const fieldsToCheck: (keyof Lead)[] = [
          'companyName', 'userName', 'email', 'phoneNumber', 'services', 'leadAssignDate', 'lastFollowDate',
        ];
        const changedFields = fieldsToCheck.filter(
          (f) =>
            allowedUpdates[f] !== undefined &&
            JSON.stringify(existingLead[f]) !== JSON.stringify(allowedUpdates[f])
        );
        if (changedFields.length > 0) {
          await LeadLogService.createLog({
            leadId: id,
            type: 'field_update',
            ...actor,
            description: `Updated lead contact information`,
            details: `Changed fields: ${changedFields
              .map((f) => f.replace(/([A-Z])/g, ' $1').toLowerCase())
              .join(', ')}`,
          });
        }
      }
    }

    return NextResponse.json({
      message: isAdmin ? 'Lead updated successfully by Admin' : 'Lead status & remarks updated successfully',
      lead: updatedLead,
    });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to update lead' }, { status: 500 });
  }
}
