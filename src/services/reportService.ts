import { LeadService } from '@/services/leadService';
import { LeadLogService } from '@/services/leadLogService';
import { DealService } from '@/services/dealService';
import { UserService } from '@/services/userService';
import { ASSIGNABLE_ROLES, CONNECTED_OUTCOME_IDS } from '@/lib/constants';

export interface EmployeePerformance {
  userId: string;
  name: string;
  role: string;
  leadsAssignedInRange: number; // handed to them during the period
  leadsAssignedTotal: number; // currently on their plate
  leadsUntouched: number; // assigned and still status "New"
  callsMade: number;
  connectedCalls: number;
  connectRate: number; // connected / calls, 0-100
  statusUpdates: number;
  dealsCreated: number;
  dealValue: number;
  conversionRate: number; // leads converted to deals / connected calls, 0-100
}

export class ReportService {
  static async getPerformance(fromIso: string, toIso: string, onlyUserId?: string): Promise<EmployeePerformance[]> {
    const users = (await UserService.getUsers()).filter(
      (u) => (ASSIGNABLE_ROLES as readonly string[]).includes(u.role) && (!onlyUserId || u.id === onlyUserId)
    );

    const [logs, deals] = await Promise.all([
      LeadLogService.getLogsInRange(fromIso, toIso, ['call', 'status_change', 'deal_converted']),
      DealService.getDeals(),
    ]);
    const dealsInRange = deals.filter((d) => d.createdAt >= fromIso && d.createdAt <= toIso);

    const rows: EmployeePerformance[] = [];
    for (const u of users) {
      const mine = logs.filter((l) => l.creatorId === u.id);
      const calls = mine.filter((l) => l.type === 'call');
      const connected = calls.filter((l) => l.outcome && CONNECTED_OUTCOME_IDS.includes(l.outcome)).length;
      const converted = new Set(mine.filter((l) => l.type === 'deal_converted').map((l) => l.leadId)).size;
      const myDeals = dealsInRange.filter((d) => d.ownerId === u.id);

      const [assignedInRange, assignedTotal, untouched] = await Promise.all([
        LeadService.countAssigned(u.id, { assignedAt: { $gte: fromIso, $lte: toIso } }),
        LeadService.countAssigned(u.id),
        LeadService.countAssigned(u.id, { leadStatus: 'New' }),
      ]);

      rows.push({
        userId: u.id,
        name: u.name,
        role: u.role,
        leadsAssignedInRange: assignedInRange,
        leadsAssignedTotal: assignedTotal,
        leadsUntouched: untouched,
        callsMade: calls.length,
        connectedCalls: connected,
        connectRate: calls.length ? Math.round((connected / calls.length) * 100) : 0,
        statusUpdates: mine.filter((l) => l.type === 'status_change').length,
        dealsCreated: Math.max(myDeals.length, converted),
        dealValue: myDeals.reduce((a, d) => a + d.value, 0),
        conversionRate: connected ? Math.min(100, Math.round((Math.max(myDeals.length, converted) / connected) * 100)) : 0,
      });
    }
    return rows.sort((a, b) => b.callsMade - a.callsMade);
  }
}
