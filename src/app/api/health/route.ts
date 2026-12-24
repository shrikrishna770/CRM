import { NextResponse } from 'next/server';
import { connectToDatabase, USE_SQLITE } from '@/lib/mongodb';
import mongoose from 'mongoose';

export const dynamic = 'force-dynamic';

// Public status check. Reveals only whether the database is reachable and a short error code -
// never hostnames, credentials, or env values.
export async function GET() {
  const driver = USE_SQLITE ? 'sqlite' : 'mongo';
  const checks = {
    driver,
    mongoUriSet: !!process.env.MONGODB_URI,
    sessionSecretSet: !!process.env.SESSION_SECRET,
  };
  try {
    await connectToDatabase();
    if (!USE_SQLITE) await mongoose.connection.db?.admin().ping();
    return NextResponse.json({ ok: true, ...checks, db: 'connected' });
  } catch (err: any) {
    return NextResponse.json(
      { ok: false, ...checks, db: 'unreachable', error: err?.code || err?.name || 'Error' },
      { status: 503 }
    );
  }
}
