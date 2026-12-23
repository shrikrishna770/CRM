import { LeadLog } from '@/types';
import { readJsonData, writeJsonData } from '@/lib/json-db';
import { DB_ENABLED, connectToDatabase, MongoLeadLog } from '@/lib/mongodb';

export class LeadLogService {
  private static FILENAME = 'lead_logs.json';

  static async getLogs(): Promise<LeadLog[]> {
    if (DB_ENABLED) {
      try {
        await connectToDatabase();
        const mongoLogs = await MongoLeadLog.find().sort({ timestamp: -1 }).lean();
        return mongoLogs.map((l: any) => ({
          id: l.id,
          leadId: l.leadId,
          type: l.type as any,
          creatorId: l.creatorId || undefined,
          creatorRole: l.creatorRole as any,
          outcome: l.outcome || undefined,
          creatorName: l.creatorName,
          description: l.description,
          details: l.details || '',
          timestamp: l.timestamp,
        }));
      } catch (err) {
        console.warn('MongoDB failed in getLogs. Falling back to JSON database:', err);
      }
    }

    return await readJsonData<LeadLog[]>(this.FILENAME);
  }

  static async getLogsByLeadId(leadId: string): Promise<LeadLog[]> {
    if (DB_ENABLED) {
      try {
        await connectToDatabase();
        const mongoLogs = await MongoLeadLog.find({ leadId }).sort({ timestamp: -1 }).lean();
        return mongoLogs.map((l: any) => ({
          id: l.id,
          leadId: l.leadId,
          type: l.type as any,
          creatorId: l.creatorId || undefined,
          creatorRole: l.creatorRole as any,
          outcome: l.outcome || undefined,
          creatorName: l.creatorName,
          description: l.description,
          details: l.details || '',
          timestamp: l.timestamp,
        }));
      } catch (err) {
        console.warn('MongoDB failed in getLogsByLeadId. Falling back to JSON database:', err);
      }
    }

    const logs = await this.getLogs();
    return logs
      .filter((l) => l.leadId === leadId)
      .sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
  }

  static async createLog(logData: Omit<LeadLog, 'id' | 'timestamp'>): Promise<LeadLog> {
    if (DB_ENABLED) {
      try {
        await connectToDatabase();
        const id = `log_${Date.now()}_${Math.floor(Math.random() * 1000)}`;
        const timestamp = new Date().toISOString();
        const newLog = new MongoLeadLog({
          ...logData,
          id,
          timestamp,
        });
        await newLog.save();
        return {
          ...logData,
          id,
          timestamp,
        };
      } catch (err) {
        console.warn('MongoDB failed in createLog. Falling back to JSON database:', err);
      }
    }

    const logs = await this.getLogs();
    const newLog: LeadLog = {
      ...logData,
      id: `log_${Date.now()}_${Math.floor(Math.random() * 1000)}`,
      timestamp: new Date().toISOString(),
    };
    logs.push(newLog);
    await writeJsonData(this.FILENAME, logs);
    return newLog;
  }

  /** Logs of the given types inside [from, to] (ISO strings) – used by performance reports. */
  static async getLogsInRange(from: string, to: string, types: string[]): Promise<LeadLog[]> {
    await connectToDatabase();
    const logs = await MongoLeadLog.find({
      timestamp: { $gte: from, $lte: to },
      type: { $in: types },
      creatorId: { $ne: null },
    }).lean();
    return logs.map((l: any) => ({
      id: l.id,
      leadId: l.leadId,
      type: l.type,
      creatorId: l.creatorId,
      creatorRole: l.creatorRole,
      creatorName: l.creatorName,
      description: l.description,
      details: l.details || '',
      outcome: l.outcome || undefined,
      timestamp: l.timestamp,
    }));
  }
}
