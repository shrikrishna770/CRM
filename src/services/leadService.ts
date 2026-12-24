import { Lead } from '@/types';
import { connectToDatabase, MongoLead } from '@/lib/mongodb';

const mapLead = (l: any): Lead => ({
  id: l.id,
  companyName: l.companyName,
  userName: l.userName,
  email: l.email,
  phoneNumber: l.phoneNumber || '',
  services: l.services || [],
  leadStatus: l.leadStatus,
  leadAssignDate: l.leadAssignDate || '',
  lastFollowDate: l.lastFollowDate || '',
  followUpStatus: l.followUpStatus,
  remark: l.remark || '',
  assignedTo: l.assignedTo || undefined,
  assignedToName: l.assignedToName || undefined,
  assignedAt: l.assignedAt || undefined,
  callOutcome: l.callOutcome || '',
  createdAt: l.createdAt ? new Date(l.createdAt).toISOString() : new Date().toISOString(),
  updatedAt: l.updatedAt ? new Date(l.updatedAt).toISOString() : new Date().toISOString(),
});

export interface LeadQuery {
  status?: string;
  assignee?: string; // user id, or 'unassigned'
  search?: string;
  page?: number;
  pageSize?: number;
}

const escapeRegex = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

export class LeadService {
  static async getLeads(): Promise<Lead[]> {
    await connectToDatabase();
    const leads = await MongoLead.find().sort({ createdAt: -1 }).lean();
    return leads.map(mapLead);
  }

  /** Server-side filtered + paginated list, so thousands of leads don't all go to the browser. */
  static async queryLeads(q: LeadQuery): Promise<{ leads: Lead[]; total: number; page: number; pageSize: number }> {
    await connectToDatabase();
    const page = Math.max(1, q.page || 1);
    const pageSize = Math.min(200, Math.max(1, q.pageSize || 25));
    const filter: Record<string, any> = {};
    if (q.status) filter.leadStatus = q.status;
    if (q.assignee === 'unassigned') filter.assignedTo = { $in: [null, ''] };
    else if (q.assignee) filter.assignedTo = q.assignee;
    if (q.search?.trim()) {
      const re = new RegExp(escapeRegex(q.search.trim()), 'i');
      filter.$or = [{ companyName: re }, { userName: re }, { email: re }, { phoneNumber: re }];
    }
    const [total, rows] = await Promise.all([
      MongoLead.countDocuments(filter),
      MongoLead.find(filter).sort({ createdAt: -1 }).skip((page - 1) * pageSize).limit(pageSize).lean(),
    ]);
    return { leads: rows.map(mapLead), total, page, pageSize };
  }

  static async getLeadById(id: string): Promise<Lead | null> {
    await connectToDatabase();
    const lead = await MongoLead.findOne({ id }).lean();
    return lead ? mapLead(lead) : null;
  }

  static async createLead(leadData: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>): Promise<Lead> {
    await connectToDatabase();
    const id = `ld_${Date.now()}_${Math.floor(Math.random() * 1e6)}`;
    const newLead = new MongoLead({ ...leadData, id });
    const saved = await newLead.save();
    return mapLead({ ...leadData, id, createdAt: saved.createdAt, updatedAt: saved.updatedAt });
  }

  /** Bulk insert (one round trip) for CSV/Excel imports. */
  /** Inserts leads in bulk and returns the new lead ids. */
  static async createMany(items: Omit<Lead, 'id' | 'createdAt' | 'updatedAt'>[]): Promise<string[]> {
    await connectToDatabase();
    const base = Date.now();
    const docs = items.map((l, i) => ({ ...l, id: `ld_${base}_${i}_${Math.floor(Math.random() * 1e6)}` }));
    const CHUNK = 1000;
    for (let i = 0; i < docs.length; i += CHUNK) {
      await MongoLead.insertMany(docs.slice(i, i + CHUNK));
    }
    return docs.map((d) => d.id);
  }

  /** Which of these phone numbers already exist (used to skip duplicates on import). */
  static async findExistingPhones(phones: string[]): Promise<Set<string>> {
    await connectToDatabase();
    const unique = [...new Set(phones.filter(Boolean))];
    const found = new Set<string>();
    for (let i = 0; i < unique.length; i += 1000) {
      const rows = await MongoLead.find({ phoneNumber: { $in: unique.slice(i, i + 1000) } }).lean();
      rows.forEach((r: any) => found.add(r.phoneNumber));
    }
    return found;
  }

  static async updateLead(id: string, updateData: Partial<Lead>): Promise<Lead | null> {
    await connectToDatabase();
    const updated = await MongoLead.findOneAndUpdate(
      { id },
      { $set: { ...updateData, updatedAt: new Date() } },
      { new: true }
    ).lean();
    return updated ? mapLead(updated) : null;
  }

  static async deleteLead(id: string): Promise<boolean> {
    await connectToDatabase();
    const result = await MongoLead.deleteOne({ id });
    return result.deletedCount > 0;
  }

  /** Assign (or unassign when assignee is null) many leads at once. */
  static async assignMany(
    ids: string[],
    assignee: { id: string; name: string } | null,
    opts: { onlyUnassigned?: boolean } = {}
  ): Promise<number> {
    await connectToDatabase();
    const now = new Date();
    const set = assignee
      ? {
          assignedTo: assignee.id,
          assignedToName: assignee.name,
          assignedAt: now.toISOString(),
          leadAssignDate: now.toISOString().split('T')[0],
        }
      : { assignedTo: '', assignedToName: '', assignedAt: '' };
    let modified = 0;
    for (let i = 0; i < ids.length; i += 1000) {
      // onlyUnassigned = atomic "claim": a lead another request already handed out is skipped, never reassigned
      const filter: Record<string, any> = { id: { $in: ids.slice(i, i + 1000) } };
      if (opts.onlyUnassigned) filter.assignedTo = { $in: [null, ''] };
      const res = await MongoLead.updateMany(filter, { $set: set });
      modified += res.modifiedCount ?? 0;
    }
    return modified;
  }

  /** Oldest unassigned leads first (FIFO), for auto-distribution. */
  static async getUnassigned(limit: number): Promise<Lead[]> {
    await connectToDatabase();
    const rows = await MongoLead.find({ assignedTo: { $in: [null, ''] } })
      .sort({ createdAt: 1 })
      .limit(limit)
      .lean();
    return rows.map(mapLead);
  }

  /** Leads handed to an employee since a given ISO time (used for the "per day" quota). */
  static async countAssignedSince(assigneeId: string, sinceIso: string): Promise<number> {
    await connectToDatabase();
    return MongoLead.countDocuments({ assignedTo: assigneeId, assignedAt: { $gte: sinceIso } });
  }

  static async countAll(): Promise<number> {
    await connectToDatabase();
    return MongoLead.countDocuments({});
  }

  static async countAssigned(assigneeId: string, filter: Record<string, any> = {}): Promise<number> {
    await connectToDatabase();
    return MongoLead.countDocuments({ assignedTo: assigneeId, ...filter });
  }
}
