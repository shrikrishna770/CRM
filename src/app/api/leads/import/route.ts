import { NextResponse } from 'next/server';
import { LeadService } from '@/services/leadService';
import { LeadLogService } from '@/services/leadLogService';
import { UserService } from '@/services/userService';
import { requireUser } from '@/lib/session';
import { ASSIGNABLE_ROLES } from '@/lib/constants';
import { Lead } from '@/types';

export const dynamic = 'force-dynamic';

const MAX_ROWS = 2000; // per request; the UI uploads in chunks of 500

export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, ['admin', 'manager', 'sales_rep']);
    if (auth.error) return auth.error;
    const { user } = auth;

    const body = await request.json();
    const newLeads = body.leads;

    if (!Array.isArray(newLeads) || newLeads.length === 0) {
      return NextResponse.json({ message: 'Invalid or empty leads array provided' }, { status: 400 });
    }
    if (newLeads.length > MAX_ROWS) {
      return NextResponse.json({ message: `Too many rows in one request (max ${MAX_ROWS}). Upload in smaller batches.` }, { status: 400 });
    }

    // Who gets these leads: reps import for themselves; admin/manager may pick an employee
    // (body.assigneeId) and/or use an "Assigned To" email column per row.
    const users = await UserService.getUsers();
    const assignable = users.filter((u) => (ASSIGNABLE_ROLES as readonly string[]).includes(u.role));
    const byEmail = new Map(assignable.map((u) => [u.email.toLowerCase(), u]));
    let defaultAssignee = null as (typeof assignable)[number] | null;
    if (user.role === 'sales_rep') {
      defaultAssignee = user;
    } else if (body.assigneeId) {
      defaultAssignee = assignable.find((u) => u.id === body.assigneeId) || null;
      if (!defaultAssignee) {
        return NextResponse.json({ message: 'Selected employee not found' }, { status: 400 });
      }
    }

    const nowIso = new Date().toISOString();
    const today = nowIso.split('T')[0];
    const rows: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>[] = newLeads.map((item: any) => {
      const services = Array.isArray(item.services)
        ? item.services
        : String(item.services || item['Services'] || '')
            .split(/[,;]/)
            .map((s: string) => s.trim())
            .filter(Boolean);

      let assignee = defaultAssignee;
      const rowEmail = String(item.assignedTo || item['Assigned To'] || '').trim().toLowerCase();
      if (user.role !== 'sales_rep' && rowEmail && byEmail.has(rowEmail)) assignee = byEmail.get(rowEmail)!;

      return {
        companyName: item.companyName || item['Company Name'] || 'Unknown Company',
        userName: item.userName || item['User Name'] || 'Unknown User',
        email: item.email || item['Email'] || 'no-email@crm.com',
        phoneNumber: String(item.phoneNumber || item['Phone Number'] || '').trim(),
        leadStatus: item.leadStatus || item['Lead Status'] || 'New',
        services,
        leadAssignDate: item.leadAssignDate || item['Lead Assign Date'] || today,
        lastFollowDate: item.lastFollowDate || item['Last Follow Date'] || today,
        followUpStatus: item.followUpStatus || item['Follow Up Status'] || 'Pending',
        remark: item.remark || item['Remark'] || item['Remarks'] || 'Imported via CRM',
        ...(assignee
          ? { assignedTo: assignee.id, assignedToName: assignee.name, assignedAt: nowIso, leadAssignDate: today }
          : {}),
      };
    });

    // Skip duplicates: same phone already in the CRM, or repeated inside this file.
    const existing = await LeadService.findExistingPhones(rows.map((r) => r.phoneNumber));
    const seen = new Set<string>();
    const toInsert = rows.filter((r) => {
      if (!r.phoneNumber) return true;
      if (existing.has(r.phoneNumber) || seen.has(r.phoneNumber)) return false;
      seen.add(r.phoneNumber);
      return true;
    });
    const skipped = rows.length - toInsert.length;

    const newIds = toInsert.length ? await LeadService.createMany(toInsert) : [];
    const imported = newIds.length;

    // One audit entry per imported lead (who imported it, and who it went to)
    if (newIds.length) {
      await LeadLogService.createMany(
        newIds.map((leadId, i) => ({
          leadId,
          type: 'creation' as const,
          creatorId: user.id,
          creatorRole: user.role,
          creatorName: user.name,
          description: toInsert[i].assignedToName
            ? `Imported by ${user.name} and assigned to ${toInsert[i].assignedToName}`
            : `Imported by ${user.name}`,
        }))
      );
    }

    return NextResponse.json({
      message:
        `Successfully imported ${imported} lead(s)` +
        (skipped ? `, skipped ${skipped} duplicate phone number(s)` : '') +
        (defaultAssignee ? ` and assigned to ${defaultAssignee.name}` : ''),
      importedCount: imported,
      skippedDuplicates: skipped,
    });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to import leads' }, { status: 500 });
  }
}
