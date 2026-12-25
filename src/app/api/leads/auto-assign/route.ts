import { NextResponse } from 'next/server';
import { LeadService } from '@/services/leadService';
import { UserService } from '@/services/userService';
import { requireUser } from '@/lib/session';
import { ASSIGNABLE_ROLES } from '@/lib/constants';
import { startOfDay } from '@/lib/tz';

export const dynamic = 'force-dynamic';

/**
 * Daily auto-distribution. Body: { perEmployeePerDay: number, employeeIds: string[] }
 * Each employee may receive at most `perEmployeePerDay` leads per calendar day (server time),
 * counting leads already given to them today. Takes the OLDEST unassigned leads first and deals
 * them round-robin so everyone gets an even mix.
 */
export async function POST(request: Request) {
  try {
    const auth = await requireUser(request, ['admin', 'manager']);
    if (auth.error) return auth.error;

    const { perEmployeePerDay, employeeIds } = await request.json();
    const quota = Math.floor(Number(perEmployeePerDay));
    if (!quota || quota < 1 || quota > 5000) {
      return NextResponse.json({ message: 'Leads per employee per day must be between 1 and 5000' }, { status: 400 });
    }
    if (!Array.isArray(employeeIds) || employeeIds.length === 0) {
      return NextResponse.json({ message: 'Select at least one employee' }, { status: 400 });
    }

    const users = await UserService.getUsers();
    const employees = users.filter(
      (u) => employeeIds.includes(u.id) && (ASSIGNABLE_ROLES as readonly string[]).includes(u.role)
    );
    if (employees.length === 0) {
      return NextResponse.json({ message: 'No valid employees selected' }, { status: 400 });
    }

    const since = startOfDay().toISOString(); // business day in the company timezone (IST by default)

    // Remaining capacity per employee today
    const slots = new Map<string, number>();
    for (const e of employees) {
      const already = await LeadService.countAssignedSince(e.id, since);
      slots.set(e.id, Math.max(0, quota - already));
    }
    const totalSlots = [...slots.values()].reduce((a, b) => a + b, 0);
    if (totalSlots === 0) {
      return NextResponse.json({
        message: `Everyone selected has already reached ${quota} leads today.`,
        assigned: [],
        totalAssigned: 0,
      });
    }

    const pool = await LeadService.getUnassigned(totalSlots);
    const buckets = new Map<string, string[]>(employees.map((e) => [e.id, []]));
    let i = 0;
    for (const lead of pool) {
      // next employee (round-robin) that still has capacity
      let tries = 0;
      while (tries < employees.length && (slots.get(employees[i % employees.length].id) ?? 0) <= 0) {
        i++;
        tries++;
      }
      if (tries >= employees.length) break;
      const emp = employees[i % employees.length];
      buckets.get(emp.id)!.push(lead.id);
      slots.set(emp.id, (slots.get(emp.id) ?? 0) - 1);
      i++;
    }

    const assigned = [];
    for (const e of employees) {
      const ids = buckets.get(e.id)!;
      // atomic claim: leads taken by a concurrent request in the meantime are skipped, not double-assigned
      const claimed = ids.length ? await LeadService.assignMany(ids, { id: e.id, name: e.name }, { onlyUnassigned: true }) : 0;
      assigned.push({ employeeId: e.id, name: e.name, assigned: claimed });
    }
    const totalAssigned = assigned.reduce((a, b) => a + b.assigned, 0);

    return NextResponse.json({
      message:
        totalAssigned === 0
          ? 'No unassigned leads available.'
          : `Distributed ${totalAssigned} lead(s) across ${employees.length} employee(s).` +
            (pool.length < totalSlots ? ' Ran out of unassigned leads before every quota was filled.' : ''),
      assigned,
      totalAssigned,
    });
  } catch (error: any) {
    return NextResponse.json({ message: error?.message || 'Failed to auto-assign leads' }, { status: 500 });
  }
}
