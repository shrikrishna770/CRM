import mongoose from 'mongoose';
import { createSqliteModel } from './sqlite';

const MONGODB_URI = process.env.MONGODB_URI || '';

// Database driver: SQLite for local development, MongoDB in production.
// Override with DB_DRIVER=sqlite|mongo (e.g. DB_DRIVER=mongo to test Atlas locally).
export const USE_SQLITE =
  (process.env.DB_DRIVER || (process.env.NODE_ENV === 'production' ? 'mongo' : 'sqlite')) === 'sqlite';

// True when some database (SQLite or MongoDB) is available to the services.
export const DB_ENABLED = USE_SQLITE || !!MONGODB_URI;

interface MongooseCache {
  conn: typeof mongoose | null;
  promise: Promise<typeof mongoose> | null;
}

declare global {
  // eslint-disable-next-line no-var
  var mongoose: MongooseCache | undefined;
}

let cached = global.mongoose;

if (!cached) {
  cached = global.mongoose = { conn: null, promise: null };
}

export async function connectToDatabase() {
  if (USE_SQLITE) {
    return null; // SQLite opens lazily; nothing to connect
  }

  if (!MONGODB_URI) {
    return null;
  }

  if (cached?.conn) {
    return cached.conn;
  }

  if (!cached?.promise) {
    const opts = {
      bufferCommands: false,
      serverSelectionTimeoutMS: 8000,
    };

    cached!.promise = mongoose.connect(MONGODB_URI, opts).then((m) => {
      return m;
    });
  }

  try {
    cached!.conn = await cached!.promise;
  } catch (e) {
    cached!.promise = null;
    throw e;
  }

  return cached!.conn;
}

// ----------------------------------------------------
// MONGOOSE SCHEMAS & MODELS
// ----------------------------------------------------

// 1. User Schema
const UserSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    name: { type: String, required: true },
    email: { type: String, required: true },
    role: { type: String, required: true },
    avatarUrl: { type: String },
    tokenVersion: { type: Number, default: 0 },
  },
  { timestamps: true }
);

const MongooseUser = mongoose.models.User || mongoose.model('User', UserSchema);
export const MongoUser = (USE_SQLITE
  ? createSqliteModel('users')
  : MongooseUser) as unknown as typeof MongooseUser;

// 2. Lead Schema
const LeadSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    companyName: { type: String, required: true },
    userName: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: { type: String },
    services: [{ type: String }],
    leadStatus: { type: String, required: true },
    leadAssignDate: { type: String },
    lastFollowDate: { type: String },
    followUpStatus: { type: String, required: true },
    remark: { type: String },
    assignedTo: { type: String },
    assignedToName: { type: String },
    assignedAt: { type: String },
    callOutcome: { type: String },
  },
  { timestamps: true }
);
LeadSchema.index({ assignedTo: 1, leadStatus: 1 });
LeadSchema.index({ assignedTo: 1, assignedAt: 1 });
LeadSchema.index({ createdAt: -1 });
LeadSchema.index({ phoneNumber: 1 });

const MongooseLead = mongoose.models.Lead || mongoose.model('Lead', LeadSchema);
export const MongoLead = (USE_SQLITE
  ? createSqliteModel('leads')
  : MongooseLead) as unknown as typeof MongooseLead;

// 3. Deal Schema
const DealSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, unique: true },
    leadId: { type: String, required: true },
    title: { type: String, required: true },
    value: { type: Number, required: true },
    currency: { type: String, required: true },
    stage: { type: String, required: true },
    companyName: { type: String, required: true },
    userName: { type: String, required: true },
    email: { type: String, required: true },
    phoneNumber: { type: String },
    ownerId: { type: String, required: true },
    probability: { type: Number, required: true },
    expectedCloseDate: { type: String },
  },
  { timestamps: true }
);

DealSchema.index({ ownerId: 1, createdAt: -1 });

const MongooseDeal = mongoose.models.Deal || mongoose.model('Deal', DealSchema);
export const MongoDeal = (USE_SQLITE
  ? createSqliteModel('deals')
  : MongooseDeal) as unknown as typeof MongooseDeal;

// 4. LeadLog Schema
const LeadLogSchema = new mongoose.Schema({
  id: { type: String, required: true, unique: true },
  leadId: { type: String, required: true },
  type: { type: String, required: true },
  creatorId: { type: String },
  creatorRole: { type: String, required: true },
  creatorName: { type: String, required: true },
  description: { type: String, required: true },
  details: { type: String },
  outcome: { type: String },
  timestamp: { type: String, required: true },
});
LeadLogSchema.index({ leadId: 1, timestamp: -1 });
LeadLogSchema.index({ creatorId: 1, timestamp: -1 });

const MongooseLeadLog = mongoose.models.LeadLog || mongoose.model('LeadLog', LeadLogSchema);
export const MongoLeadLog = (USE_SQLITE
  ? createSqliteModel('lead_logs')
  : MongooseLeadLog) as unknown as typeof MongooseLeadLog;

// 5. Settings Schema
const SettingsSchema = new mongoose.Schema({
  companyName: { type: String, required: true },
  supportEmail: { type: String, required: true },
  defaultCurrency: { type: String, required: true },
  metaAccessToken: { type: String },
  metaVerifyToken: { type: String },
  metaPageId: { type: String },
});

const MongooseSettings = mongoose.models.Settings || mongoose.model('Settings', SettingsSchema);
export const MongoSettings = (USE_SQLITE
  ? createSqliteModel('settings')
  : MongooseSettings) as unknown as typeof MongooseSettings;
